"""Measure intersections of the tongue against other oral surfaces.

Run from the root with python3 scripts/mesure-langue.py. The optional
--defaults (quick) and --gums (extended) checks leave the report intact.
"""
import argparse
from itertools import product
import json
from pathlib import Path
import subprocess
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent / 'atlas'))
from check_final import collision_pairs


def read(stream, n, dtype):
    size = int(n) * 4
    raw = stream.read(size)
    if len(raw) != size:
        raise EOFError('Truncated oral mesh stream')
    return np.frombuffer(raw, dtype=dtype)


def triangles(stream, count, indices):
    verts = read(stream, 3 * int(count), '<f4').reshape(-1, 3)
    if not len(indices) or not np.isfinite(verts).all():
        raise ValueError('Invalid oral mesh')
    return verts[indices].astype(float)


def read_surfaces(stream, topology):
    counts = read(stream, len(topology), '<u4')
    faces = [triangles(stream, n, idx) for idx, n in zip(topology.values(), counts, strict=True)]
    stop = np.cumsum([len(f) for f in faces])
    combined = np.concatenate(faces)
    return combined, combined.min(1), combined.max(1), stop


def contacts(tongue, surfaces, names):
    # The same skin, atlas, and gum bounds can be reused for all tongue controls.
    combined, lo, hi, stop = surfaces
    box_min, box_max = tongue.min((0, 1)), tongue.max((0, 1))
    candidates = np.flatnonzero(((lo <= box_max) & (hi >= box_min)).all(axis=1))
    if not len(candidates):
        return {}
    pairs = collision_pairs(tongue, combined[candidates])
    groups = np.searchsorted(stop, candidates[pairs[:, 1]], side='right')
    details = {}
    for group in np.unique(groups):
        ids = pairs[groups == group, 0]
        centers = tongue[np.unique(ids)].mean(axis=1)
        details[names[group]] = {
            'pairs': len(ids), 'tongueFaces': len(centers),
            'centroidMin': centers.min(axis=0).round(2).tolist(),
            'centroidMax': centers.max(axis=0).round(2).tolist(),
        }
    return details


def measure(stream):
    spec = json.loads(stream.readline())
    topology = {name: read(stream, count * 3, '<u4').reshape(-1, 3)
                for name, count in spec.pop('topology')}
    tongue_idx = topology.pop('tongue')
    names = list(topology)
    if len(names) != 36 or not {'skin', 'Mandible', 'Maxilla.l', 'Maxilla.r',
                                'Palatine bone.l', 'Palatine bone.r'}.issubset(names):
        raise ValueError('Unexpected oral atlas')
    issues = []
    per_surface = dict.fromkeys(names, 0)
    count = 0
    for profile, pose, gum in product(spec['profiles'], spec['poses'], spec['gums']):
        other = read_surfaces(stream, topology)
        for setting in spec['settings']:
            tongue = triangles(stream, read(stream, 1, '<u4')[0], tongue_idx)
            collisions = contacts(tongue, other, names)
            count += 1
            if collisions:
                issues.append(dict(profile=profile, pose=pose, **gum, **setting, contacts=collisions))
                hits = {name: info['pairs'] for name, info in collisions.items()}
                for name, n in hits.items():
                    per_surface[name] += n
                print(profile, pose, gum, setting, hits, flush=True)
    if stream.read(1):
        raise ValueError('Unexpected trailing mesh data')
    return {
        'scope': 'Langue contre peau, gencives, 28 dents, maxillaires, os palatins et mandibule. '
                 'Le test inclut les contacts tangents. Il exclut les auto-intersections, '
                 'les autres tissus et les trajectoires entre poses.',
        **spec, 'sampleCount': count, 'trianglePairs': sum(per_surface.values()),
        'perSurface': per_surface, 'failures': issues,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--defaults', action='store_true', help='Test neutral tongue controls only')
    parser.add_argument('--gums', action='store_true', help='Include all gum slider extremes')
    args = parser.parse_args()
    command = ['node', 'scripts/check-oral.mjs', '--stream']
    if args.defaults:
        command.append('--defaults')
    if args.gums:
        command.append('--gums')
    with subprocess.Popen(command, stdout=subprocess.PIPE) as node:
        result = measure(node.stdout)
    if node.returncode:
        raise SystemExit(node.returncode)
    if not (args.defaults or args.gums):
        Path('docs/langue-05.json').write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n')
    print(result['sampleCount'], 'cases,', len(result['failures']), 'failures,',
          result['trianglePairs'], 'triangle pairs')
    if result['failures']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
