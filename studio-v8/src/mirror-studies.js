import {createMirrorMotion} from './mirror-motion.js'

// Static references for the sculptor. No camera, no mutation of the model
// or calibration. They use the same expression mix and jaw as live input.
export const studies={
  joueG:['Joue G',{},{puffL:.68,puffR:0,puff:.68}],
  joues:['Deux joues',{},{puffL:.68,puffR:.68,puff:.68}],
  joueD:['Joue D',{},{puffL:0,puffR:.68,puff:.68}],
  triste:['Tristesse',{dropL:.70,dropR:.64,cornerLY:-2.70,cornerRY:-2.46,cornerLTilt:-12.6,cornerRTilt:-11.5,
    lipLowerY:.9,chinLift:.72,lipLowerZ:1.55,lipUpperY:.47,lipSeal:.32},
    {browInnerL:.83,browInnerR:.77,browDownL:.16,browDownR:.15}],
  haut:['Lèvre ↑',{lipUpperY:3.3,lipUpperL:.6,lipUpperR:.6}],
  morsure:['Mordiller',{lipBite:1}],
  avance:['Avancée',{lipUpperZ:2.2,lipLowerZ:.45,lipAdvance:3.1}],
  menton:['Menton ↑',{chinLift:1}],
  bas:['Menton ↓',{chinLift:-1}],
  nez:['Nez ↑',{},{noseLift:1,sneerL:.91,sneerR:.86}],
  langue:['Langue',{},{},{out:1,side:.24,up:-.72}]
}
export function studyPose(name){
  const sample=createMirrorMotion().sample(null,0)
  const [,pose,head,tongue]=studies[name]
  Object.assign(sample.pose,pose)
  Object.assign(sample.head,head)
  return {...sample,tongue}
}
