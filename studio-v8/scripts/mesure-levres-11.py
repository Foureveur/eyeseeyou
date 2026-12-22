"""Détail des lèvres sur les maillages animés de l'étude 11.

python3 scripts/mesure-levres-11.py           # Nova, un geste par commande
python3 scripts/mesure-levres-11.py --full    # quatre visages, deux sens et combinaisons
Ajouter --json pour un rapport exploitable sans les messages de progression.
"""
import argparse
import json
from pathlib import Path
import runpy
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
bench = runpy.run_path(str(ROOT / 'scripts/mesure-poignees.py'))

# Offsets on the oriented HM08 oral boundary, not vertex IDs. Test motion
# near the handle even when the centre of rotation itself stays fixed.
PEAKS = {
    'lipUpperY': (4, 0), 'lipLowerY': (-5, 84),
    'lipUpperX': (-2, 0), 'lipLowerX': (2, 84),
    'lipAdvance': (5, 0), 'lipUpperZ': (3, 0), 'lipLowerZ': (3, 84),
    'lipUpperL': (2.5, 150), 'lipUpperR': (2.5, 18),
    'lipLowerL': (-3, 92), 'lipLowerR': (-3, 76),
    'cornerLTilt': (32, 116), 'cornerRTilt': (-25, 52),
}
REVERSE = dict(lipUpperY=-2, lipLowerY=2, lipUpperX=2, lipLowerX=-2,
               cornerLTilt=-25, cornerRTilt=32)


def poses(full):
    js = "import {frankSmile} from './src/smile-cycle.js';console.log(JSON.stringify(frankSmile))"
    frank = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=ROOT))
    cases = {'repos': {}}
    cases.update({k: {k: v} for k, (v, _) in PEAKS.items()})
    cases['ouverture'] = dict(lipUpperY=4, lipLowerY=-5)
    cases['franc'] = dict(frank, lipUpperL=2.5, lipLowerR=-3, cornerLTilt=32)
    if full:
        cases.update({k+'Inverse': {k: v} for k, v in REVERSE.items()})
        cases.update(
            pression=dict(lipUpperY=-2, lipLowerY=2),
            cisaillement=dict(lipUpperX=2, lipLowerX=-2, lipUpperY=1, lipLowerY=-1),
            projection=dict(lipAdvance=5, lipUpperZ=3, lipLowerZ=3),
            tiers=dict(lipUpperL=2.5, lipUpperR=2.5, lipLowerL=-3, lipLowerR=-3),
            torsion=dict(cornerLTilt=-25, cornerRTilt=32, cornerLX=-3, cornerRY=4),
            francInverse=dict(frank, lipUpperR=2.5, lipLowerL=-3, cornerRTilt=32),
        )
    return cases


class OralStream:
    """Keep only the oral rim while the handle bench consumes the same poses."""
    def __init__(self, stream):
        self.stream = stream
        self.rims = []
        self.index = 0

    def readline(self):
        line = self.stream.readline()
        meta = json.loads(line)
        self.edge = np.asarray(meta['edge'])
        self.count = len(meta['parts'])
        self.skin_bytes = 12 * meta['parts'][0][1]
        return line

    def read(self, n):
        raw = self.stream.read(n)
        # One topology block per part first, then skin, wall and atlas
        # positions in that same order for each successive pose.
        if self.index >= self.count and self.index % self.count == 0 and n != 1:
            if len(raw) != self.skin_bytes or len(self.edge) != 168:
                raise ValueError('Flux de peau ou contour HM08 incompatible')
            self.rims.append(np.frombuffer(raw, '<f4').reshape(-1, 3)[self.edge].astype(float))
        self.index += 1
        return raw


def measure(names, cases, full, quiet):
    config = dict(names=names, cases=list(cases.values()))
    cmd = ['node', '--input-type=module', '-e', bench['JS'], json.dumps(config)]
    # Keep the existing collision, area and seam tests. Only check targets
    # for the four corner translations when those channels are requested.
    corners = {k: [pose.get(h, 0) for h in bench['HANDLES']] for k, pose in cases.items()}
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE) as node:
        stream = OralStream(node.stdout)
        report = bench['inspect'](stream, names, corners, full, quiet)
    if node.returncode:
        raise SystemExit(node.returncode)
    report.update(cases=cases, handles=list(PEAKS) + bench['HANDLES'],
                  notes=report['notes'] + ' Inclinaisons en degrés. delta désigne les commissures, '
                        'lipDelta les centres supérieur puis inférieur, en mm. Une commande isolée '
                        'doit déplacer son voisinage labial d’au moins 0,02 mm.')
    for row, rim in zip(report['samples'], stream.rims, strict=True):
        label = row['pose']
        if label == 'repos':
            base = rim
        delta = rim - base
        row['lipDelta'] = delta[[0, 84]].round(3).tolist()
        settings = cases[label]
        if len(settings) != 1:
            continue
        key = next(iter(settings))
        _, index = PEAKS[key]
        ids = (index + np.arange(-6, 7)) % len(rim)
        movement = float(np.linalg.norm(delta[ids], axis=1).max())
        row['localMotion'] = round(movement, 4)
        if movement < .02:
            row['missingMotion'] += 1
            report['missingMotion'] += 1
            if not quiet:
                print(row['profile'], label, 'mouvement local insuffisant', row['localMotion'], 'mm')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    names = ['Nova', 'Eliott', 'Nacre', 'Silex'] if args.full else ['Nova']
    report = measure(names, poses(args.full), args.full, args.json)
    totals = {k: v for k, v in report.items() if isinstance(v, int)}
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False))
    else:
        print(totals)
    if any(v for k, v in totals.items() if k not in ('sampleCount', 'atlasParts')):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
