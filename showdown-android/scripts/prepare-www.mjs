#!/usr/bin/env node
/**
 * Assemble le dossier `www/` qui sera embarqué dans l'APK :
 *
 *   www/index.html        lanceur (Héberger / Rejoindre)
 *   www/client/           interface web de Pokémon Showdown (dépôt pokemon-showdown-client)
 *   www/nodejs/           serveur Pokémon Showdown (celui de ./server) + main.js
 *
 * Nécessite Node.js >= 22 (comme le serveur Showdown) et un accès à GitHub / npm.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server');
const WORK = path.join(ROOT, '.work');
const CLIENT = path.join(WORK, 'client');
const WWW = path.join(ROOT, 'www');
const NODE_DIR = path.join(WWW, 'nodejs');
const CLIENT_REPO = process.env.PS_CLIENT_REPO || 'https://github.com/smogon/pokemon-showdown-client.git';

const run = (cmd, cwd = ROOT) => {
	console.log(`\n$ ${cmd}   (${path.relative(ROOT, cwd) || '.'})`);
	execSync(cmd, { cwd, stdio: 'inherit' });
};
const rm = p => fs.rmSync(p, { recursive: true, force: true });
const copy = (from, to) => fs.cpSync(from, to, { recursive: true });
const step = msg => console.log(`\n=== ${msg} ===`);

if (Number(process.versions.node.split('.')[0]) < 22) {
	console.error(`Node.js 22 ou plus récent est requis (version actuelle : ${process.version}).`);
	process.exit(1);
}

// 1. Configuration du serveur (embarqué : un seul processus, sans vérification d'identité)
step('Configuration du serveur');
const example = fs.readFileSync(path.join(SERVER, 'config', 'config-example.js'), 'utf8');
fs.writeFileSync(path.join(SERVER, 'config', 'config.js'), example + `
// --- Réglages ajoutés pour l'APK Android ---
exports.port = 8000;
exports.bindaddress = '0.0.0.0';   // joignable par les autres appareils du réseau
exports.subprocesses = 0;          // Android interdit les sous-processus
exports.noguestsecurity = true;    // n'importe quel pseudo, sans serveur de login
exports.repl = false;
exports.watchconfig = false;
exports.logchat = false;
exports.logchallenges = false;
`);

// 2. Compilation du serveur
step('Compilation du serveur');
run('npm install --no-audit --no-fund --omit=optional', SERVER);
run('node build', SERVER);

// 3. Projet Node.js embarqué
step('Projet Node.js embarqué');
rm(WWW);
fs.mkdirSync(NODE_DIR, { recursive: true });
for (const item of ['dist', 'config', 'translations', 'data', 'databases']) {
	const from = path.join(SERVER, item);
	if (fs.existsSync(from)) copy(from, path.join(NODE_DIR, item));
}
// les sources TypeScript ne servent à rien à l'exécution
for (const dir of ['data', 'config']) {
	const base = path.join(NODE_DIR, dir);
	for (const entry of fs.readdirSync(base, { recursive: true })) {
		if (/\.(ts|tsx|md)$/.test(String(entry))) rm(path.join(base, String(entry)));
	}
}
const serverPkg = JSON.parse(fs.readFileSync(path.join(SERVER, 'package.json'), 'utf8'));
const runtimeDeps = {};
for (const name of ['sockjs', 'preact', 'preact-render-to-string', 'ts-chacha20']) {
	if (serverPkg.dependencies[name]) runtimeDeps[name] = serverPkg.dependencies[name];
}
fs.writeFileSync(path.join(NODE_DIR, 'package.json'), JSON.stringify({
	name: 'showdown-embedded-server',
	version: serverPkg.version,
	main: 'main.js',
	dependencies: runtimeDeps,
}, null, 2));
copy(path.join(ROOT, 'nodejs-src', 'main.js'), path.join(NODE_DIR, 'main.js'));
run('npm install --no-audit --no-fund --omit=dev --omit=optional', NODE_DIR);
// allègement : cartes de source
for (const entry of fs.readdirSync(NODE_DIR, { recursive: true })) {
	if (String(entry).endsWith('.map') && !String(entry).includes('node_modules/.')) rm(path.join(NODE_DIR, String(entry)));
}

// 4. Client web (interface)
step('Client web Pokémon Showdown');
rm(WORK);
fs.mkdirSync(WORK, { recursive: true });
run(`git clone --depth 1 ${CLIENT_REPO} client`, WORK);
run('npm install --no-audit --no-fund', CLIENT);
// le client génère ses index de données à partir du serveur : on lui donne CELUI de ./server
fs.mkdirSync(path.join(CLIENT, 'caches'), { recursive: true });
fs.symlinkSync(SERVER, path.join(CLIENT, 'caches', 'pokemon-showdown'), 'dir');
run('node build full --no-update', CLIENT);

const outClient = path.join(WWW, 'client');
copy(path.join(CLIENT, 'play.pokemonshowdown.com'), outClient);
for (const entry of fs.readdirSync(outClient, { recursive: true })) {
	if (String(entry).endsWith('.map')) rm(path.join(outClient, String(entry)));
}

// testclient-new.html = page du client qui accepte "?~~hôte:port" pour choisir le serveur.
// On retire seulement le chargement de la config distante (le client a une config de secours intégrée).
const pagePath = path.join(outClient, 'testclient-new.html');
let html = fs.readFileSync(pagePath, 'utf8');
const before = html.length;
html = html.replace(/[ \t]*<script src="https:\/\/play\.pokemonshowdown\.com\/config\/config\.js"><\/script>\r?\n/, '');
if (html.length === before) console.warn('Avertissement : ligne config.js distante introuvable (déjà retirée ?)');
fs.writeFileSync(pagePath, html);

// 5. Lanceur
step('Lanceur');
copy(path.join(ROOT, 'launcher'), WWW);

// 6. Vérifications
for (const f of ['index.html', 'client/testclient-new.html', 'client/data/pokedex.js', 'nodejs/main.js', 'nodejs/dist/server/index.js', 'nodejs/config/config.js']) {
	if (!fs.existsSync(path.join(WWW, f))) {
		console.error(`Fichier manquant dans www/ : ${f}`);
		process.exit(1);
	}
}
const size = execSync(`du -sh "${WWW}"`).toString().split('\t')[0];
console.log(`\nOK : www/ prêt (${size}).`);
