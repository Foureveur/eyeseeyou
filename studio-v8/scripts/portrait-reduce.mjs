// After portrait-calibration.mjs. Only the response coefficients of the
// synthetic models are included in the application.
import {measurePortrait} from '../src/portrait-measures.js'
import {readFile,writeFile} from 'node:fs/promises'
const {knobs,bases}=JSON.parse(await readFile('dist/etude18/calibration.json'))
const stats=frame=>measurePortrait(frame).stats
const table=bases.map(({neutral,samples,origin})=>{
  const model={}
  for(const [key,step] of Object.entries(knobs)){
    const [low,high]=samples[key],a=stats(low),b=stats(high)
    const col=b.map((v,i)=>step*(v-a[i])/(high.value-low.value))
    model[key]=[origin[key],step,col]
    console.log(key,col.map(x=>Math.abs(x)<.16?'·':x.toFixed(2)).join(' '))
  }
  return {rest:stats(neutral),model}
})
const json=table.map(t=>JSON.stringify(t,(_,v)=>typeof v==='number'?+v.toFixed(5):v)).join(',\n')
await writeFile('src/portrait-basis.js','// Synthetic calibration. Rebuild with scripts/portrait-reduce.mjs.\nexport const portraitBasis=[\n'+json+'\n]\n')
