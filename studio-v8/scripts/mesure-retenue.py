"""Contrôle du contact des lèvres en prise et pendant le sourire retenu.

python3 scripts/mesure-retenue.py           # Nova, région buccale
python3 scripts/mesure-retenue.py --full    # quatre sujets, atlas complet
Ajouter --json pour obtenir les détails par image.
"""
import argparse
import json
from pathlib import Path
import runpy
import subprocess

ROOT = Path(__file__).resolve().parents[1]
bench = runpy.run_path(str(ROOT / 'scripts/mesure-poignees.py'))

# The profile is merged separately by the bench for each subject. Only
# expression samples go into the patch so identity is never replaced.
GESTURE = """
import {defaults} from './src/rig.js'
import {heldSmile,sampleSmile} from './src/smile-cycle.js'
const target={...defaults,...heldSmile}
const phases=[.135,.19,.23,.27,.31,.34,.38,.41,.47,.54,.64,.78,.94,1]
const poses=phases.map(t=>['phase'+t,{...heldSmile,...sampleSmile(target,t)}])
console.log(JSON.stringify(Object.fromEntries(poses)))
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    names = ['Nova', 'Eliott', 'Nacre', 'Silex'] if args.full else ['Nova']
    cases = dict(
        repos={},
        haut=dict(rollUpper=1),
        bas=dict(rollLower=1),
        eversionHaut=dict(rollUpper=-1),
        eversionBas=dict(rollLower=-1),
        pression=dict(lipSeal=1),
        rentre=dict(rollUpper=1, rollLower=1),
        serre=dict(rollUpper=1, rollLower=1, lipSeal=1, lipTransfer=1),
        projette=dict(rollUpper=-1, rollLower=-1, lipSeal=1),
        opposeA=dict(rollUpper=1, rollLower=-1, lipSeal=1),
        opposeB=dict(rollUpper=-1, rollLower=1, lipSeal=1),
        ouvert=dict(rollUpper=.5, rollLower=.5, lipSeal=1, mouthOpen=.36, smile=.55),
        prise=dict(rollLower=.5, lipSeal=.6, cornerLX=-3, cornerLY=4, cornerLTilt=16),
        projection=dict(rollUpper=-.65, lipAdvance=4, lipUpperZ=1.5, lipLowerZ=1.5),
    )
    cases.update(json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', GESTURE], cwd=ROOT)))
    config = dict(names=names, cases=list(cases.values()))
    cmd = ['node', '--input-type=module', '-e', bench['JS'], json.dumps(config)]
    corners = {k: [pose.get(h, 0) for h in bench['HANDLES']] for k, pose in cases.items()}
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE) as node:
        report = bench['inspect'](node.stdout, names, corners, args.full, args.json)
    if node.returncode:
        raise SystemExit(node.returncode)
    report.update(cases=cases, notes=report['notes'] +
                  ' Les enroulements et la pression sont normalisés. Les phases vont de 0 à 1.')
    totals = {k: v for k, v in report.items() if isinstance(v, int)}
    print(json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) if args.json else totals)
    if any(v for k, v in totals.items() if k not in ('sampleCount', 'atlasParts')):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
