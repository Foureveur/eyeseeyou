"""Run in the project root after npm ci. Compare dynamic meshes to skin."""
import argparse,json,sys,subprocess
from pathlib import Path
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--atelier',action='store_true',help='Check the study 03 profiles at rest and in the broad smile pose')
atelier=parser.parse_args().atelier
out=Path('dist/mesures-03' if atelier else 'dist/checks').resolve()
result=Path('docs/intersections-03.json' if atelier else 'docs/intersections.json')
summary={}
cases={'Nova':'Nova','Nacre':'Nacre','Silex':'Silex','fermeture':'{"blink":1}','sourire':'{"smile":0.72,"cheek":0.16,"part":0.13}','soucieux':'{"frown":0.8,"part":0.08}'}
if atelier:
    profiles,frank_smile=json.loads(subprocess.check_output(['node','--input-type=module','-e',
        'import {profiles,frankSmile} from "./src/panel.js"; console.log(JSON.stringify([profiles,frankSmile]))']))
    poses={'repos':{},'franc':frank_smile}
    cases={f'{name}-{pose}':json.dumps({**profiles[name],**values})
           for name in ('Eliott','Nova') for pose,values in poses.items()}
for case,params in cases.items():
    folder=out/case
    subprocess.run(['node','scripts/export-mesh.mjs',folder,params],check=True)
    def run(script,*args,strict=True):
        return subprocess.run([sys.executable,Path('scripts/atlas',script+'.py').resolve(),*args],check=strict,cwd=folder,stdout=subprocess.PIPE,text=True)
    run('convert')
    report=run('check_final','final.npz')
    fat=run('verify_fat','final.npz',strict=False)
    (folder/'log.txt').write_text(report.stdout+fat.stdout)
    rows=json.loads((folder/'final-check.json').read_text())
    hits={k:v['crossings'] for k,v in rows.items() if v['crossings']}
    summary[case]={'skinPairs':sum(hits.values()),'structures':hits,'fatClear':fat.returncode==0}
    print(case,summary[case],flush=True)
result.write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
assert all(v['skinPairs']==0 and v['fatClear'] for v in summary.values())
