# V9 · Sources et transformations

## GNM Head v4
© Google LLC, [github.com/google/GNM](https://github.com/google/GNM), [Apache 2.0](LICENSE-GNM.txt).

`assets/head.bin` et `assets/identity.bin` sont des œuvres dérivées de la variante OpenXR du modèle, produites par `tools/build.py`. Modifications par Partiqle Studio :
- langue retirée, 63 expressions nommées conservées, déplacements quantifiés et rendus épars ;
- occlusion et épaisseur calculées par lancer de rayons ;
- masques de matière (zones grasses, pores, implantation des cheveux et de la barbe, cavité nasale) dessinés pour ce projet ;
- à l’exécution : subdivision, contact des paupières avec la cornée et plis ajoutés à la géométrie.

GNM Prediction n’est pas utilisé. Le modèle est statistique : il reflète la population mesurée par ses auteurs et ne couvre pas tous les visages. Un visage généré ne représente personne et ne permet de déduire aucun trait d’un individu.

## Créations de ce projet
Rides, pores, taches, vaisseaux, plis et pilosité sont procéduraux. Ils ne viennent pas de scans. Les textures d’iris et de peau sont celles de la V5, originales et synthétiques.

## Technique
La diffusion sous la peau suit l’approche séparable de Jimenez et al., *Separable Subsurface Scattering* (2015). Police Space Mono sous [OFL 1.1](../assets/fonts/LICENSE).
