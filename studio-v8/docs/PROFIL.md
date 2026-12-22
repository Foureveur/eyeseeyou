# Profil Eliott

Le réglage de morphologie interpole entre la base historique de cette étude et une adaptation de la cible masculine adulte HM08. Eliott utilise la seconde extrémité et ses propres réglages d’entraxe, de mâchoire, d’orbites et de nez. Le profil est un choix de personnage, sans prétention à représenter les hommes en général.

## Origine et reproduction

Les trois cibles `*-male-young.target.gz` de [MakeHuman Community, MPFB 2, révision 2323214](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data/targets/macrodetails) sont des données [CC0 1.0, section C](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/LICENSE.md). La licence de l’atlas interne reste celle décrite dans [les crédits](SOURCES.md).

Pour régénérer la table depuis la racine de la V6 avec Python, NumPy et SciPy, utiliser la révision indiquée du dossier MPFB contenant `src/mpfb/data`.

```sh
python3 scripts/source/masculine.py /chemin/vers/mpfb2
```

Le script compare les cibles masculines et féminines avec les mêmes pondérations que l’extraction initiale (65 %, 25 %, 10 %). Il recentre la différence sur le milieu des joints oculaires. Le gain vertical réduit à 48 % préserve de la hauteur sous le menton. Les anneaux palpébraux et la hauteur du bord inférieur du cou restent fixes. La largeur du cou évolue jusqu’à la coupe. Le déplacement des points de contrôle de la peau, enregistré au centième de millimètre, se combine aux autres paramètres avant les expressions.

Une grille symétrique de pas 12 mm propage les grands changements de volume dans l’os, les cartilages et les tissus de l’atlas. Le code calcule les déplacements de chaque pièce une fois par interpolation trilinéaire. Il conserve le détail de surface propre à HM08, avec une atténuation locale aux appuis du nez et des lèvres ainsi qu’aux tempes. Le calage reste artistique.

## Vérification

Sur Eliott, la course initiale des tissus palpébraux traversait la peau à la fermeture complète. La rotation dépend désormais de la taille et de l’ouverture des yeux. Les contrôles par axes séparateurs de `scripts/atlas/check_final.py` et `verify_fat.py` n’ont détecté aucune paire de triangles en intersection entre peau et atlas ni entre graisse et autres pièces dans les cinq configurations testées.

| Configuration | Réglages modifiés par rapport à Eliott |
| --- | --- |
| Repos | Aucun |
| Fermeture | blink = 1 |
| Sourire | smile = 0,72 · cheek = 0,16 · part = 0,13 |
| Froncement | frown = 0,8 · part = 0,08 |
| Interpolation | masculine = 0,5 |

Ces essais statiques excluent les globes optiques et les cheveux. Ils ne constituent ni un contrôle continu des collisions pendant les gestes ni une validation clinique.
