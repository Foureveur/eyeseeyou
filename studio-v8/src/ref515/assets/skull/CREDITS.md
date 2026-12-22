# Crâne · Visible Human Female

Les deux géométries proviennent de la série **Visible Human Female** du Visible Human Project de la National Library of Medicine. La University of Denver a réaligné les images de scanner. L’équipe BoneHub a segmenté les structures avec une assistance logicielle et une vérification humaine. La mandibule forme une pièce distincte. Le crâne et le maxillaire appartiennent à la même segmentation. La denture est absente du maillage.

- Seyed Hamidreza Alavi et Malte Asseln (2026), [Visible Human 3D Models](https://doi.org/10.57967/hf/10464), [données et méthode](https://huggingface.co/datasets/BoneHub/visible-human-3d-models).
- T. E. Andreassen, D. R. Hume, L. D. Hamilton et al. (2023), [Three Dimensional Lower Extremity Musculoskeletal Geometry of the Visible Human Female and Male](https://doi.org/10.1038/s41597-022-01905-2), Scientific Data 10, 34. Cette référence concerne notamment les données TDM alignées, la segmentation crânienne est celle de BoneHub.

Les données sont diffusées sous [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Les adaptations décrites ici sont réalisées pour EyeSeeYou par Partiqle Studio. Les auteurs de l’étude ne cautionnent pas ce projet.

## Reconstruction locale

Télécharger les deux STL [crâne et maxillaire](https://huggingface.co/datasets/BoneHub/visible-human-3d-models/resolve/main/visible_human_3d_models/CT/Mesh/02_Female/SKULL/SKULL_CRANIAL_MAXILLA.stl) et [mandibule](https://huggingface.co/datasets/BoneHub/visible-human-3d-models/resolve/main/visible_human_3d_models/CT/Mesh/02_Female/SKULL/SKULL_MANDIBLE.stl). Le script vérifie les empreintes SHA-256 avant conversion. Depuis la racine du projet, exécuter `python scripts/build-skull.py chemin/du/dossier` dans un environnement contenant numpy, scipy, trimesh et fast-simplification. Versions testées respectivement 2.5.5, 1.17.1, 5.2.5 et 0.2.0.

Les coordonnées en mm sont recentrées sur (241,5 · 150 · 1618,4), les axes sont réorientés et le lacet est corrigé de 0,05 radian. En vue source, aucune mise à l’échelle de l’anatomie. Le modèle d’étude interactif est décimé de 905 276 à 157 500 triangles, quantifié au 1/128 mm et éclairé avec une occlusion précalculée dans 96 directions. La précision numérique n’indique pas la résolution clinique. La carte d’appui est extraite par projection frontale des triangles d’origine avant décimation. Elle comporte une couche de profondeur et une seconde lissée pour l’enveloppe des tissus.

Le repère des yeux et l’écart de 58,56 mm sont des estimations faites sur la projection des orbites. Les globes, cornées, tissus et morphologies artistiques ne sont pas fournis par l’atlas. Le modèle sert à l’exploration visuelle. Aucune validation clinique.
