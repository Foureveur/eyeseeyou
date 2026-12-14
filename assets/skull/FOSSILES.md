# Deux bases paléo · EyeSeeYou 5.15

## Provenance et droits

Le [musée d’histoire naturelle de l’Université de Valence](https://sketchfab.com/MUVHN) diffuse ces deux photogrammétries sous le nom **Museo [UV] Historia Natural**. Les objets appartiennent à sa collection « Evolución Humana ». Les auteurs sont reproduits selon le champ « Autor » des fiches du musée.

- **Néandertal · La Ferrassie 1**. [Homo neanderthalensis skull (cast)](https://sketchfab.com/3d-models/homo-neanderthalensis-skull-cast-a1ffe02b7e2f42ff972953484f3212d3), Jose A. Villena, 2019, MGUV 22814. Le musée a numérisé une réplique en résine du spécimen de Dordogne. [GLB distribué par Objaverse](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-068/a1ffe02b7e2f42ff972953484f3212d3.glb).
- **Homo erectus**. [Homo erectus skull (recreation)](https://sketchfab.com/3d-models/homo-erectus-skull-recreation-809bc537e5a648c9bc355f4b1541578d), Jose Luis Herrainz, 2019, MGUV 22821. Il s’agit d’une reconstitution en céramique de l’espèce. La fiche ne l’attribue à aucun spécimen fossile individuel. [GLB distribué par Objaverse](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-148/809bc537e5a648c9bc355f4b1541578d.glb).

Les deux GLB et leurs fiches mentionnent la licence [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/deed.fr). Les données proviennent du corpus [Objaverse, Allen Institute for AI](https://huggingface.co/datasets/allenai/objaverse) distribué sur Hugging Face. Le corpus dans son ensemble relève de l’ODC-By 1.0. Pour chaque adaptation, conserver le nom du musée et de l’auteur, la source, la licence et la description des modifications. Le musée et les auteurs ne cautionnent pas ce projet.

Partiqle Studio a retiré les textures, fusionné les sommets communs, réorienté, uniformément redimensionné et recentré les maillages. Le modèle de La Ferrassie a été simplifié. Les deux pièces ont reçu une quantification spatiale au 1/128 mm, un calcul de visibilité en 96 directions et une projection frontale à deux couches pour le moteur de tissus. La modification d’une morphologie dans l’éditeur ajoute une déformation artistique.

## Calage et limites

Les deux bases sont des numérisations d’objets de musée. Leur géométrie conserve les imperfections des pièces, y compris le fond des cavités reconstitué par le fabricant. Elles n’ont aucune mandibule. Les deux rebords orbitaires et la jonction nasale de la réplique de Valence ont motivé son choix pour La Ferrassie. Tous les modèles conservent leurs asymétries.

Le repère des GLB ne fournit pas d’échelle absolue fiable. Nous avons choisi une largeur de travail de 150 mm dans le premier repère bilatéral, puis orienté chaque objet sur les ouvertures orbitales par rotation rigide. Les dimensions finales ci-dessous sont celles des maillages de travail avant décimation. La fiche du musée donne 23 × 16 × 14,5 cm pour la résine et 21,5 × 17 × 13,5 cm pour la céramique. La différence d’échelle est volontaire.

| Base | Largeur × hauteur × profondeur de travail | Entraxe estimé | Triangles source → web | Sommets web |
| --- | --- | --- | ---: | ---: |
| La Ferrassie 1 | 149,29 × 167,15 × 209,18 mm | 64,8 mm | 443 390 → 135 000 | 67 498 |
| Homo erectus | 150,20 × 130,48 × 201,56 mm | 62,4 mm | 60 000 → 60 000 | 30 000 |

Les globes synthétiques sont centrés en (±32,4 · 0 · 0) et (±31,2 · 0 · 0) mm. Le script contrôle la distance minimale des centres à tous les triangles web quantifiés. Les distances obtenues, de gauche à droite à l’écran, sont de 16,38 et 18,09 mm pour La Ferrassie, de 13,48 et 14,65 mm pour la céramique. Les sphères au repos, de rayon 12 mm, disposent donc d’un dégagement positif. Les paramètres de regard, la position des globes, les tissus et les fibres sont des choix artistiques. Cette interprétation ne renseigne ni sur l’écart pupillaire réel des individus ni sur leur apparence de leur vivant.

## Reproduction

Placer les deux GLB ci-dessus dans un même dossier, en conservant les noms indiqués. Lancer `python scripts/build-fossils.py chemin/du/dossier` depuis la racine du projet. Les empreintes SHA-256 sont vérifiées avant lecture. Versions testées de NumPy, SciPy, trimesh, fast-simplification et Pillow, respectivement 2.5.5, 1.17.1, 5.2.5, 0.2.0 et 12.2.0.

| GLB | SHA-256 |
| --- | --- |
| a1ffe02b7e2f42ff972953484f3212d3.glb | e70fa11f59b2f3aa72106ef27d42021b80b8945dcc9f64cc162403e07a7782f1 |
| 809bc537e5a648c9bc355f4b1541578d.glb | 12e1d6ec3be9d87c3715939a3c0237022396f74664452da863a8d2025c7cf7c6 |

Les fichiers `neanderthal-field.js` et `erectus-field.js` contiennent la profondeur brute et lissée de 137 × 81 échantillons par modèle, calculée sur les triangles originaux alignés. Les fichiers `neanderthal-mesh.js` et `erectus-mesh.js` adoptent le format des bases Visible Human avec un second groupe vide.
