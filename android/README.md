# App Android — Condo Stratégis

Coquille WebView autour de l'app servie par le worker
(`https://pga.stratege.io/terrain/`). Le contenu reste en ligne : une mise à
jour du worker apparaît dans l'app sans republier l'APK.

Ce que la coquille ajoute à la page :

- photos (`<input type="file" capture>`) : appareil photo ou galerie ;
- rapports `.docx` / `.xlsx` : enregistrés dans Téléchargements puis ouverts ;
- bouton retour = historique de la page ; liens vers d'autres sites ouverts
  dans le navigateur.

Limite connue : la dictée vocale (Web Speech API) n'existe pas dans une
WebView Android ; le bouton micro est donc masqué dans l'app.

## Compiler

Prérequis : JDK 17+ et le SDK Android (plateforme 35) ; indiquer son chemin
dans `local.properties` (`sdk.dir=…`) ou `ANDROID_HOME`.

```bash
./gradlew assembleRelease
```

L'APK sort dans `app/build/outputs/apk/release/app-release.apk`. Elle est
signée avec la clé de débogage de la machine qui compile : pour publier sur le
Play Store, ou pour que les mises à jour s'installent par-dessus d'une machine
à l'autre, il faudra une clé de signature dédiée.
