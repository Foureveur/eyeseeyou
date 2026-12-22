# Un même regard pour EyeSeeYou et Noma

## Une personnalité, deux interprétations

L’attention, l’hésitation, la curiosité, les saccades et le rythme des clignements appartiennent au moteur de présence. À chaque instant, la tête numérique et un éventuel œil physique Noma pourraient recevoir le même état horodaté. Chaque sortie l’interpréterait selon ses moyens.

Le moteur numérique peut conserver deux orientations légèrement différentes, une pupille mobile et les expressions du visage. Pour le mécanisme à six servos, l’adaptateur doit ramener les orientations à une direction commune. Il perd alors la vergence indépendante. Si Noma n’utilise qu’un œil, il pourra sélectionner les deux paupières correspondantes.

## Banc de simulation de l’étude 03

[Ouvrir le banc local](http://127.0.0.1:5186/?profile=Eliott&lab=mech) ou choisir **Présence → EyeMech**. Cliquer sur **Animer le regard** puis **Capturer**. Cligner et choisir **Exporter**. Le JSON contient au plus 3 600 échantillons, avec le temps écoulé en millisecondes, la séquence, la source du moteur, les consignes et les courses simulées. La cadence dépend de l’affichage.

Le moteur produit un seul état par pas. Le rendu et le banc lisent cet état. La modification d’une consigne passe uniquement cet axe en manuel sur le banc. **Moteur** rétablit le suivi. Pour simuler un axe inversé, saisir une fin de course inférieure au début. Le point milieu est maintenu entre les deux extrémités. Chaque demi-course utilise sa propre interpolation linéaire.

La gauche désigne le côté gauche du schéma vu de face. Une paupière vaut 0 à la fermeture et 1 à pleine ouverture. Les courses calculées restent dans [0, 1]. Elles ne spécifient ni angle de servo ni rapport cyclique. Le banc n’ouvre aucun port et ne transmet aucune donnée au mécanisme.

## Interface logique

| Sortie | Convention de travail |
| --- | --- |
| `x` et `y` | Direction commune entre −1 et +1 sur chaque axe, centre à 0 |
| `TL` et `TR` | Paupières supérieures gauche et droite, course normalisée entre 0 et 1 |
| `BL` et `BR` | Paupières inférieures gauche et droite, course normalisée entre 0 et 1 |

L’adaptateur doit expliciter le repère gauche/droite, le sens de chaque course et les limites propres à l’exemplaire. Il doit aussi gérer vitesse, accélération et perte de signal. Si le moteur a déjà coordonné les paupières avec le regard vertical, appliquer cette coordination une seconde fois sur la carte fausserait le geste.

## Ce que permet la carte publiée

La [fiche EyeMech ε3.4](https://nmrobots.com/products/eyemech-%CE%B53-4-with-on-board-face-tracking) renvoie au [dépôt de Will Cogley](https://github.com/will-cogley/EyeMech_Epsilon/tree/main/Code). Le [programme MicroPython étudié](https://github.com/will-cogley/EyeMech_Epsilon/blob/9ce233d19750ae813e6dc0d9894d89b1f9eb7f52/Code/NewFaceFollower.py) correspond à la révision `9ce233d19750ae813e6dc0d9894d89b1f9eb7f52`. Il commande deux axes communs et quatre paupières. La liaison UART interroge le Grove Vision AI V2 pour obtenir les détections. La manette utilise des entrées analogiques et des boutons.

Ce programme ne définit aucune commande USB pour recevoir nos six valeurs. Le [port série USB de MicroPython](https://docs.micropython.org/en/v1.24.0/rp2/quickref.html) donne accès à la console. Une future expérimentation pourrait associer un récepteur dédié sur la carte à [Web Serial](https://developer.chrome.com/docs/capabilities/serial) ou à un pont local. Première étape proposée, rejouer les mêmes séquences en simulation et comparer les trajectoires. Aucun essai matériel effectué. Le guide du dépôt vise ε3.2 et la révision installée sur ε3.4 reste à vérifier.

## Réutilisation

Le [fichier de licence](https://github.com/will-cogley/EyeMech_Epsilon/blob/9ce233d19750ae813e6dc0d9894d89b1f9eb7f52/License.txt) indique [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr). L’auteur demande de le contacter pour une application commerciale de sa conception. Cette étude ne reprend aucun code du fabricant.
