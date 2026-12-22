"""Verify upper against lower teeth, then both arches against the posed skin.

Run python3 scripts/mesure-dents.py from the V6 project root. No browser
or intermediate mesh files are needed.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent / 'atlas'))
from check_final import collision_pairs


def array(stream, count, dtype):
    block = stream.read(int(count)*4)
    if len(block) != count*4:
        raise EOFError('Incomplete mesh stream')
    return np.frombuffer(block, dtype=dtype)


def sample(stream, indices):
    counts = array(stream, len(indices), '<u4')
    meshes = {}
    for (name, faces), count in zip(indices.items(), counts, strict=True):
        vertices = array(stream, 3*int(count), '<f4').reshape(-1, 3)
        if not np.isfinite(vertices).all():
            raise ValueError(f'Non-finite vertices in {name}')
        meshes[name] = vertices[faces].astype(float)
    skin = meshes.pop('skin')
    upper, lower = (np.concatenate([v for k, v in meshes.items() if k.startswith(prefix)])
                    for prefix in ('Upper ', 'Lower '))
    teeth = np.concatenate([upper, lower])
    # Reject skin triangles outside the combined dental bounding box.
    lo, hi = teeth.min((0, 1)), teeth.max((0, 1))
    nearby = ((skin.max(1) >= lo) & (skin.min(1) <= hi)).all(axis=1)
    return len(collision_pairs(upper, lower)), len(collision_pairs(skin[nearby], teeth))


def check(stream):
    spec = json.loads(stream.readline())
    indices = {k: array(stream, 3*n, '<u4').reshape(-1, 3)
               for k, n in spec.pop('topology')}
    if any(not k.startswith(('Upper ', 'Lower ')) for k in indices if k != 'skin'):
        raise ValueError('Unrecognized tooth name')
    errors = []
    count = arches = skin = 0
    for profile in spec['profiles']:
        for pose in spec['poses']:
            for setting in spec['settings']:
                between, surface = sample(stream, indices)
                count += 1
                arches += between
                skin += surface
                if between or surface:
                    case = dict(profile=profile, pose=pose, **setting,
                                betweenArches=between, againstSkin=surface)
                    print(case, flush=True)
                    errors.append(case)
    if stream.read(1):
        raise ValueError('Unexpected trailing mesh data')
    return {
        'study': '05', 'script': 'scripts/mesure-dents.py',
        'scope': 'Arcade dentaire supérieure contre inférieure et dents contre peau. Les contacts entre deux dents de la même arcade ne sont pas contrôlés.',
        **spec, 'toothCount': len(indices)-1, 'sampleCount': count,
        'betweenArches': arches, 'againstSkin': skin, 'failures': errors,
    }


if __name__ == '__main__':
    with subprocess.Popen(['node', 'scripts/check-dents.mjs', '--stream'], stdout=subprocess.PIPE) as node:
        result = check(node.stdout)
    if node.returncode:
        raise SystemExit(node.returncode)
    Path('docs/dents-05.json').write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n')
    print(result['sampleCount'], 'cases,', len(result['failures']), 'failures')
    if result['failures']:
        raise SystemExit(1)
