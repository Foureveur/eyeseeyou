# Pavillon de l’oreille · étude de surface

Les deux oreilles font partie du maillage de tête [HM08](SOURCES.md). Les corrections s’appliquent à la cage déjà déformée par les paramètres de visage, avant les expressions et les deux subdivisions de Catmull–Clark. Les anneaux de sommets proches de l’attache amortissent le mouvement. L’anneau qui rejoint le scalp reste solidaire de la tête.

## Repères

- **Hélix et anthélix.** Le rebord ourlé, la gouttière de la scapha et les deux branches de l’anthélix doivent se lire séparément. La fosse triangulaire se loge entre ces branches. La nomenclature et la vue latérale de [Hunter et al., *Elements of morphology: Standard terminology for the ear*](https://doi.org/10.1002/ajmg.a.32599) ont guidé le choix des points.
- **Conque et entrée du conduit.** Le relief de la racine de l’hélix traverse une partie de la conque. Le tragus et l’antitragus encadrent une échancrure. Les vues de trois quarts servent à contrôler cette profondeur. Voir la [description anatomique du pavillon, NCBI Bookshelf](https://www.ncbi.nlm.nih.gov/books/NBK470359/).
- **Lobule.** Le lobule est dépourvu de l’armature cartilagineuse du reste du pavillon. La revue [*Partial Ear Defects*, section « Normal Auricular Architecture »](https://pmc.ncbi.nlm.nih.gov/articles/PMC5550313/) donne un ordre de grandeur de 55 à 65 mm pour la longueur de l’oreille adulte. Les profils et les limites des curseurs sont des choix de sculpture.

## Réglages et contrôle

Dans **Forme → Oreilles**, **Taille** agit surtout sur la hauteur et légèrement sur la largeur. **Décollement** fait pivoter le pavillon autour de son attache antérieure. **Lobule** allonge ou raccourcit la partie inférieure, avec un léger changement de projection. Les trois contrôles sont bilatéraux.

Les deux sommets repères 3870 et 3885 se trouvent sur le bord supérieur et le lobule du côté +X. Sur la surface subdivisée au repos, leur distance est d’environ 55,7 mm pour Nova et 57,2 mm pour Eliott avec les trois réglages à zéro. Cette distance sert de témoin interne. Pour Eliott, déplacer uniquement **Taille** de −1 à +1 la fait varier d’environ 51,5 à 62,9 mm.

Sur les quatre profils au repos, les 27 combinaisons par profil des valeurs −1, 0 et +1 ont été contrôlées dans la région des oreilles. Le test de séparation des triangles de peau sans sommet commun n’a détecté aucune auto-intersection dans les 108 poses. Ce contrôle local ne couvre ni toutes les interpolations, ni les gestes, ni le contact avec les cheveux ou les structures internes.

## Limites

Il s’agit d’une sculpture de surface. Le conduit auditif reste suggéré à son entrée. Le cartilage du pavillon n’est pas individualisé sous la peau. Les petites irrégularités, l’orientation et l’attache du lobule restent tributaires de la cage de départ. Le modèle n’a fait l’objet d’aucune validation clinique.
