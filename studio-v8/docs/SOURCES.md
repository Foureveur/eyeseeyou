# Provenance de l’étude anatomique

## Étude 03

Le [profil Eliott](PROFIL.md) précise les données HM08 supplémentaires. Les références du [pavillon](OREILLE.md) ont servi à la sculpture. Les sources et la licence du [mécanisme EyeMech](MECANISME.md) sont documentées séparément. Aucun modèle de Cults3D ni micrologiciel du fabricant n’est intégré ici.

## Données de base

La tête de surface et ses cibles proviennent de [MakeHuman Community, MPFB 2, révision 2323214](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data). La [section C de la licence](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/LICENSE.md) indique CC0 1.0 pour ces données. Extraction de la tête adulte féminine HM08, combinaison des trois cibles de base, découpe du cou et réindexation par scripts/source. Aucun code de l’extension n’est embarqué.

[Z-Anatomy – The libre 3D atlas of anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy#license), Gauthier Kervyn et contributeurs, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), d’après [BodyParts3D – The Database Center for Life Science](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), Kousaku Okubo, [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). Crédit complémentaire à University of Dundee, CAHID pour Cranial Nerves and Foramina, CC BY 4.0. Modèle masculin. Sélection des couches de la tête, exclusion de l’oreille interne, triangulation, remise en repère puis déformation spatiale et quantification. Les adaptations d’atlas, les données anatomiques dérivées et leur représentation dans les planches de cette étude sont mises à disposition sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Conserver crédits, liens, signalement des modifications et partage à l’identique lors de toute redistribution concernée.

Three.js r170 sous MIT et Space Mono sous OFL, licences dans assets. [Textures synthétiques internes de la V5](MATIERES.md). Les planches privées de référence fournies par Quentin restent hors du dépôt.

## Guide indépendant de l’ovale · Étude 15

[Human Base Meshes 1.4.1, Blender Studio et communauté](https://www.blender.org/download/demo-files/) · [Archive source](https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). SHA-256 de l’archive vérifiée sur le Mac `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515`.

La [référence compressée](../scripts/source/blender-female.obj.gz) conserve uniquement la tête, le haut du cou et les globes de GEO-body_female_realistic. Les trois objets ont été extraits des maillages de base dans Blender 5.0.1, subdivisés par Catmull-Clark deux fois pour la peau et une fois pour les globes, transformés en coordonnées monde puis centrés entre les pivots oculaires et triangulés. Les axes sont X vers la droite de l’image, Y vers le haut et Z vers l’avant, en millimètres. Le lecteur de l’OBJ vérifie l’empreinte du contenu décompressé. Le fichier reste réservé au banc local. La V6 embarque les coefficients dérivés des coupes dans son moteur paramétrique. [Détails et limites](ETUDE-15.md).
