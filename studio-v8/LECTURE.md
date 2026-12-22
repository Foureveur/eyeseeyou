# Lire et reconstruire EyeSeeYou V8

Le code modifiable de la V8 se trouve dans [src/](src/). Commencer par [src/app.js](src/app.js), qui charge le maillage, initialise la scène Three.js et coordonne les poses, la lumière et le rendu. [src/rig.js](src/rig.js) définit les paramètres du personnage et les opérations sur le maillage. [src/panel.js](src/panel.js) expose les réglages de l’atelier.

À la racine du dépôt, [v8-ui/](../v8-ui/) contient la version statique de la V8 servie par [index.html](../index.html). Le dossier [src/ à la racine](../src/) appartient au [laboratoire V5.15](../v5.15/).

## Parcours de lecture

| Sujet | Fichiers à suivre |
| --- | --- |
| Accueil, génération et cadrages | [home.js](src/home.js), [random-human.js](src/random-human.js), [quick-views.js](src/quick-views.js), [eye-closeup.js](src/eye-closeup.js), [sequence.js](src/sequence.js) |
| Cornée, iris et coin interne | [optics/eye.js](src/optics/eye.js), [optics/cornea.js](src/optics/cornea.js), [optics/conjunctiva.js](src/optics/conjunctiva.js), [medial-canthus.js](src/medial-canthus.js) |
| Paupières, cils et sourcils | [natural-lids.js](src/natural-lids.js), [natural-lashes.js](src/natural-lashes.js), [natural-brow.js](src/natural-brow.js) |
| Peau et lumière | [orbit-material.js](src/orbit-material.js), [orbit-shape.glsl](src/orbit-shape.glsl), [orbit-light.glsl](src/orbit-light.glsl), [materials.js](src/materials.js), [spotlight.js](src/spotlight.js) |
| Regard, Cyclope et profondeur de champ | [presence/](src/presence/), [cyclops.js](src/cyclops.js), [optics/dof.js](src/optics/dof.js) |
| Suivi caméra et miroir | [mirror.js](src/mirror.js), [mirror-worker.js](src/mirror-worker.js), [face-tracking.js](src/face-tracking.js), [mirror-motion.js](src/mirror-motion.js), [retarget.js](src/retarget.js) |
| Bouche et déformation des tissus | [mouth.js](src/mouth.js), [orbicularis.js](src/orbicularis.js), [smile-muscles.js](src/smile-muscles.js), [soft-tissue.js](src/soft-tissue.js), [oral.js](src/oral.js) |

Pour comparer les générations, suivre les imports de [orbit-material.js](src/orbit-material.js) vers [ref515/](src/ref515/). La V8 réutilise des calculs de la 5.15 dans le rendu du visage. Les [fichiers témoins](tests/fixtures/515/) servent à reconstruire les [images de référence](reference/README.md). Les mesures et leurs limites sont détaillées dans [V8.md](V8.md). La provenance des modèles est documentée dans [docs/SOURCES.md](docs/SOURCES.md).

## Lancer le projet

Utiliser une version récente de Node.js avec npm. Depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
cd studio-v8
npm ci
npm run build
npm start
```

Ouvrir [la V8 locale](http://127.0.0.1:5218/), [le Cyclope](http://127.0.0.1:5218/?lab=cyclops) ou [la comparaison du coin interne](http://127.0.0.1:5218/revue/coin/). La compilation génère `dist/app.js` et la page autonome `EyeSeeYou.html`. Relancer la compilation après avoir modifié les sources.

## Tester le code et comparer la publication

Lancer les commandes depuis `studio-v8/`. Les deux derniers contrôles nécessitent Google Chrome.

```sh
npm test
node reference/landmarks.mjs --verify
node publication/check.mjs
npm run test:home
node publication/check.mjs --visual
```

- Les [tests unitaires](tests/) couvrent notamment les déformations, les expressions, les commandes et les composants optiques. Le contrôle des repères vérifie les contours historiques des paupières.
- [check.mjs](publication/check.mjs) reconstruit l’accueil dans un répertoire temporaire sous `dist/`. Il compare les 17 fichiers de `v8-ui/` et le HTML de la racine, octet par octet. Il ne fait aucun déploiement. [prepare.mjs](publication/prepare.mjs) est le script de cette publication et vérifie l’empreinte du JavaScript validé. Une modification de ce JavaScript fait donc échouer le contrôle tant que la référence reste inchangée.
- [test:home](scripts/check-home.mjs) vérifie les commandes, les cadrages, le mobile, le Cyclope et les transitions caméra avec un flux simulé.
- L’option `--visual` utilise les [captures de référence](publication/) et rejoue les interactions sur la copie locale. La comparaison des PNG est stricte et peut varier selon le GPU et la version de Chrome.

Le test facultatif [test:face](scripts/check-character.mjs) compare deux générations. Pour le lancer, définir `V6` avec le chemin du projet de développement V6.22. Les anciennes notes de la V6 renvoient aussi à des annexes de cette version. Ces fichiers externes ne sont nécessaires ni à la compilation de la V8 ni aux contrôles ci-dessus.
