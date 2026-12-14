# Visible Human Male · EyeSeeYou 5.15

## Provenance et réutilisation

Le crâne et la mandibule proviennent de la série **Visible Human Male** du Visible Human Project de la National Library of Medicine. L’Université de Denver a réaligné les images de scanner. L’équipe BoneHub a segmenté les structures avec une assistance logicielle et une vérification humaine. La base décrit un individu. Elle ne représente pas une morphologie masculine moyenne.

- Seyed Hamidreza Alavi et Malte Asseln (2026), [Visible Human 3D Models](https://doi.org/10.57967/hf/10464), [données et méthode de segmentation](https://huggingface.co/datasets/BoneHub/visible-human-3d-models).
- T. E. Andreassen, D. R. Hume, L. D. Hamilton et al. (2023), [Three Dimensional Lower Extremity Musculoskeletal Geometry of the Visible Human Female and Male](https://doi.org/10.1038/s41597-022-01905-2), Scientific Data 10, 34. Cette référence concerne notamment les données TDM réalignées.

Les données sont diffusées sous [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/deed.fr). Partiqle Studio a adapté les données pour EyeSeeYou. Les auteurs de l’étude ne cautionnent pas ce projet.

## Reconstruction locale

Télécharger les fichiers STL [crâne et maxillaire](https://huggingface.co/datasets/BoneHub/visible-human-3d-models/resolve/main/visible_human_3d_models/CT/Mesh/01_Male/SKULL/SKULL_CRANIAL_MAXILLA.stl) et [mandibule](https://huggingface.co/datasets/BoneHub/visible-human-3d-models/resolve/main/visible_human_3d_models/CT/Mesh/01_Male/SKULL/SKULL_MANDIBLE.stl) dans un même dossier, séparé du dossier des fichiers féminins. Les noms de fichiers sont identiques dans les deux collections. Lancer `python scripts/build-skull.py --male chemin/du/dossier` depuis la racine du projet. Versions testées de NumPy, SciPy, trimesh et fast-simplification, respectivement 2.5.5, 1.17.1, 5.2.5 et 0.2.0.

Le script vérifie les empreintes SHA-256 publiées par BoneHub avant conversion. Il produit `male-mesh.js` et `male-field.js` dans ce dossier. Le crâne et le maxillaire forment une seule segmentation. La mandibule conserve sa position relative. Les dents ne sont pas segmentées séparément.

| Fichier | SHA-256 | Triangles source | Triangles web |
| --- | --- | ---: | ---: |
| SKULL_CRANIAL_MAXILLA.stl | cbd75bace69d687d5cddf2fb9550818614ad277c692351ed747eaca426d487c5 | 599 516 | 135 000 |
| SKULL_MANDIBLE.stl | 8095c784bf179f4daf4d979952840a12dfc2f150c5ae2901e2a682214e373e6f | 70 072 | 22 500 |

## Repère des yeux et limites

Les deux pièces subissent la même transformation rigide, sans changement d’échelle. L’origine retenue se trouve en (250,6 · 129 · 1 768,4) mm dans le repère du scanner. Le lacet de 0,0163 radian et le roulis de 0,0417 radian proviennent de l’ajustement d’un plan de symétrie sur la région antérieure. Les asymétries de la surface sont conservées.

Le maillage interactif compte 78 622 sommets. La quantification au 1/128 mm et le calcul d’occlusion dans 96 directions reprennent le procédé de la base féminine. La carte d’appui de 137 × 81 échantillons provient de la projection des triangles source, avant simplification. Elle contient une profondeur brute et un appui lissé.

Les centres des globes virtuels sont placés en (−32 · 0 · 0) et (+32 · 0 · 0) mm. En contrôle, les deux ouvertures de la carte brute au seuil de profondeur de −15 mm ont pour barycentres projetés (−32,08 · −0,09) et (+32,02 · +0,01) mm. Sur la version décimée, les distances minimales des centres virtuels à la surface osseuse atteignent respectivement 14,82 et 15,15 mm, ce qui laisse de la place aux sphères de rayon 12 mm au repos.

Le choix de la profondeur et de l’entraxe de 64 mm sert au calage visuel. Les données osseuses seules ne donnent pas la position exacte des globes du sujet. Le regard, les fibres musculaires et les tissus de l’application sont synthétiques. Le modèle n’a pas de validation clinique.
