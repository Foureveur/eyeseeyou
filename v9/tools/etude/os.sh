#!/usr/bin/env bash
# Étude des os : récupère le crâne, les muscles et la peau réels, les recale dans la tête de V9, puis compare les reliefs.
# Python 3 avec numpy, scipy et pillow ; Node 20 ou plus. Tout s'écrit dans travail/, hors de git.
set -euo pipefail
ici=$(cd "$(dirname "$0")" && pwd); mkdir -p "$ici/travail/os"; cd "$ici/travail"
[ -d bp3d ] || git clone -q --filter=blob:none --no-checkout https://github.com/Kevin-Mattheus-Moerman/BodyParts3D bp3d
for f in 52735 52788 52789 52734 52736 52738 52739 53647 53648 53649 53650 52892 52893 52748 49001 49002 49004 49005 49007 49008 13408 13409 7163; do
  [ -s "os/FMA$f.stl" ] || git -C bp3d show "HEAD:assets/BodyParts3D_data/stl/FMA$f.stl" > "os/FMA$f.stl"
done
[ -s os/peau_tete.npy ] || python3 -c "
import sys;sys.path.insert(0,'$ici')
from osl import *
s=stl('FMA7163');lo=grp('crane').reshape(-1,3)[:,1].min()-120;np.save('os/peau_tete.npy',s[s[:,:,1].min(1)>lo])"
node "$ici/exp.mjs"
[ -s os/recal_moy.npz ] || python3 "$ici/rec2.py" moy
[ -s os/cale.npz ] || python3 "$ici/lig.py"
python3 "$ici/lig2.py"      # lignes de l'os, en mm dans le repère de V9
python3 "$ici/relief.py"    # sheet.png : homme réel, V9 sans charpente, V9
