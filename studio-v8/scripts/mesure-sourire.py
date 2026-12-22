"""Sample bilateral and asymmetric smile cycles using the live pose curve and the exported anatomical meshes.

Run from the V6 project root. With --peaks, only write the peak diagnostics
under dist/mesures-09b. The full run records all sampled phases in docs.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent / 'atlas'))
from check_final import collision_pairs


OUT = Path('dist/mesures-09b')
PHASES = [0, .12, .23, .33, .45, .6, .69, .8, 1]


def cycles(phases):
    js = """
        import {profiles} from './src/panel.js'
        import {sampleSmile, frankSmile, broadSmile} from './src/smile-cycle.js'
        const phases = JSON.parse(process.argv[1])
        import {muscleLooks} from './src/smile-muscles.js'
        const poses = {micro: {smile:.18,cheek:.02,...muscleLooks.subtle}, franc: frankSmile, large: broadSmile,
           subtil: {...frankSmile,...muscleLooks.subtle},coin: {...frankSmile,...muscleLooks.crooked},
           gauche: {smile:1,smileLeft:1.4,smileRight:0}}
        const results = []
        for (const profile of ['Nova','Eliott']) {
            for (const [name, pose] of Object.entries(poses)) {
                const target = {...profiles[profile], ...pose, jawOpen:0, jawFollow:1}
                const samples = phases.map(phase => ({...target, ...sampleSmile(target, phase)}))
                results.push({profile, name, pose, samples})
            }
        }
        console.log(JSON.stringify(results))
    """
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', js, json.dumps(phases)]))


def export(config, folder):
    subprocess.run(['node', 'scripts/export-mesh.mjs', folder, json.dumps(config)], check=True)
    parts = json.loads((folder / 'pieces.json').read_text())
    with (folder / 'pieces.bin').open('rb') as f:
        for name, nv, nf in parts:
            vertices = np.fromfile(f, '<f4', 3*nv).reshape(nv, 3)
            faces = np.fromfile(f, '<u4', 3*nf).reshape(nf, 3)
            if not np.isfinite(vertices).all():
                raise ValueError(f'Non-finite vertices in {name}')
            yield name, vertices[faces].astype(float)


def crossings(meshes):
    skin = meshes.pop('skin')
    names = list(meshes)
    starts = np.cumsum([len(meshes[k]) for k in names])
    pairs = collision_pairs(skin, np.concatenate(list(meshes.values())))
    result = {'skinPairs': len(pairs)}
    if len(pairs):
        hits = {}
        groups = np.searchsorted(starts, pairs[:, 1], side='right')
        for i in np.unique(groups):
            ids = pairs[groups == i, 0]
            centers = skin[np.unique(ids)].mean(axis=1)
            hits[names[i]] = {
                'pairs': len(ids), 'skinFaces': len(centers),
                'centroidMin': centers.min(axis=0).round(2).tolist(),
                'centroidMax': centers.max(axis=0).round(2).tolist(),
            }
        result['structures'] = hits
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--peaks', action='store_true', help='Inspect only each gesture at phase 0.45')
    peaks = parser.parse_args().peaks
    phases = [.45] if peaks else PHASES
    report = {
        'study': '09b', 'script': 'scripts/mesure-sourire.py',
        'scope': 'Peau contre atlas aux phases indiquées. Les auto-intersections et les intervalles entre deux échantillons ne sont pas contrôlés. La langue et les gencives de l’étude 05 sont extérieures à ces 145 structures.',
        'jawOpen': 0, 'jawFollow': 1, 'cycles': [],
    }
    count = total = 0
    for cycle in cycles(phases):
        configs = cycle.pop('samples')
        cycle['samples'] = []
        for phase, config in zip(phases, configs, strict=True):
            meshes = dict(export(config, OUT / 'mesh'))
            if not count:
                report['atlasParts'] = len(meshes) - 1
            if len(meshes) != report['atlasParts'] + 1 or len(meshes) < 2:
                raise ValueError('Inconsistent atlas')
            sample = {'phase': phase, **crossings(meshes)}
            cycle['samples'].append(sample)
            count += 1
            total += sample['skinPairs']
            print(cycle['profile'], cycle['name'], sample, flush=True)
        report['cycles'].append(cycle)
    report.update(sampleCount=count, skinPairs=total)
    path = OUT / 'peaks.json' if peaks else Path('docs/intersections-09b.json')
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    if total:
        raise SystemExit(f'{total} crossing triangle pairs across {count} samples')


if __name__ == '__main__':
    main()
