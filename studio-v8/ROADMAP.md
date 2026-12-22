# EyeSeeYou V6 · Pistes à explorer

Mise à jour du 16 décembre 2026 pour les prochaines études. Les travaux sur la [géométrie du visage](docs/ETUDE.md#suite) se poursuivent en parallèle.

## Compression de la joue

L’[étude 09](docs/ETUDE-09.md) introduit un mouvement tangentiel visqueux sous la peau. Comparer la remontée des compartiments et la courbure du sillon à des captures autorisées. Tester l’influence de cloisons orientées, le contact avec les muscles et un couplage réciproque avec les pressions cutanées. Pour le miroir, évaluer la même dynamique à partir de trames irrégulières et de gestes interrompus.

## Nez et appuis

L’[étude 07](docs/ETUDE-07.md) fournit six formes et deux vestibules déformables. Affiner le bord de l’aile sous plusieurs éclairages, puis mesurer sa mobilité pendant la respiration et le sourire. Tester l’asymétrie des ouvertures et les contacts entre cartilage, cloison et revêtement sur la durée du geste.

## Expressions et mouvement

Après la [mâchoire articulée](docs/SOURIRE.md), l’[étude 05](docs/BOUCHE.md) traite le contact des lèvres, les gencives et la langue. Prochaine priorité, comparer les trajectoires des commissures, du centre des lèvres et des joues avec une captation autorisée de face et de trois quarts. Mesurer séparément la montée et le relâchement du sourire. Confronter les décalages de l’étude 06 et les temps de réponse de l’étude 07 à ces mesures. Traiter le glissement de la muqueuse sur les incisives.

À grande ouverture, prolonger la langue dans le plancher de la bouche et améliorer les ombres entre la lèvre, les collets et la joue. Tester les contacts entre poses et les combinaisons extrêmes des commandes. Étudier ensuite la réponse du sourire à la présence.

## Noma et EyeMech

Le [banc logiciel](docs/MECANISME.md) enregistre désormais les six axes. Étape suivante, rejouer une même séquence sur le personnage et dans un simulateur de servos, quantifier le retard et la perte d’amplitude, puis vérifier sur l’exemplaire réel la révision, le sens et les limites de chaque course avant tout essai. Conserver un moteur de comportement commun.

## Digital Twin · Le personnage comme miroir

L’[étude 13.3](docs/ETUDE-13.md) étend le miroir à la tête, au regard, aux paupières, aux sourcils et aux tissus du visage. Priorité au test en direct sur plusieurs personnes. Distinguer une avancée isolée de la lèvre haute d’un bisou, puis évaluer la durée de maintien des joues, la tristesse et les faux positifs de la langue. Comparer les volumes temporaux de profil en variant la focale et la hauteur d’implantation de l’oreille.

Pour évaluer l’effet miroir, lever un seul sourcil, fermer un œil puis incliner la tête. Vérifier le côté reproduit, le délai perçu et la continuité du mouvement. En cas de perte du visage, essayer un retour progressif au regard autonome.

Une variante artistique à tester ensuite serait de laisser le personnage reprendre peu à peu son autonomie. À quel moment le spectateur remarque-t-il que son reflet a pris une initiative ?

## Sorties vidéo

La [fenêtre de sortie](docs/SORTIE-09.md) reprend le rendu actif sans les commandes du laboratoire. Tester sa capture par OBS et la réception du signal dans une seconde application sur Mac. Pour les deux voies suivantes, garder le rendu indépendant du mode miroir et ne jamais transmettre d’image brute de la webcam.

- **Syphon** pour envoyer le rendu en direct à une autre application sur le Mac.
- **Caméra virtuelle** pour sélectionner EyeSeeYou comme source vidéo dans une application de capture ou de visioconférence.
