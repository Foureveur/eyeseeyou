# Atlas et enveloppes de référence

## Géométrie source

- BodyParts3D - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). [Base d’origine](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html).
- Z-Anatomy - The libre 3D atlas of anatomy - [CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Source et demande d’attribution](https://github.com/Z-Anatomy/Models-of-human-anatomy#license). Kousaku Okubo pour BodyParts3D, Gauthier Kervyn et les contributeurs de Z-Anatomy pour l’atlas.
- Adaptation locale pour EyeSeeYou, Partiqle Studio. Sélection des couches de la tête, évaluation des modificateurs, triangulation, changement de repère et d’unité, extraction séparée de la peau brute, construction de volumes schématiques de graisse. Données géométriques dérivées sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Conserver ces crédits et indiquer les modifications en cas de redistribution. L’oreille interne, les nerfs et les organes sous licences distinctes ont été écartés. Les pavillons externes sont des régions de peau. L’archive complète contient d’autres œuvres, voir la licence amont avant toute autre extraction.
- [Archive de l’atlas](https://raw.githubusercontent.com/Z-Anatomy/Models-of-human-anatomy/master/Z-Anatomy.zip), SHA-256 `e029688545627bd0214b269e1063143abb580aad72b2c2445d6d8a9a0d9da736`. Le nom de branche est mobile, vérifier le condensat avant reproduction.

## Reproduire localement

Depuis ce dossier, avec Blender 5.0.1, Python, NumPy et SciPy, et le fichier de l’archive correspondant au condensat ci-dessus.

```sh
unzip -j Z-Anatomy.zip Z-Anatomy/Startup.blend
blender --factory-startup --background --disable-autoexec Startup.blend -P extract.py
blender --factory-startup --background --disable-autoexec Startup.blend -P skin.py
python3 pads.py
```

- `head.json` contient le nom original et la couche de chaque objet. `head.glb` et `head.npz` contiennent les mêmes triangles en millimètres. La scène GLB utilise volontairement des nombres en mm pour les calculs, appliquer un facteur de 0,001 pour une importation en mètres. Chaque tableau NPZ porte le nom de l’objet suffixé de `_v` pour les positions float32 et de `_f` pour les indices en base zéro int32.
- Origine au milieu des centres de sphères ajustées au sens des moindres carrés aux sclères. X vers la droite de l’écran, Y vers le haut et Z vers le spectateur. `.l` désigne la gauche anatomique, à droite de l’image, `.r` l’inverse. L’entraxe est de 61,08 mm dans cet atlas masculin. Ce chiffre ne prescrit ni proportions universelles ni correction clinique.
- `skin.npz` conserve les 82 régions de surface sans épaississement et sans sommets isolés. Pour le calage cutané, employer cette variante. Dans le maillage complet, les régions épaissies peuvent se recouper et quelques sommets, notamment sous l’orbite, ne sont reliés à aucun triangle. La peau brute est peu dense, avec 8 512 triangles pour la tête. Cet atlas de démonstration comporte des intersections et n’est pas une segmentation individuelle de toutes les couches.
- `pads.npz` et `pads.json` donnent les maillages de graisse schématiques. Ces formes ne figurent pas dans l’atlas. Leurs dimensions et leur découpage sont des choix de modélisation, faits à partir de la place disponible sur cet atlas. Chaque côté est traité séparément. N’utiliser ces volumes que comme supports d’animation. Leur géométrie ne décrit ni la composition tissulaire, ni les ligaments, ni la mécanique en mouvement. Il n’y a aucune garantie clinique.

## Repères anatomiques des compartiments

- [Wan et coll., *The Clinical Importance of the Fat Compartments in Midfacial Aging*, 2014, e92](https://pmc.ncbi.nlm.nih.gov/articles/PMC4174112/), figures 1, 3 et 4, puis paragraphes sur la nomenclature. Les compartiments profond médial et latéral sous l’orbiculaire sont situés derrière le muscle, la graisse profonde de la joue sous les élévateurs, la graisse infra-orbitaire superficielle au-dessus du compartiment superficiel médial de la joue.
- [Sandoval et coll., *Facial Fat Compartments: A Guide to Filler Placement*, 2009, p. 283–287](https://pmc.ncbi.nlm.nih.gov/articles/PMC2884915/), figure 1 et description de la coupe parasagittale orbite-joue. Cette référence permet de choisir l’ordre des couches. Aucune image ni donnée chiffrée des publications n’est intégrée.
