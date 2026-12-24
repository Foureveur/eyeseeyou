# EyeSeeYou · Partiqle Studio

[Ouvrir EyeSeeYou V8](https://eyes.partiqle.studio/) · [Cyclope](https://eyes.partiqle.studio/?lab=cyclops) · [V5.15](https://eyes.partiqle.studio/v5.15/)

**Développement V8** · [Guide de lecture et tests](studio-v8/LECTURE.md) · [Code source](studio-v8/src/) · [Entrée de l’application](studio-v8/src/app.js) · [Tests](studio-v8/tests/)

L’expérience s’ouvre sur un œil en gros plan. Le pointeur dirige le regard. Les cinq cadrages permettent de passer de l’œil au visage complet avec le cou.

- **Suivi visage** dirige les yeux vers toi. **Miroir** reproduit tes expressions. La caméra s’active à ta demande, sans micro. Le traitement se fait dans le navigateur.
- **Animer** lance le regard autonome. **Plan-séquence** anime aussi le cadrage.
- **Générer** crée un visage au hasard. La flèche de retour rétablit le personnage qui précédait la série de tirages.
- **Normal** et **Spot** changent l’éclairage. Le spot est actif à la première visite. Ton choix est mémorisé.
- **Atelier** ouvre les réglages. Choisis **Cyclope** pour isoler un œil. Le suivi caméra et le miroir restent réservés au visage complet.

## Lancer localement

Pour modifier la V8, suivre le [guide de développement](studio-v8/LECTURE.md). Le dossier `src/` à la racine correspond à la V5.15.

## V9 expérimentale

Le dossier [`v9/`](v9/) contient un visage complet en WebGL 2 sans bibliothèque ni compilation. Il reprend l’œil de la V8 et ses réglages (iris, pupille, cornée, sclère, paupières, cils), ainsi que la caméra et le miroir. Lance le serveur local puis ouvre [la V9](http://127.0.0.1:5185/v9/). Elle réutilise `src/presence` et les textures de `assets`, donc le dépôt entier doit être servi. `node v9/tools/check.mjs` vérifie la géométrie. Les sources et les licences sont dans [NOTICE](v9/NOTICE.md).

Pour reprendre le travail en cours (état, règles, mesures, suite) : [`v9/tools/etude/README.md`](v9/tools/etude/README.md).

Depuis la racine du dépôt, lance `python3 -m http.server 5185 --bind 127.0.0.1`, puis ouvre [la V8](http://127.0.0.1:5185/), [le Cyclope](http://127.0.0.1:5185/?lab=cyclops) ou [la V5.15](http://127.0.0.1:5185/v5.15/). Le rendu utilise WebGL 2. La caméra nécessite une adresse locale ou HTTPS.

L’accueil charge la version publiée dans [v8-ui](v8-ui/). Pour un hébergement dans un sous-dossier, ouvre directement son fichier `v8-ui/index.html` via HTTP. Les [crédits et licences de la V8](v8-ui/licences.txt) accompagnent les ressources de rendu et de suivi.

## Archives et études de la V5

[Ouvrir EyeSeeYou V5.15](https://eyes.partiqle.studio/v5.15/) · [Laboratoire](https://eyes.partiqle.studio/v5.15/?lab=mind) · [Films](https://eyes.partiqle.studio/films.html) · [Archive V5.13](https://eyes.partiqle.studio/archive/v5.13/) · [Archive V5.9](https://eyes.partiqle.studio/archive/v5.9/) · [Archive V4.31](https://eyes.partiqle.studio/archive/)

Deux yeux suivent le pointeur ou reprennent leur rythme autonome. Ouvre le laboratoire avec **L** ou un double toucher. **F** active le plein écran. La caméra est facultative. La V5 analyse les images dans le navigateur après activation volontaire.

Dans cette archive, les cadrages Œil et Regard fonctionnent en local. La comparaison intégrée avec la V6 nécessite aussi la V6 servie sous `/v6/`. Elle est disponible sur [le site](https://eyes.partiqle.studio/v5.15/).

### Explorer le regard

- [Le même regard](https://eyes.partiqle.studio/bench/presence.html) joue la même séquence sur quatre ossatures à l’aveugle. Compare les quatre lettres à un même instant puis révèle les origines. Les notes restent dans l’onglet.
- [Commissures](https://eyes.partiqle.studio/v5.15/?lab=corners) · [Clignement comparé au ralenti](https://eyes.partiqle.studio/bench/commissures/) · [Les deux coins en mouvement](docs/atlas/Commissures.gif).
- [Laboratoire des regards](https://eyes.partiqle.studio/v5.15/?lab=eyes) · [Atlas des crânes en 3D](https://eyes.partiqle.studio/bench/atlas.html). Pour appliquer une morphologie à la pièce, ouvre **Crâne 3D** depuis le labo. Les modèles personnels OBJ, STL et GLB statiques restent dans le stockage local du navigateur. Les profils JSON référencent ces modèles sans inclure les maillages.
- Le bourrelet suit les deux bords. Le réglage **Mobilité** entraîne le tissu avec les paupières. **Côté nez** et **Côté tempe** cadrent chacun des coins.
- [Galbe du visage](https://eyes.partiqle.studio/v5.15/?lab=face) et [coupe de tempe à tempe](https://eyes.partiqle.studio/bench/volume.html?face).
- [Avant et après](docs/visage/Comparaison.jpg) · [Lumière en mouvement](docs/visage/Lumiere.gif) · [Coupe](docs/visage/Coupe.png) · [Profondeur](docs/visage/Profondeur.jpg).
- [Compression et plis](https://eyes.partiqle.studio/v5.15/?lab=wrinkles) et [poids et viscosité de la peau](https://eyes.partiqle.studio/v5.15/?lab=contact).
- [Froncement des sourcils](https://eyes.partiqle.studio/v5.15/?lab=glabella) et [étude animée](https://eyes.partiqle.studio/bench/mimique.html?glabelle).
- [Coupe des tissus](https://eyes.partiqle.studio/bench/volume.html) et [reflet vidéo](https://eyes.partiqle.studio/v5.15/?lab=video).
- [Mode installation](https://eyes.partiqle.studio/v5.15/?installation) sans indication de commande.

### Films sur téléphone

[Voir les six films en un seul MP4](https://eyes.partiqle.studio/mobile/eyeseeyou-6.mp4) · 1 min 19 · 7 Mo. Sur mobile, le [lecteur](https://eyes.partiqle.studio/films.html) propose les films individuels en H.264 à 30 images par seconde. Les originaux HD restent disponibles sous la liste.

### Versions

La V5.15 reprend le point de sauvegarde local `c87237e`. L’[archive V5.13](https://eyes.partiqle.studio/archive/v5.13/) conserve la version publique [4038a43](https://github.com/Foureveur/eyeseeyou/tree/archive-v5.13) avec un espace de réglages indépendant. L’[archive V5.9](https://eyes.partiqle.studio/archive/v5.9/) conserve la version publique [de2dae7](https://github.com/Foureveur/eyeseeyou/tree/de2dae7e2d937f4bd73e798a4a0030e9c477b948) avec ses cinq films. Elle enregistre ses réglages à part pour préserver ceux de la version actuelle. Le laboratoire publié regroupe les comparatifs vidéo, la coupe, l’étude du froncement et le lien vers les archives dans **Scène**. Les rendus intermédiaires et les bancs de recherche restent dans le projet de développement.

L’[archive](archive/index.html) donne accès à la V4.31 du [7 septembre 2026](https://github.com/Foureveur/eyeseeyou/tree/7509175256197194625708b2283bd5d0c0d31e7c), conservée à son adresse historique `eyeseeyou_v3.html`. Cette version charge des bibliothèques externes et demande la caméra dès son démarrage. Les documents historiques à la racine décrivent les versions antérieures à la V5.

Les textures d’iris et de peau de la V5 sont originales et synthétiques. Le modèle YuNet et la police Space Mono sont accompagnés des licences [MIT](assets/vision/LICENSE-YUNET.txt) et [OFL 1.1](assets/fonts/LICENSE).

### Modèles et licences de la V5

Les os sont adaptés des deux scanners du Visible Human Project, [Visible Human Female](assets/skull/CREDITS.md) et [Visible Human Male](assets/skull/MALE.md), segmentés par S. H. Alavi et M. Asseln, et de deux [objets du musée de l’Université de Valence](assets/skull/FOSSILES.md) via Objaverse. La Ferrassie 1 est une réplique numérisée par Jose A. Villena. Homo erectus est une reconstitution numérisée par Jose Luis Herrainz. Les quatre sources sont sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Les références détaillent les transformations réalisées par Partiqle Studio. Les yeux, les tissus, leur calage et les expressions sont des créations artistiques. Cette expérience interroge la perception d’un regard. Elle ne permet pas de déduire le comportement ou les capacités d’un individu à partir de son crâne.
