#!/usr/bin/env bash
# Pose v9/ sur eyes.partiqle.studio/v9/, depuis une machine qui a l'accès SSH au serveur.
# Seul le dossier v9/ du site est écrit ; la version précédente reste dans v9.avant/.
# Usage : v9/tools/deploy.sh [hôte ssh] [révision git]
set -euo pipefail
host=${1:-vps-lab}; rev=${2:-HEAD}
cd "$(git rev-parse --show-toplevel)"
rev=$(git rev-parse --short "$rev")
site=$(ssh "$host" 'for d in /root/lab-edge/sites/*/; do if [ -f "$d/src/presence/index.js" ] && [ -d "$d/assets/fonts" ]; then echo "$d"; fi; done')
[ "$(printf '%s\n' "$site" | grep -c .)" = 1 ] || { echo "Dossier du site introuvable ou ambigu : ${site:-aucun}" >&2; exit 1; }
echo "Site : $host:$site"
git archive "$rev" v9 ':(exclude)v9/tools' | ssh "$host" "set -e; cd '$site'; rm -rf v9.neuf; mkdir v9.neuf; tar -x --strip-components=1 -C v9.neuf; test -s v9.neuf/index.html; mv v9.neuf/src v9.neuf/src-$rev; sed -i 's#\"src/#\"src-$rev/#g' v9.neuf/index.html; grep -q src-$rev/main.js v9.neuf/index.html; if [ -d v9 ]; then rm -rf v9.avant; mv v9 v9.avant; fi; mv v9.neuf v9"
curl -fsS -o /dev/null -w 'https://eyes.partiqle.studio/v9/ → %{http_code}\n' https://eyes.partiqle.studio/v9/
