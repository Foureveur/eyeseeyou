# EyeSeeYou · V8

[Guide de lecture, installation et tests](LECTURE.md) · [Sources](src/) · [Tests](tests/)

La première visite ouvre le gros plan avec le spot 3D. **E** sélectionne l’éclairage Relief 5.15 et **F** réactive le spot. Le navigateur mémorise le choix. Un lien avec le paramètre `peau` reste prioritaire pour les comparaisons.

[Cornée et coin interne](revue/coin/index.html) · [Continu et V8 initiale](revue/index.html) · [Réglages et résultats V8](V8.md) · [Générer la version autonome](LECTURE.md#lancer-le-projet)

## Plan-séquence

Étude 3D locale. Le profil **Naturel** ouvre le gros plan avec suivi du pointeur sur une installation vierge. Le bouton **Plan-séquence** parcourt cinq cadrages en 17 secondes. La tête pivote, le regard compense et le personnage sourit avant le retour au point de départ. Le curseur permet de suspendre et parcourir le mouvement. Les réglages déjà enregistrés restent disponibles.

[Œil sous le spot](http://127.0.0.1:5218/?profile=Naturel&frame=eye&peau=F) · [Regard en studio](http://127.0.0.1:5218/?profile=Naturel&frame=pair&peau=E) · [Essai avec bokeh](http://127.0.0.1:5218/?profile=Naturel&frame=eye&peau=F&bokeh=1) · [Comparaison](http://127.0.0.1:5218/comparaison/?fondu=1)

## Vérifier le visage de face

[Vue rapprochée sans spot](http://127.0.0.1:5218/?profile=Naturel&frame=close&peau=E) · [Même vue avec le spot](http://127.0.0.1:5218/?profile=Naturel&frame=close&peau=F)

Dans **Atelier → Forme → Arcades**, le profil **Naturel** utilise **Relief** à 1 mm et **Hauteur** à +0,3 mm. Les anciennes valeurs sont 1,55 mm et 0 mm. Ces valeurs sont des commandes relatives de sculpture. La hauteur de l’arcade et la position des poils du sourcil restent réglables séparément. Les deux commandes pilotent à la fois la déformation du visage et le support de la paupière. Les réglages asymétriques des poignées sont conservés.

**Tourner** fonctionne à la souris ou au doigt dans les cinq cadrages. Faire glisser le modèle, puis utiliser **De face** ou double-cliquer sur le visage pour retrouver le cadrage initial. La rotation suspend le suivi du pointeur. Le plan-séquence, la sculpture et le mode miroir gardent leurs propres commandes.

### Origine de la bande sombre

Une seule tête est visible en mode peau. Le calcul du relief de la 5.15 continuait jusqu’à 23 mm sous l’axe de chaque œil alors que les données de la membrane s’arrêtent à 11 mm. Dans cette zone, le matériau mélangeait deux éclairages déjà calculés sur des surfaces différentes. Une teinte rouge supplémentaire était aussi appliquée aux deux joues.

En E et F, le support des paupières se termine au bord de la membrane. Le calcul utilise les normales du visage déformé et celles des plis avant de calculer les reflets. La transition latérale suit le coin externe de chaque œil et tient compte de la direction de la source. Les joues gardent leur pigmentation de peau. La projection des détails sur le pourtour des paupières reste une approximation, surtout de profil.

## Lumière et ombres

Dans le profil **Naturel**, sélectionner un bouton ou utiliser sa touche pour changer la lumière. Le choix reste actif sur la même tête, depuis le gros plan jusqu’au cou, pendant le plan-séquence et dans l’atelier. Le navigateur mémorise le dernier choix manuel entre E et F si le stockage local est disponible. Un lien avec le paramètre `peau` ouvre explicitement le réglage choisi et stabilise le regard.

* **E · Relief 5.15** est le réglage initial en 3D. Le grain et la réponse à la lumière s’étendent à tout le visage. La distance à la source, l’orientation de la surface et l’occlusion de l’arcade prolongent le modelé jusqu’à la tempe.
* **F · Spot 3D** éteint les sources du studio et place un spot à 1,80 m dans une scène noire. Il éclaire les deux yeux avec un seul faisceau. L’orientation de départ reprend celle de la 5.15, avec un azimut de −32° et une élévation de 26°. Le projecteur reste fixe quand la tête tourne. La caméra peut donc suivre un œil jusqu’à la sortie du faisceau.
* **Réglages spot** permet d’ouvrir les volets horizontaux et verticaux, d’adoucir les bords, de déplacer la visée sur les deux axes et de varier la puissance. Les dimensions sont celles du faisceau au plan de visée, en millimètres. **Réinitialiser le spot** efface uniquement ces six réglages. La sculpture, les expressions et l’optique restent intactes.

Le projecteur utilise une source Three.js SpotLight et une carte d’ombres VSM. Les globes occultent les rayons qui traverseraient la tête par les ouvertures des paupières. Les matériaux personnalisés calculent la transmission des volets et la décroissance en fonction de la distance à la source, en lumière linéaire avant la courbe de rendu. La diffusion dans la peau et les reflets de fenêtre restent des approximations de la 5.15.

### Comparer le grain

Le fichier de peau est identique. Dans l’étude précédente, le matériau hors paupière soustrayait 62 % des variations de couleur à grande échelle. Le mélange de trois projections sur une surface oblique réduisait aussi le contraste. La texture brute fournit désormais la couleur, le relief et la rugosité. Ses coordonnées prolongent celles de la paupière sur la face puis rejoignent celles du maillage sur les côtés. Les petites taches suivent la surface. Leur position à l’écran peut différer de la 5.15 avec la perspective ou la déformation de la peau.

Les liens d’étude affichent aussi les témoins A à D. **A** comprend la couche de pores V6, **B** la retire, **C** étend le grain 5.15 et **D** aligne la lumière de la peau et des paupières avant la correction des tempes.

Le bokeh reste désactivé sur le profil initial. Le lien d’essai ajoute à la vue Naturel le bokeh V6 à 0,6 et ƒ/5,6 avec mise au point sur l’œil droit, décalage de 0,25 mm, zone nette de 4,8 mm et flou maximal de 6 pixels. Pour l’ajuster, ouvrir l’atelier, puis **Optique** et **Profondeur de champ**.

## Ce que mesure le comparateur

Le bouton **Scène sombre** compare la 5.15 avec son fondu historique à gauche et le spot 3D par défaut à droite. Désactiver ce bouton compare la 5.15 sans fondu au studio E. **Ouvrir en 3D** utilise les réglages du navigateur. Pour retrouver les conditions de la comparaison en F, choisir **Réinitialiser le spot**. Les deux moteurs reçoivent les mêmes commandes de regard, de pupille et de paupières dans trois poses à 1152 × 720, sans bokeh. La 3D conserve la nouvelle arcade du profil Naturel dans les trois poses. Les images du comparateur ne participent jamais au rendu 3D.

Les rapports [fondu et spot](comparaison/mesures-fondu.json) et [sans fondu](comparaison/mesures.json) donnent les écarts par région, sans recalage. Sur l’arcade, le haut externe, la tempe et le coin externe, le test impose un écart de luminance moyenne inférieur à 5 sur 255. Le test suit aussi le contraste entre lignes de pixels voisines sur quatre zones de peau et sur les cils. Il mesure la luminosité du blanc de l’œil à 0,75 mm sous la paupière supérieure, côté tempe. Ces moyennes peuvent masquer un décalage local des formes ou des taches. Un autre test mesure l’ouverture du coin externe sur 41 coupes par œil et par pose, en confrontant la peau subdivisée au globe et au contour de la 5.15.

## Relancer et vérifier

Après compilation, ouvrir `EyeSeeYou.html` dans Chrome pour voir le personnage hors ligne. Pour accéder aussi au comparateur, lancer le serveur depuis ce dossier.

```sh
npm start
```

Le serveur écoute uniquement sur 127.0.0.1. En cas de réinstallation, utiliser Node.js, npm ci et npm run build. Les contrôles graphiques demandent Google Chrome.

```sh
npm run verify
# Comparaison facultative avec les sources V6.22 installées séparément
npm run test:face
```

La première commande lance les tests unitaires, recompile et contrôle les fichiers de référence, les trois poses, le plan-séquence, la sculpture, la réinitialisation et la persistance de la lumière avec le bokeh et le retour A → F → A. Elle vérifie aussi la rotation dans les cinq plans, le retour de face et les transitions sur les deux tempes et les joues sous deux directions de lumière au repos, en fermeture et au sourire. La seconde compare les poses de l’ancien profil avec le projet voisin EyeSeeYou-V6. La variable V6 permet d’indiquer un autre dossier de référence déjà compilé. Les deux archives du cyclope, sèche et humide, sont comparées avec leur option correspondante.

Les références sont documentées dans [reference/README.md](reference/README.md). Après validation visuelle des trois poses, les commandes suivantes actualisent les paires et leurs mesures. La première recalcule la référence sans fondu en mémoire. Les trois laissent les originaux de la 5.15 intacts.

```sh
node reference/capture.mjs --sans-fondu
node scripts/check-zoom.mjs --update
node scripts/check-zoom.mjs --fondu --update
```
