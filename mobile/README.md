# Application Android « Inspection terrain »

Une application Android (Capacitor) qui ouvre `https://pga.stratege.io/terrain/`
et y ajoute ce qu'un navigateur ne donne pas sur un téléphone.

## Installer sur le téléphone

1. Sur le téléphone, ouvrir la page **Releases** du dépôt, release
   `android-latest` : `https://github.com/ddubeau19-boop/Avant-Garde/releases/tag/android-latest`.
2. Toucher **inspection-terrain.apk**, puis ouvrir le fichier téléchargé.
3. Si Android le demande, autoriser « Installer des applications inconnues »
   pour le navigateur (Chrome), puis **Installer**.
4. Au premier usage, accepter l'accès à l'**appareil photo** et au **micro**.

Une nouvelle version s'installe par-dessus la précédente de la même façon.

## Ce que l'application ajoute

| Fonction | Dans le navigateur | Dans l'application |
|---|---|---|
| Dictée du constat | Chrome seulement | Reconnaissance vocale du téléphone (fr-CA), partout |
| Rapports .docx / .xlsx | Téléchargement | Menu de partage : ouvrir dans Word, envoyer par courriel, Drive… |
| Bouton Retour d'Android | Quitte la page | Ferme la feuille/l'éditeur ouvert, puis revient d'un écran |
| Écran | S'éteint | Reste allumé pendant la visite |
| Cote, photo, validation | — | Vibration de confirmation |
| Photos | Champ fichier | Appareil photo direct (permission native) |
| Pas de réseau au démarrage | Page d'erreur du navigateur | Écran « Pas de connexion » avec « Réessayer » |

Le code web qui fait le pont est `worker/public/terrain/native.js` : il ne fait
rien dans un navigateur ordinaire. Comme l'application charge le site en
ligne, **une modification de l'app web n'exige pas de nouvel APK** ; seul un
changement dans `mobile/` (permissions, extensions natives, icône) en demande un.

## Compiler

La compilation se fait dans GitHub Actions (`.github/workflows/android.yml`) à
chaque poussée qui touche `mobile/`, ou à la main (onglet Actions →
« Application Android » → Run workflow). L'APK est publié dans la release
`android-latest` et attaché à l'exécution.

En local (Node 24, JDK 21, SDK Android) :

```sh
cd mobile
npm ci
npx cap sync android
cd android && ./gradlew assembleDebug   # app/build/outputs/apk/debug/
```

## Clé de signature

Android n'installe une mise à jour que si elle est signée par la même clé.
Le dépôt étant public, aucune clé n'est versionnée. La CI prend, dans l'ordre :

1. **Les secrets du dépôt** (recommandé, permanent) — Settings → Secrets and
   variables → Actions :
   - `ANDROID_KEYSTORE_BASE64` : le fichier `.keystore` encodé en base64
     (`base64 -w0 terrain.keystore`)
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, `ANDROID_KEY_ALIAS`

   Pour créer la clé : `keytool -genkeypair -keystore terrain.keystore -alias terrain -keyalg RSA -keysize 2048 -validity 10000`.
2. **À défaut**, une clé générée au premier build et gardée dans le cache
   GitHub Actions. GitHub vide un cache inutilisé depuis 7 jours : la version
   suivante serait alors signée autrement et il faudrait désinstaller l'app
   avant de la réinstaller (rien n'est perdu : les données sont sur le serveur,
   il suffit de se reconnecter).

Passer des secrets à une clé différente demande aussi une désinstallation, une fois.
