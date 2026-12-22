// npm run build && node scripts/check-relief18.mjs [dist/etude18/base.html] [group]
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {broadSmile} from '../src/smile-cycle.js'
import {studies} from '../src/mirror-studies.js'
import {lipDefaults} from '../src/lip-pose.js'
import {neutral} from '../src/rig.js'
const dir='dist/etude18',old=process.argv[2],focus=process.argv[3]
await mkdir(dir,{recursive:true})
const current=new URL('../EyeSeeYou.html',import.meta.url)
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function open(url){
  const page=await browser.newPage({offline:true,viewport:{width:1440,height:900}})
  page.on('pageerror',err=>errors.push(String(err)))
  await page.goto(url.href+'?profile=Nova&lab=relief&zone=arcades&material=clay')
  await page.waitForFunction(()=>window.lab)
  return page
}
async function capture(page,[label,angle,target,r,values={}],w,h){
  const snap=await page.evaluate(({angle,target,r,pose})=>{
    const {controls,canvas}=lab
    if(!lab.handles.active&&Object.keys(pose).some(k=>k.startsWith('lip')&&k!=='lipSeal'&&pose[k]))lab.handles.enable()
    if(lab.handles.active)lab.handles.setPose(pose)
    lab.refresh(pose)
    const a=angle*Math.PI/180
    controls.target.fromArray(target)
    controls.object.position.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(r).add(controls.target)
    controls.update()
    lab.draw()
    return canvas.toDataURL('image/png').split(',')[1]
  },{angle,target,r,pose:{mode:'clay',motion:false,...neutral,...lipDefaults,mouthOpen:0,...values}})
  return sharp(Buffer.from(snap,'base64')).resize(w,h,{fit:'cover'}).flatten({background:'#303238'}).png().toBuffer()
}
async function board(name,title,pairs,w=492,h=330){
  if(focus&&name!==focus)return
  const gap=8,top=76,W=w*2+gap*3,H=top+(h+gap)*pairs.length,layers=[],labels=[]
  const text=(x,y,s,size=17,fill='#eee')=>labels.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'">'+s+'</text>')
  text(18,30,title,21,'#ffd3aa')
  text(18,58,name==='Presence'?'Face':name==='Cou'?'Base mobile':name==='Morsure'?'Face':name==='Joues'?'Nova   /   Pressions manuelles':old?'Étude 17    /    Avant':'Étude 18    /    Face')
  text(w+24,58,name==='Presence'?'Trois quarts':name==='Cou'?'Base fixe':name==='Morsure'?'Trois quarts':name==='Joues'?'Côtés de l’écran':old?'Étude 18    /    Après':'Étude 18    /    Autre angle')
  for(const [row,pair] of pairs.entries()){
    for(const [col,options] of pair.entries()){
      const page=['Morsure','Cou','Joues'].includes(name)||col?now:before
      const input=await capture(page,options,w,h)
      const left=gap+col*(w+gap),y=top+(h+gap)*row
      if(!col||name==='Joues'){
        const s=options[0]
        labels.push('<rect x="'+(left+10)+'" y="'+(y+h-37)+'" width="'+(s.length*8.6+28)+'" height="27" rx="5" fill="#141619" opacity=".8"/>')
        text(left+20,y+h-18,s,15)
      }
      layers.push({input,top:y,left})
    }
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><g font-family="Helvetica, sans-serif">'+labels.join('')+'</g></svg>'
  await sharp({create:{width:W,height:H,channels:3,background:'#191a1d'}})
    .composite([...layers,{input:Buffer.from(svg),top:0,left:0}]).png().toFile(dir+'/'+name+'-18.png')
  console.log(name)
}
const comparison=rows=>rows.map(opts=>[old?opts:[opts[0],0,...opts.slice(2)],opts])
let now,before
try{
  now=await open(current)
  before=old?await open(pathToFileURL(old)):now
  await now.screenshot({path:dir+'/Arcades-UI.png'})
  await board('Profil','Arcades   /   De la ligne du front à la racine du nez',comparison([
    ['Profil',-90,[0,11,6],238],
    ['Oblique',-58,[-9,9,10],228],
    ['Face',0,[0,9,9],259]
  ]))
  await board('Tempes','Pommette et tempe   /   Même angle, même lumière',comparison([
    ['Repos',46,[37,-6,-3],215],
    ['Mi-sourire',46,[37,-6,-3],215,{smile:.5,cheek:.09,part:.1}],
    ['Sourire franc',46,[37,-6,-3],215,broadSmile]
  ]))
  const lip=(label,pose,view=-28)=>[label,view,[0,-57,24],156,pose]
  await board('Levres','Lèvres   /   Implantation et mobilité',comparison([
    lip('Repos',{}),lip('Pression',{lipSeal:1},-48),lip('Avancée',studies.avance[1],-68),
    lip('Lèvre supérieure',studies.haut[1],-22),lip('Sourire',broadSmile,0),lip('Menton relevé',{chinLift:1},-47)
  ]),494,263)
  const cheek=(label,puffL,puffR,angle=0)=>[label,angle,[0,-38,-4],352,{puffL,puffR}]
  await board('Morsure','Lèvre inférieure   /   Passage sous les incisives',
    [0,.5,1].map(amount=>[0,-54].map(a=>lip(Math.round(amount*100)+' %',{lipBite:amount},a))),490,298)
  await board('Cou','Tête et cou   /   Base mobile à gauche, fixe à droite',
    [[28,0],[0,13],[-24,-8]].map(([headYaw,headRoll])=>['rigid','fixed'].map(neckMode=>
      ['Rotation '+headYaw+'°   ·   Inclinaison '+headRoll+'°',0,[0,-53,-47],470,{headYaw,headRoll,neckMode}])) ,486,406)
  await board('Joues','Joues   /   Volume indépendant à gauche et à droite',[
    [cheek('Repos',0,0),cheek('Deux joues',1,1)],
    [cheek('Gauche',1,0),cheek('Droite',0,1)],
    [cheek('Repos',0,0,38),cheek('Droite',0,1,38)]
  ],490,380)
  const skin={mode:'skin',neckMode:'fixed'}
  const poses=[
    ['Repos',[0,-16,-36],615,skin],
    ['Regard',[0,0,9],289,skin],
    ['Sourire',[0,-19,-36],615,{...skin,...broadSmile}]
  ]
  await board('Presence','Nova   /   Épreuve du cadrage',poses.map(([name,target,r,values])=>
    [0,32].map(a=>[name,a,target,r,values])),560,515)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
