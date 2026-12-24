# Reprendre l'étude du visage

Point au 24 décembre 2026. La V9 est sur la branche `claude/great-noether-8iwi13` ; la V8, en ligne, ne doit pas bouger.

## Règles de travail
1. Comprendre le mécanisme (sources, schéma), mesurer l'écart avec V9, essayer dans une copie, comparer en images.
2. Montrer la comparaison et attendre l'accord avant de toucher à V9.
3. Le cœur du produit : réaction à la caméra, miroir, suivi du visage, réglages. Le plan-séquence n'est pas une priorité.
4. Tout nouveau réglage garde une valeur qui redonne exactement la forme précédente, et supporte ses extrêmes.

## Où en est la charpente (`v9/src/sculpt.js`)
- `structure` : curseur maître, 0 = forme d'avant, 1 = défaut, 2 = extrême. Sa recette est dans `frame`.
- `boneArch`, `boneTemple`, `boneJaw`, `boneAngle`, `muscle…`, `fatCheek` : relief, ajouté par-dessus.
- `jawY`, `jawZ`, `jawSize`, `jawShape`, `jawRamus` : la mandibule bouge comme une pièce, pondérée par `jawbone`.
- `untangle` étale le déplacement là où la peau se plierait ; `halt` arrête la joue avant les dents ; `tuck` garde l'intérieur de la bouche sous la peau ; `beyond` change la forme d'un réglage au-delà de ±1.
- `boneKeys` est séparé de `sculptKeys` pour ne pas changer les visages tirés d'une photo.

## Mesures
| | avant | avec la charpente | repère |
|---|---|---|---|
| Largeur aux pommettes | 130,8 mm | 137,1 mm | 139 mm |
| Largeur aux angles de la mâchoire | 103,6 mm | 107,4 mm | 106 mm |
| Virage de la mâchoire | 18° | 33° | 35° ± 11 |
| Corrélation avec le relief réel, joue et mâchoire | 0 | 0,56 | 1 |

Repères : doi 10.1186/s40902-019-0191-7 pour les largeurs, 12 têtes du modèle pour le virage. Le relief réel vient d'un seul homme, à la mandibule plutôt ouverte (angle 130°) : à pondérer, pas à copier.

## À faire, dans l'ordre
1. Même méthode pour la pommette, l'arcade et l'orbite, le nez, puis le crâne : position, taille, forme.
2. Lèvres et dents qui suivent la mâchoire quand elle avance.
3. Plis restants à fond : oreilles (`earOut` −2 surtout), `eyeSize`, `eyeGap`, `noseBridge`.
4. Réglage femme : angle plus doux, mâchoire plus étroite (doi 10.1007/s00266-024-04300-x).
5. Ensuite : commissures, golfes des cheveux, ombre du coin de l'œil au regard bas, couleur de peau depuis une photo.
6. Jamais testé sur une vraie carte graphique ni une vraie caméra : fluidité et suivi à vérifier en premier sur une machine qui en a.

## Outils
```
node v9/tools/check.mjs                 # contrôle général, dont 32 extrêmes de la charpente
VIS=1 node v9/tools/etude/extremes.mjs  # facettes retournées, réglage par réglage
v9/tools/etude/os.sh                    # os réels recalés, lignes et carte du relief
python3 -m http.server 5188             # depuis la racine, puis http://localhost:5188/v9/
Q='structure=2&jawY=1' GPU=1 node v9/tools/etude/image.mjs essai 5188 0 0.75 1.45
```
`image.mjs` demande Playwright. `?still&view=1&hairStyle=rase` affiche l'argile, et n'importe quel réglage se passe dans l'adresse.

L'artefact V9 sert les mêmes fichiers, sauf `ui.js` : le lien des crédits y vaut `v9/NOTICE.md` et le bouton de capture est retiré.

Os et muscles : BodyParts3D, © 2008 Life Science Integrated Database Center (Database Center for Life Science), CC BY-SA 2.1 Japan. Ils ne sont pas dans le dépôt.
