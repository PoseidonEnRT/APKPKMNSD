# Showdown Local — Pokémon Showdown en APK Android

Une application Android qui embarque **le serveur** Pokémon Showdown (ton zip, dossier `server/`)
et **l'interface** officielle. Un téléphone héberge la partie, les autres s'y connectent
en réseau local.

## Obtenir l'APK (sans rien installer sur ton PC)

1. Crée un dépôt vide sur GitHub (privé ou public).
2. Envoie ce dossier dedans :
   ```bash
   git init && git add -A && git commit -m "Showdown Android"
   git branch -M main
   git remote add origin https://github.com/TON_COMPTE/TON_DEPOT.git
   git push -u origin main
   ```
3. Onglet **Actions** → **Build APK** (il se lance seul au push ; sinon « Run workflow »).
4. Quand c'est vert (15 à 25 min la première fois), ouvre l'exécution → **Artifacts** →
   télécharge `showdown-local-apk`, dézippe, installe `app-debug.apk`
   (autorise « sources inconnues » si Android le demande).

Si le build échoue, ouvre l'étape rouge dans Actions et envoie-moi le message d'erreur.

## Jouer à plusieurs

- **Téléphone hôte** : ouvre l'app → *Démarrer le serveur*. L'app affiche son adresse IP
  (ex. `192.168.1.23`). Garde l'app ouverte au premier plan, puis *Ouvrir le jeu*.
- **Autres téléphones** : ouvre l'app → *Rejoindre* → saisis l'adresse IP de l'hôte.
- Même Wi‑Fi pour tout le monde, ou bien les autres se connectent au **partage de connexion** de l'hôte.
- Pseudo libre, pas de compte. Les équipes se créent dans le Teambuilder ou avec les formats
  « Random Battle ».

## Ce que j'ai vérifié, et ce que je n'ai pas pu vérifier

Vérifié (dans mon environnement, avec Node 18 = la version embarquée sur Android) :
le serveur démarre sans sous-processus, deux clients se connectent, lancent un combat
et le premier tour démarre ; le client web se compile depuis TON serveur ; `www/` s'assemble.

**Non vérifié** : la compilation Gradle de l'APK (pas d'accès au SDK Android ici) et
l'exécution sur un vrai téléphone (WebView, plugin Node, Wi‑Fi). La première exécution du
workflow peut demander un ou deux ajustements.

## Limites connues

- Node embarqué = version 18 (le serveur vise la 22). Seul un petit plugin de chat
  (« scavengers ») en avait besoin ; `nodejs-src/main.js` ajoute les fonctions manquantes.
- Les images/sprites des Pokémon viennent de play.pokemonshowdown.com : il faut Internet
  (sur au moins le téléphone qui affiche) pour les voir. Le jeu fonctionne sans.
- Android peut mettre l'app en pause en arrière-plan : l'hôte doit laisser l'écran allumé
  sur l'app (l'app demande de rester éveillée).
- Un seul processus pour tout : pas conçu pour des dizaines de joueurs, c'est du jeu entre amis.
- Pas d'accès aux comptes officiels ni au ladder en ligne.
- Licences : le client Showdown est en **AGPL‑3.0**, le serveur en MIT. Usage perso/entre amis, aucun souci.
  Pokémon est une marque de Nintendo / Game Freak, projet non officiel.

## Options

- Plus d'architectures (téléphones 32 bits) : variable `ANDROID_ABIS=arm64-v8a,armeabi-v7a`
  dans l'étape « Projet Android » du workflow (chaque architecture ajoute ~60 Mo).
- Construire en local : Node 22, JDK 21, Android SDK + NDK 26.1 + CMake 3.22, puis
  `npm install && npm run prepare-www && npm run android:add && npm run android:apk`.

## Structure

```
server/          ton zip (Pokémon Showdown, non modifié)
launcher/        écran d'accueil (héberger / rejoindre)
nodejs-src/      main.js : lance le serveur dans l'app, détecte l'IP
scripts/         prepare-www.mjs (assemblage) et patch-android.mjs
.github/         workflow qui compile l'APK
```
