# EyeSeeYou · Partiqle Studio

[Ouvrir EyeSeeYou V5.13](https://eyes.partiqle.studio/) · [Laboratoire](https://eyes.partiqle.studio/?lab=mind) · [Films](https://eyes.partiqle.studio/films.html) · [Archive V5.9](https://eyes.partiqle.studio/archive/v5.9/) · [Archive V4.31](https://eyes.partiqle.studio/archive/)

Deux yeux suivent le pointeur ou reprennent leur rythme autonome. Ouvre le laboratoire avec **L** ou un double toucher. **F** active le plein écran. La caméra est facultative. La V5 analyse les images dans le navigateur après activation volontaire.

## Explorer le regard

- [Galbe du visage](https://eyes.partiqle.studio/?lab=face) et [coupe de tempe à tempe](https://eyes.partiqle.studio/bench/volume.html?face).
- [Avant et après](docs/visage/Comparaison.jpg) · [Lumière en mouvement](docs/visage/Lumiere.gif) · [Coupe](docs/visage/Coupe.png) · [Profondeur](docs/visage/Profondeur.jpg).
- [Compression et plis](https://eyes.partiqle.studio/?lab=wrinkles) et [poids et viscosité de la peau](https://eyes.partiqle.studio/?lab=contact).
- [Froncement des sourcils](https://eyes.partiqle.studio/?lab=glabella) et [étude animée](https://eyes.partiqle.studio/bench/mimique.html?glabelle).
- [Coupe des tissus](https://eyes.partiqle.studio/bench/volume.html) et [reflet vidéo](https://eyes.partiqle.studio/?lab=video).
- [Mode installation](https://eyes.partiqle.studio/?installation) sans indication de commande.

## Films sur téléphone

[Voir les six films en un seul MP4](https://eyes.partiqle.studio/mobile/eyeseeyou-6.mp4) · 1 min 19 · 7 Mo. Sur mobile, le [lecteur](https://eyes.partiqle.studio/films.html) propose les films individuels en H.264 à 30 images par seconde. Les originaux HD restent disponibles sous la liste.

## Lancer localement

Depuis la racine du dépôt, lance `python3 -m http.server 5185 --bind 127.0.0.1` puis ouvre [la pièce](http://127.0.0.1:5185/). Le rendu utilise WebGL 2. Le site est statique et les modules chargent leurs ressources par HTTP. La caméra nécessite HTTPS ou une adresse locale.

## Versions

La V5.13 reprend le rendu et les contrôles du point de sauvegarde local `3e8e205`. L’[archive V5.9](https://eyes.partiqle.studio/archive/v5.9/) conserve la version publique [de2dae7](https://github.com/Foureveur/eyeseeyou/tree/de2dae7e2d937f4bd73e798a4a0030e9c477b948) avec ses cinq films. Elle enregistre ses réglages à part pour préserver ceux de la version actuelle. Le laboratoire publié regroupe les comparatifs vidéo, la coupe, l’étude du froncement et le lien vers les archives dans **Scène**. Les rendus intermédiaires et les bancs de recherche restent dans le projet de développement.

L’[archive](archive/index.html) donne accès à la V4.31 du [7 septembre 2026](https://github.com/Foureveur/eyeseeyou/tree/7509175256197194625708b2283bd5d0c0d31e7c), conservée à son adresse historique `eyeseeyou_v3.html`. Cette version charge des bibliothèques externes et demande la caméra dès son démarrage. Les documents historiques à la racine décrivent les versions antérieures à la V5.

Les textures d’iris et de peau de la V5 sont originales et synthétiques. Le modèle YuNet et la police Space Mono sont accompagnés des licences [MIT](assets/vision/LICENSE-YUNET.txt) et [OFL 1.1](assets/fonts/LICENSE).
