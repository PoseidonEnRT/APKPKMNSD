'use strict';
/**
 * Point d'entrée du Node.js embarqué dans l'APK (nodejs-mobile = Node 18).
 * Il lance le serveur Pokémon Showdown dans CE processus (pas de sous-processus
 * sur Android) puis prévient l'interface (WebView) quand il est prêt.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const dgram = require('dgram');
const { channel } = require('bridge');

const PORT = 8000;
const log = (...a) => { try { channel.send('log', a.map(String).join(' ')); } catch {} };

// ---------------------------------------------------------------------------
// Compat : le serveur vise Node 22, nodejs-mobile est en Node 18.
// Seules les méthodes de Set sont utilisées (plugin "scavengers"), on les ajoute.
// ---------------------------------------------------------------------------
const methods = {
	union(o) { const r = new Set(this); for (const x of o.keys()) r.add(x); return r; },
	intersection(o) { const r = new Set(); for (const x of this) if (o.has(x)) r.add(x); return r; },
	difference(o) { const r = new Set(); for (const x of this) if (!o.has(x)) r.add(x); return r; },
	symmetricDifference(o) {
		const r = new Set(this);
		for (const x of o.keys()) { if (this.has(x)) r.delete(x); else r.add(x); }
		return r;
	},
	isSubsetOf(o) { for (const x of this) if (!o.has(x)) return false; return true; },
	isSupersetOf(o) { for (const x of o.keys()) if (!this.has(x)) return false; return true; },
	isDisjointFrom(o) { for (const x of this) if (o.has(x)) return false; return true; },
};
for (const [name, value] of Object.entries(methods)) {
	if (!Set.prototype[name]) {
		Object.defineProperty(Set.prototype, name, { value, writable: true, configurable: true });
	}
}

// ---------------------------------------------------------------------------
// Adresses IP du téléphone (pour que les autres joueurs puissent se connecter)
// ---------------------------------------------------------------------------
async function lanAddresses() {
	const found = new Set();
	try {
		for (const list of Object.values(os.networkInterfaces())) {
			for (const i of list || []) {
				if (i.family === 'IPv4' && !i.internal) found.add(i.address);
			}
		}
	} catch {} // peut échouer sur certaines versions d'Android
	await new Promise(resolve => {
		const done = () => resolve();
		try {
			const s = dgram.createSocket('udp4');
			s.on('error', () => { try { s.close(); } catch {} done(); });
			// "connect" en UDP n'envoie rien : cela sert juste à connaître l'IP locale utilisée
			s.connect(53, '8.8.8.8', () => {
				try { found.add(s.address().address); } catch {}
				try { s.close(); } catch {}
				done();
			});
			setTimeout(done, 1500);
		} catch { done(); }
	});
	return [...found].filter(ip => ip !== '0.0.0.0');
}

// ---------------------------------------------------------------------------
// Démarrage du serveur
// ---------------------------------------------------------------------------
let state = { status: 'starting', port: PORT, ips: [], error: null };
const publish = () => channel.send('status', JSON.stringify(state));

channel.on('get-status', publish);

function waitUntilListening(tries = 0) {
	const req = http.get({ host: '127.0.0.1', port: PORT, path: '/showdown/info', timeout: 2000 }, res => {
		res.resume();
		lanAddresses().then(ips => {
			state = { status: 'ready', port: PORT, ips, error: null };
			publish();
		});
	});
	const retry = () => {
		if (tries > 120) {
			state = { status: 'error', port: PORT, ips: [], error: 'Le serveur ne répond pas.' };
			publish();
			return;
		}
		setTimeout(() => waitUntilListening(tries + 1), 500);
	};
	req.on('error', retry);
	req.on('timeout', () => { req.destroy(); });
}

process.on('uncaughtException', err => {
	log('uncaughtException:', err && err.stack || err);
	if (state.status !== 'ready') {
		state = { status: 'error', port: PORT, ips: [], error: String(err && err.message || err) };
		publish();
	}
});
process.on('unhandledRejection', err => log('unhandledRejection:', err && err.stack || err));

try {
	// dossier de logs attendu par le serveur
	fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true });
	// équivalent de "--no-security" : pas de limitation de débit, pas de contrôle d'IP
	process.argv.push('--no-security');
	require('./dist/server/index.js');
	waitUntilListening();
} catch (err) {
	log('Échec du démarrage :', err && err.stack || err);
	state = { status: 'error', port: PORT, ips: [], error: String(err && err.message || err) };
	publish();
}
