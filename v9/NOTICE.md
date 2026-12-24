# V9 · Sources et transformations

## GNM Head v4
© Google LLC, [github.com/google/GNM](https://github.com/google/GNM), [Apache 2.0](LICENSE-GNM.txt).

`assets/head.bin` et `assets/identity.bin` sont des œuvres dérivées de la variante OpenXR du modèle, produites par `tools/build.py`. Modifications par Partiqle Studio :
- langue retirée, 63 expressions nommées conservées, déplacements quantifiés et rendus épars ;
- occlusion et épaisseur calculées par lancer de rayons ;
- masques de matière (zones grasses, pores, implantation des cheveux et de la barbe, cavité nasale) dessinés pour ce projet ;
- à l’exécution : subdivision, contact des paupières avec la cornée, contour de l’œil réglable et plis ajoutés à la géométrie.

GNM Prediction n’est pas utilisé. Le modèle est statistique : il reflète la population mesurée par ses auteurs et ne couvre pas tous les visages. Un visage généré ne représente personne et ne permet de déduire aucun trait d’un individu.

## Charpente
Les lignes de l’os et des muscles (mâchoire, pommette, masséter, cou) sont relevées sur un crâne réel recalé dans la tête moyenne : « BodyParts3D, © 2008 Life Science Integrated Database Center (Database Center for Life Science), licensed under CC Attribution-Share Alike 2.1 Japan ». Le modèle lui-même n’est pas inclus. Ces lignes, dans `src/sculpt.js`, restent sous la même licence.

## Créations de ce projet
Rides, pores, taches, vaisseaux, plis et pilosité sont procéduraux. Ils ne viennent pas de scans. Les textures d’iris et de peau sont celles de la V5, originales et synthétiques. L’optique de l’œil, les formes de pupille, les vaisseaux, la lumière Spot et l’implantation des cils et des sourcils sont repris de la V8 et adaptés à ce visage.

## Suivi du visage
`assets/vision/` contient MediaPipe Face Landmarker et Hair Segmenter (coupe lue sur une photo), © Google LLC, Apache 2.0 ([licence](assets/vision/LICENSE.txt), [notices](assets/vision/NOTICE.txt)), sans modification. L’analyse se fait sur l’appareil : aucune image n’est envoyée ni enregistrée. `src/tracking/` reprend les suivis de la tête et des yeux de la V8.

## Technique
La diffusion sous la peau suit l’approche séparable de Jimenez et al., *Separable Subsurface Scattering* (2015). Police Space Mono sous [OFL 1.1](../assets/fonts/LICENSE).
