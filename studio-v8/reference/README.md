# Référence visuelle Naturel, EyeSeeYou V5.15

Les quatre PNG contiennent directement la sortie WebGL2 à 1152 × 720, à l’échelle 1, sans interface ni recadrage. Chaque pose part d’un moteur neuf à t = 0. Le script ne charge aucun code applicatif V7.

| Fichier | Cadrage | Clignement | Haut droit | Bas droit |
| --- | --- | ---: | ---: | ---: |
| [naturel-515-open.png](naturel-515-open.png) | Œil de droite à l’écran | 0 | 0,128 | 0,075 |
| [naturel-515-pair.png](naturel-515-pair.png) | Paire | 0 | 0,128 | 0,075 |
| [naturel-515-half.png](naturel-515-half.png) | Œil de droite à l’écran | 0,5 | 0,564 | 0,5375 |
| [naturel-515-closed.png](naturel-515-closed.png) | Œil de droite à l’écran | 1 | 1 | 1 |

Les deux dernières colonnes sont les commandes de fermeture internes du rendu, avant inversion EyeMech. Les images décrivent des poses statiques indépendantes. Elles ne mesurent ni l’inertie ni la cadence d’un clignement.

## Reproduction locale

Les scripts utilisent les chemins relatifs à ce dossier. Le code V5.15, les shaders et les champs anatomiques proviennent de [tests/fixtures/515](../tests/fixtures/515/). Les deux textures partagées sont [iris.webp](../assets/iris.webp) et [skin.webp](../assets/skin.webp). Les 50 empreintes SHA-256 correspondent aux entrées qui ont produit ces PNG.

Depuis la racine du dépôt, contrôler les 50 fichiers d’entrée, les quatre PNG et les cinq contours, avec Node.js seul.

```sh
node reference/landmarks.mjs --verify
```

Pour rejouer les quatre rendus et les deux contrôles historiques, utiliser les dépendances du projet et une installation de Chrome.

```sh
node reference/capture.mjs --verify
```

Les deux commandes ci-dessus lisent la référence sans la modifier. **Pour remplacer les fichiers du banc**, lancer d’abord `node reference/capture.mjs`, puis `node reference/landmarks.mjs`. Le premier script produit les PNG et le manifeste. Le second calcule les contours.

Playwright crée un profil temporaire sans fenêtre. Il sert toutes les requêtes de page en mémoire, sans démarrer de serveur ni activer la webcam. Le canal par défaut est `chrome`, modifiable avec `CHROME_CHANNEL`. La comparaison graphique est stricte et tient compte du navigateur et du GPU. Une autre plateforme peut produire des octets différents.

À la constitution de la référence, Chrome 159.0.8154.107 sur ANGLE Metal Apple M3 Pro a produit deux fois les mêmes quatre PNG, bit à bit. Deux captures JPEG à 1440 × 900 et de qualité 94 ont aussi reproduit les empreintes des archives d’accueil, œil et paire. Leurs SHA-256 sont intégrés au script, sans dupliquer les images.

## Pose et axes

Le script conserve `defaults` de `src/config.js` et la symétrie naturelle, avec `syncLids=false`. L’éclairage fenêtre est à −32° en azimut, +26° en élévation et 0 EV. Le modèle a un entraxe de 56 mm, un rayon d’iris de 5,54 mm et un globe de 12 mm de rayon. La méthode est celle de l’accueil figé, avec un instantané manuel du moteur, puis `frown`, puis `makeRenderer(canvas, deformBrow)`. Le rendu actif utilise les volumes, le contact, les cils et la réfraction. La qualité automatique à l’échelle 1 correspond à 14 segments par cil. L’état complet de chaque pose et les statistiques WebGL sont sauvegardés dans le manifeste.

```js
const engine = new Presence({seed:431})
const frame = frown(engine.snapshot({x:0,y:0,near:0,blink,pupil:.385},c),c)
```

Le champ orthographique `[largeur, hauteur, centreX, centreY]` est en millimètres. L’axe X croît vers la droite de l’écran, l’axe Y vers le haut. Les points `[u,v]` en pixels partent du bord supérieur gauche. Le premier pixel est centré en `[0.5,0.5]`.

| Vue | focus | zoom | panX | panY | Champ |
| --- | ---: | ---: | ---: | ---: | --- |
| Œil | 1 | 109 / 39,5 | 0,7 | 1,75 | `[39.5,24.6875,28.7,1.75]` |
| Paire | 0 | 1 | 0 | 0 | `[109,68.125,0,0]` |

```js
u = 576 + (X - centreX) * 1152 / largeur
v = 360 - (Y - centreY) * 720 / hauteur
```

Le côté `s=+1` est à droite de l’écran, le canthus nasal à gauche de ce gros plan. Le shader `center(s)` ajoute 0,1 × s mm en hauteur. À respiration nulle, les centres sont donc `(28,0.1)` et `(-28,-0.1)`. Le premier se projette en `[555.585,408.122]` en gros plan. Le repère Y = 0 passe à v = 411,038. Dans la vue paire, le centre gauche est `[280.073,361.057]`, le droit `[871.927,358.943]`.

## Comparer les contours

`landmarks.mjs` emploie la fonction V5.15 `outline` et applique le décalage d’extrémité du volume transmis à `margin` dans `shape.glsl`. Il échantillonne les 1 025 abscisses du profil du canthus nasal au canthus temporal. Chaque entrée `landmarks.json` contient le centre `axis`, puis les triplets `[u,vHaut,vBas]` pour les canthus, l’axe optique et tout le contour. Les marges sont calculées avant lissage, ombrage, larmes et cils. L’abscisse exacte de l’axe utilise la courbe continue. Le shader interpole ses deux échantillons voisins.

| Œil droit en gros plan | Canthus nasal | Marge haute à u = 555,585 | Marge basse à u = 555,585 | Canthus temporal |
| --- | --- | ---: | ---: | --- |
| Ouvert | `[104.448,483.343]` | 272,731 | 542,287 | `[936.804,431.162]` |
| Demi-fermé | `[104.448,485.034]` | 394,134 | 528,912 | `[936.804,427.589]` |
| Fermé | `[104.448,486.726]` | 523,708 | 523,708 | `[936.804,424.016]` |

Au centre de l’image fermée, le trait le plus sombre de la paupière est visible quelques pixels au-dessus de la jonction mathématique. Pour un contrôle de couleur ou de contraste, se reporter au PNG.
