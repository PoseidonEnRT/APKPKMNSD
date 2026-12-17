#!/usr/bin/env node
/**
 * Ajustements du projet Android généré par `cap add android` :
 *  - autorise le trafic HTTP/WebSocket non chiffré (réseau local, sans certificat)
 *  - ajoute les permissions réseau / veille
 *  - n'embarque que les architectures voulues (libnode.so pèse ~60 Mo par architecture)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'android', 'app');
const ABIS = (process.env.ANDROID_ABIS || 'arm64-v8a').split(',').map(s => s.trim()).filter(Boolean);

// --- AndroidManifest.xml ---
const manifestPath = path.join(APP, 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('usesCleartextTraffic')) {
	manifest = manifest.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
}
for (const perm of ['ACCESS_NETWORK_STATE', 'ACCESS_WIFI_STATE', 'WAKE_LOCK']) {
	if (!manifest.includes(`android.permission.${perm}`)) {
		manifest = manifest.replace('</manifest>', `    <uses-permission android:name="android.permission.${perm}" />\n</manifest>`);
	}
}
fs.writeFileSync(manifestPath, manifest);

// --- app/build.gradle ---
const gradlePath = path.join(APP, 'build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');
if (!gradle.includes('abiFilters')) {
	const filters = ABIS.map(a => `"${a}"`).join(', ');
	gradle = gradle.replace(/defaultConfig\s*\{/, m => `${m}\n        ndk { abiFilters ${filters} }`);
}
fs.writeFileSync(gradlePath, gradle);

console.log(`Projet Android ajusté (architectures : ${ABIS.join(', ')}).`);
