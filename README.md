# Atelier Piano Web

https://wdrixi.github.io

Un enregistrement de piano (MP3, WAV, M4A) ou un MIDI devient un MIDI d'étude pour Synthesia : deux mains, blocs séparés, grille stable, 130 BPM par défaut. Tout tourne dans le navigateur (iPad compris), aucun fichier n'est envoyé.

- **Audio** : détection des notes par Basic Pitch (Spotify), tempo et premier temps estimés puis réglables, mains séparées par hauteur.
- **MIDI** : deux pistes gardées telles quelles (la piste nommée « gauche » est la main gauche), pédale conservée.
- **Export Étude** : portage JavaScript de `synthesia.study` du projet Atelier Piano. Sur les exemples de référence, il donne les mêmes notes au tick près que la version Python.
- **Lecture** : notes qui tombent, nom des notes, son de piano, vitesse 50/75/100 %, main gauche ou droite seule.

## Modifier le site

Le code est dans `source/`. Après une modification :

```sh
cd source
./build.sh            # reconstruit index.html et assets/ à la racine
npm test              # règles de l'export Étude
```

Licences : Basic Pitch (Apache 2.0), Salamander Grand Piano (Alexander Holm, CC BY 3.0).
