# EyeSeeYou · Où le regard a changé

**Le premier écart apparaît dès la V5.16.** Le personnage de départ passe de Naturel à Nova. Le dossier de rendu est alors identique à celui de la V5.15. La refonte du visage arrive ensuite. On peut juger séparément le choix du personnage, la forme des paupières et l’optique.

Le fichier de l’iris est identique à l’octet près en V5.15, V5.23 et V6 étude 22. Même constat pour la texture de peau. La réfraction, la pigmentation, l’éclairage et la façon de poser ces textures ont changé. La vignette `assets/eyes/nova.webp` de la V5.16 sert au sélecteur.

## Les réglages de départ

Valeurs du code, sans brouillon utilisateur, en vue peau. La pupille indiquée est celle d’une pose manuelle. En mouvement, la lumière et le moteur la font varier.

| Paramètre | V5.15 Naturel | V5.16 Nova | V6 étude 22 Nova |
|---|---:|---:|---:|
| Entraxe demandé, mm | 56 | 56 | 60 |
| Rayon de contact du globe, mm | 12 | 15,7 | 15,75 environ |
| Rayon d’iris avant réfraction, mm | 5,54 | 9,83 | 8,03 environ |
| Profondeur optique, mm | 3,37 | 5,18 | 4,70 en étude 19 |
| Pupille, fraction du rayon d’iris | 0,385 | 0,56 | 0,54 |
| Mélanine artistique | 0 | 0,93 | 0,84 |
| Teinte / saturation | 0 / 0,74 | 0,18 / 0,60 | 0 / 0,60 |
| Intensité du limbe | 0,52 | 0,82 | 0,76 |
| Brins supérieurs / inférieurs avant filtrage | 154 / 83 | 213 / 123 | 138 / 72 |
| Lumière réfléchie | Fenêtre | Fenêtre | Fenêtre et studio HDR |

En V5.16, Nova élargit l’ouverture de 28,3 à 33,4 mm. Les arcs haut et bas passent de 8,91 et 2,24 à 11,5 et 5,7. Le gain pupillaire passe de 1 à 1,37. Les cils sont aussi 1,75 fois plus longs au réglage général et 1,68 fois plus épais. La caroncule passe de 1 à 0,81.

**Ne pas copier les nombres à l’aveugle.** En V5, `iris` règle la teinte et `radius` le rayon en millimètres. En V6, `irisTint` règle la teinte et `iris` une fraction du rayon de contact. Sur Nova, 0,51 × (14,75 + 1,12 × 0,89) ≈ 8,03 mm. Pour viser 5,54 mm sur ce globe, le premier essai géométrique vaut donc 0,352. Le diamètre apparent dépend encore de la cornée et du cadrage. La V5 multiplie l’ouverture par un facteur, la V6 déforme une boucle du maillage. Il faut relever les commissures et les deux bords en pixels.

## Chronologie des changements visibles

Les identifiants courts se lisent dans les dépôts locaux respectifs. Les fonctions facultatives sont indiquées séparément des réglages actifs.

| Version et commit | Effet sur le regard |
|---|---|
| V5.15 · `c87237e` | Naturel, rayons parallèles, globe et calotte analytiques. Film lacrymal, ménisque et repli interne calculés au bord de l’ouverture. |
| V5.16 · `c79fbee` | Nova par défaut hors brouillon et banc. Contrôle à la manette et reflet vidéo sur pose fixe en option. Même arbre Git de rendu que V5.15, `7fad1d8`. |
| V5.17 · `daa41c6` | Peau amincie de 54 % près des cils, viscosité locale ×0,70. Arrondi du coin externe en surface. |
| V5.18 et 18.1 · `a18a595`, `da2f60e` | Réserve de matière comprimée au coin externe avec le volume actif, puis fondu vers joue et tempe. |
| V5.19 · `03a04e8` | Muscle sous-orbitaire et deux couches graisseuses actifs, masque lumineux élargi. Le shader du globe reste celui de V5.15, `b7e0c21`. |
| V5.20 · `e1fe806` | Nouveau raccord du nez aux orbites, normales du prolongement du globe dans deux directions, ombre de l’arête et découpage au noir. |
| V5.21 · `8d96987` | Largeur et douceur du limbe réglables. La rampe initiale 0,78–0,97 est préservée. Portrait 3D optionnel avec rayons en perspective, relief lacrymal et profondeur de champ facultative. |
| V5.22 et 23 · `ac543e2`, `6099fc0`, `f69d47a` | Support commun front-arcades-racine, retrait d’une ombre fixe, raccord de joue adouci en portrait. Aucune nouvelle modification de `globe.glsl`. |
| V6 initiale · `6977aab`, `33cde34`, `8dc72e7`, `1cd9dbf` | Tête HM08 et couches de Z-Anatomy recalées. Port du regard Nova sur deux sphères. La cornée optique est distincte du contact avec la peau. Boucles des paupières, implantation des poils, occlusion et matière de peau reconstruites. Moteur de présence et sortie EyeMech repris. |
| V6 études 03–12 · `9b39984` à `bacb3ef` | Cyclope et banc EyeMech en option. Mobilité des joues, graisse, volumes malaires et tempes modifient l’entourage de l’œil. Le premier miroir concerne la bouche. |
| V6 études 13–15 · `28daa12`, `ea13f67`, `e10b336` | Miroir du regard, des paupières et de la tête en option. Implantation des sourcils, jonction nasale, rotation des tempes et ovale revus. |
| V6 étude 16 · `cc354bb` | Recul de l’orbite et du globe de Nova, soutien latéral et retour des paupières au coin externe. Rayon et entraxe conservés par rapport à l’étude 15. |
| V6 étude 17 · `c71261d` | Arcade, sillon sous-orbitaire, bord interne humide sur la peau, ancrages des yeux et sourcils. Focale et bokeh réglables, bokeh initialement nul. |
| V6 étude 18 · `1729e46` | Transition joue-tempe, portrait d’après photo en option. En argile, yeux et sourcils démarrent en argile et peuvent retrouver leur couleur séparément. |
| V6 étude 19 · `9b75d46` | Nouvelle optique active par défaut. Deux interfaces réfractantes, trois lectures décalées des fibres et environnement HDR. Étude 18 sélectionnable dans Optique → Cornée. |
| V6 études 20–22 · `026f0dd`, `8e6ebed`, `027764a` | Travail centré sur le sourire, les tractions et les couronnes. Le diff de 19 à 22 est vide pour les optiques, les cils, les deux coins des yeux, les ancrages oculaires et le suivi du regard. |

## Arbitrage proposé avant toute restauration

1. **Figer Naturel en référence.** Même fixation, même pupille mesurée, même distance entre centres, même résolution. Comparer un œil puis la paire. Désactiver suivi, pose automatique et bokeh. Noter les écarts impossibles à égaler.
2. **Isoler le matériau.** Sur le même visage V6, ramener la mélanine à 0, la saturation à 0,74 et le limbe à 0,52. Conserver la texture. Observer la lecture des fibres et le passage iris-sclère.
3. **Isoler les reflets.** Tester le studio à 0 puis à 1, ensuite les cornées 18 et 19 à studio nul. Vérifier de face et de biais le mouvement du reflet par rapport à la pupille. La cornée 18 reste un port 3D.
4. **Juger les bords en mouvement.** Comparer le ménisque inférieur, le point blanc du coin interne et les racines des cils au repos, à mi-fermeture et au clignement complet. Un simple réglage de brillance ne rétablit pas un volume manquant.
5. **Préserver le visage et les commandes.** Garder le support de la tête, les ancrages et le miroir indépendants de la décision optique. Un retour global ferait aussi perdre ces acquis. Choisir ensuite pour chaque composant entre conserver, rétablir ou retravailler.

### Pistes de vérification

V5 · `src/config.js`, `src/eye-styles.js`, `src/lab.js`, `src/render/globe.glsl`, `docs/PEAU-V517.md` à `docs/GALBE-V523.md`.

V6 · `src/rig.js`, `src/hair.js`, `src/medial-canthus.js`, `src/materials.js`, `src/optics/{eye,aperture,nova}.js`, `docs/ETUDE.md` et études 13 à 22.

Objets Git communs · `assets/iris.webp` = `10bf690738d3a929e8155dea83bc5e0f140a6d7a` · `assets/skin.webp` = `1611501e37f5ae68648573987940be0955caeaa6`.
