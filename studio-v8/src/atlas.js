import {muscleBands} from './orbicularis.js'
import {lidLift} from './optics/cornea.js'
import {createEnamelStudy} from './enamel.js'
import {medialLift,browLift,browDown,pressures,inflate,noseAction} from './mimic.js'
import {biteAmount} from './lip-bite.js'
import {chinDrive} from './chin-motion.js'
import {turnLips} from './lip-turn.js'
import {lipKeys,sculptLips} from './lip-pose.js'
import {recruitMouth} from './perioral.js'
import {pullCorners} from './traction.js'
import {placeMouth} from './mouth-position.js'
import {smileMuscles,rightWeight,blend} from './smile-muscles.js'
import {lowerLipForces,excursion} from './lower-lip.js'
import {upperEdge,lowerEdge} from './mouth.js'
import {jawPose,jawWeights,moveJaw} from './jaw.js'
// Deform the deep structures about their bony origins. The atlas supplies
// real geometry. The tissue motions here are an animation approximation.
const clamp=x=>Math.min(1,Math.max(0,x))
const ramp=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
const palette={bone:0xdbcab0,teeth:0xf5ecd1,cartilage:0x81b3b0,fascia:0xbda993,orbit:0xa35541,muscle:0xa04935,fat:0xe9b959}
function tint(name,layer){
  if(name.includes('Corrugator'))return 0xdf7153
  if(name.includes('Procerus'))return 0xad5869
  if(name.includes('orbicularis oculi'))return 0xbc7552
  if(name.includes('Zygomaticus'))return 0xe87d5c
  if(name.includes('Frontalis'))return 0xb85947
  return palette[layer]
}
// Inside the mouth a narrow aperture lights the dental arch. The large
// studio shadow map resolves it as a moving row of hard steps. Use a soft
// attenuation down the arch and a broad frontal lobe for this layer only.
function enamelMaterial(THREE){
  return new THREE.ShaderMaterial({
    uniforms:{opening:{value:0},lipEdges:{value:new THREE.Vector3(-58,-61,.74)},lightSide:{value:0}},
    vertexShader:`
      varying vec3 tooth,normalV;
      void main(){
        tooth=position;
        normalV=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 tooth,normalV;
      uniform float opening;
      uniform float lightSide;
      uniform vec3 lipEdges;
      void main(){
        vec3 n=normalize(normalV);
        float radial=abs(tooth.x+.055*tooth.y+3.);
        float arc=1.-smoothstep(3.,20.,radial);
        vec3 key=normalize(vec3(lightSide*.55,.39,1.));
        float lobe=.26+.74*max(0.,dot(n,key));
        float shade=(.12+.88*arc)*(.33+.67*smoothstep(12.,23.,tooth.z));
        float transmission=.22+.78*smoothstep(0.,.78,opening);
        // The soft shadow travels with the actual central lip vertices.
        float rise=.009*radial*radial;
        float edge=lipEdges.x+rise-tooth.y;
        float gap=max(.3,lipEdges.x-lipEdges.y);
        float sky=smoothstep(-.95,1.38+.48*gap,edge);
        float bounce=smoothstep(-1.8,1.25,gap-edge);
        float exposure=mix(1.,(.29+.71*sky)*(.69+.31*bounce),lipEdges.z);
        // Warm bounce under the lip, cooler highlights on the convex faces.
        vec3 colour=mix(vec3(.48,.33,.23),vec3(.51,.47,.42),sky)*shade*lobe*transmission;
        float catchLight=max(0.,dot(n,normalize(key+vec3(0.,0.,1.))));
        colour+=.12*pow(catchLight,55.)*arc*opening;
        float sideShadow=smoothstep(10.,19.,radial);
        colour=mix(colour*exposure+vec3(.029,.013,.008),vec3(.005,.0015,.0011),sideShadow);
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`
  })
}
export function attachAtlas(THREE,root,groups,data,buffer){
  let offset=0
  const ivory=enamelMaterial(THREE)
  let study
  for(const [name,layer,n,t] of data.groups){
    const base=Float32Array.from(new Int16Array(buffer,offset,n*3),x=>x/128)
    offset+=6*n
    const index=new Uint16Array(buffer,offset,3*t)
    offset+=6*t
    const g=new THREE.BufferGeometry()
    const attr=new THREE.BufferAttribute(base.slice(),3)
    g.setAttribute('position',attr)
    g.setIndex(new THREE.BufferAttribute(index,1))
    g.computeVertexNormals()
    const material=new THREE.MeshStandardMaterial({color:tint(name,layer),roughness:.7,side:THREE.DoubleSide})
    const enamel=layer==='teeth'?ivory:null
    const mesh=new THREE.Mesh(g,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
    const type=name.includes('Corrugator')?'corr':name.includes('Procerus')?'pro':
      name.includes('Zygomaticus major')?'zygo':name.includes('Zygomaticus minor')?'minor':
      /^Bucc?inator/i.test(name)?'buccinator':name.startsWith('Levator nasolabialis')?'nasolabial':
      name.startsWith('Risorius')?'risorius':name.startsWith('Levator anguli')?'angle':
      name.startsWith('Levator labii')?'levator':name.startsWith('Depressor anguli')?'depressor':
      name.startsWith('Depressor labii')?'lower':name.startsWith('Mentalis')?'mentalis':
      name.includes('orbicularis oculi')?'orb':
      name.includes('Frontalis')?'front':/orbicularis oris/i.test(name)?'mouth':layer
    const mobileLid=/tarsus|Palpebral part/.test(name)
    groups.push({mesh,layer,base,rest:base.slice(),attr,type,material,enamel,mobileLid,
      attachment:jawWeights(name,base)})
  }
  if(offset!==buffer.byteLength)throw new Error('Données anatomiques incompatibles')
  const bands=muscleBands(groups)
  return function update(c,changed,frame,eyes,skin,fatLayer){
    if(skin)ivory.uniforms.lipEdges.value.set(skin[3*upperEdge+1],skin[3*lowerEdge+1],c.enamelShade)
    const detail=c.oralFinish==='detail'&&skin&&c.mode==='skin'
    if(detail&&!study)study=createEnamelStudy(THREE,data.tri,ivory.uniforms)
    const dental=detail?study(c,skin,groups):ivory
    const jaw=jawPose(c)
    const action=smileMuscles(c),{left:L,right:R}=action
    const fibre=lowerLipForces(c,L,R)
    ivory.uniforms.lightSide.value=Math.sin((c.azimuth??-33)*Math.PI/180)
    // The operator can expose incisors without moving the jaw or playing
    // a smile. Let light enter through the actual opening in that case.
    const manualGap=skin&&lipKeys.some(k=>c[k]) ? skin[3*upperEdge+1]-skin[3*lowerEdge+1] : 0
    ivory.uniforms.opening.value=Math.max(c.part,.64*biteAmount(c),c.mouthOpen||0,(L.pull+R.pull)*.245,jaw.angle*5,
      .54*ramp(0,7,manualGap))
    // Narrow eyelid openings require less rotation of both tarsal plates.
    const travel=ramp(.2,.8,Math.min(c.opening,c.size))
    const m=c.mimic
    const liftPad=chinDrive(c)
    const [puffL,puffR]=pressures(c)
    if(c.mode!=='skin'&&c.mode!=='clay'&&c.mode!=='skull'&&c.mode!=='oral')bands.prepare(c,action)
    const poseKey=[c.lipCover,c.lipRake,c.lipWrap,c.lipTension,c.lipBite,c.smileClose,c.perioralMobility,c.upperMobility,c.lowerMobility,liftPad,puffL,puffR,...(m?[m.browInnerL,m.browInnerR,m.browOuterL,m.browOuterR,m.browDownL,m.browDownR,m.sneerL,m.sneerR,m.noseLift]:[]),c.rollUpper,c.rollLower,c.lipSeal,c.lipTransfer,...lipKeys.map(k=>c[k]),c.cornerLX,c.cornerLY,c.cornerRX,c.cornerRY,...Object.values(c.cornerFollow??{}),c.lowerSpread,c.frown,c.cheek,c.smile,c.fullness,c.lift,c.part,c.mouthOpen,jaw.angle,jaw.dz,
      ...Object.values(L),...Object.values(R)].join()
    for(const g of groups){
      const {mesh,layer,type,attr,rest}=g
      const isBone=layer==='bone'||layer==='teeth'||layer==='cartilage'
      const covered=c.mode==='skin'||c.mode==='clay'
      mesh.visible=(covered||c.mode==='oral')?layer==='teeth':isBone||(c.mode!=='skull'&&(layer!=='fat'||c.mode==='fat'||c.mode==='split'))
      mesh.material=covered&&g.enamel?dental:g.material
      mesh.castShadow=!covered
      const lower=mesh.name==='Mandible'||(layer==='teeth'&&mesh.name.startsWith('Lower'))
      const eye=g.mobileLid?eyes[mesh.name.endsWith('.l')?1:0]:null
      const state=eye&&(eye.s<0?frame.left:frame.right)
      const key=eye?[poseKey,state.blink,state.x,state.y,state.wide,state.squint,c.originEye,c.iris,c.corneaRelief].join('/'):type==='fat'?poseKey+'/'+fatLayer?.version:poseKey
      if(covered&&!g.enamel){
        if(changed)g.key=null
        continue
      }
      const nasal=layer==='cartilage'&&mesh.name.startsWith('Major alar cartilage')
      if(!changed&&((isBone&&!lower&&!nasal)||g.key===key))continue
      g.key=key
      const p=attr.array
      p.set(rest)
      if(lower&&jaw.angle)for(let i=0;i<p.length;i+=3)moveJaw(p,i,1,jaw)
      if(nasal&&m)for(let i=0;i<p.length;i+=3)noseAction(p,i,m)
      const side=mesh.name.endsWith('.l')?R:L
      const {raise}=side
      if(!isBone)for(let i=0;i<p.length;i+=3){
        const x=p[i],s=Math.sign(x),u=Math.abs(x),y=p[i+1]
        const frown=m?browDown(m,x):c.frown
        if(m&&!eye&&(type==='corr'||type==='front'||type==='orb'))p[i+1]+=.8*medialLift(m,x,y,p[i+2])
        if(eye){
          // Slide the palpebral part and tarsal plates around the globe.
          // Taper at the canthi and keep their radial distance constant.
          const [cx,cy,cz]=eye.center
          const h=y-cy, z=p[i+2]-cz
          const span=ramp(15,4,Math.abs(x-cx))
          const upper=h>0
          const slide=upper?ramp(13,6,h):ramp(14,8,-h)
          const angle=span*(.42+.58*slide)*(state.blink*(upper?.48+.08*travel:-.08-.13*travel)
            +(-.15*state.y*(upper?1:.5)+(state.wide??0)*(upper?-.14:.04)+(state.squint??0)*(upper?.04:-.10))*(1-state.blink))
          p[i+1]=cy+h*Math.cos(angle)-z*Math.sin(angle)
          p[i+2]=cz+z*Math.cos(angle)+h*Math.sin(angle)
          p[i+2]+=lidLift(eye.cap,x-cx,p[i+1]-cy,p[i+2]-cz)
        }else if(type==='corr'){
          const a=ramp(9,24,u)*frown
          p[i]-=s*a*4.2;p[i+1]-=a*4;p[i+2]+=a*1.1
        }else if(type==='front'||type==='pro'){
          p[i+1]+=type==='pro'?-3.8*frown*ramp(2,18,y):((m?browLift(m,x):c.lift)*3.1-frown*2.7)*ramp(60,12,y)
        }else if(type==='zygo'||type==='risorius'||type==='angle'||type==='depressor'){
          // Falloff in atlas coordinates keeps the bony / fascial end
          // stationary while the fibres converge on the mobile commissure.
          const h=g.base[i+1],depth=g.base[i+2]
          const t=type==='zygo'?ramp(-24,-54,h)*ramp(1,10,depth):
            type==='risorius'?ramp(43,27,Math.abs(g.base[i]))*ramp(-16,5,depth):
            type==='angle'?ramp(-33,-52,h):ramp(-81,-55,h)
          const tension=type==='risorius'?side.wide:side.lift
          const swell=t*(1-t)*tension
          p[i]+=s*(t*(2.5*side.wide+2.1*side.lift)+1.2*swell)
          p[i+1]+=t*(6.4*side.lift+1.5*side.wide+1.6*side.offset+1.9*side.suspension+side.rise)
          p[i+2]+=1.7*swell-t*(1.9*side.wide+1.2*side.lift)
        }else if(type==='buccinator'){
          // Anterior fan follows the mobile insertion. Fade to zero
          // posteriorly and on both alveolar attachments.
          const h=g.base[i+1],t=ramp(-18,3,g.base[i+2])*ramp(-44,-54,h)*ramp(-74,-65,h)
          p[i]+=s*t*(2.5*side.wide+2.1*side.lift)
          p[i+1]+=t*(6.4*side.lift+1.5*side.wide+1.9*side.suspension+side.rise)
          p[i+2]-=t*(1.9*side.wide+1.2*side.lift)
        }else if(type==='nasolabial'){
          const t=ramp(-14,-32,g.base[i+1])*side.upper
          p[i]+=s*t*.39
          p[i+1]+=t*2.35
          p[i+2]+=t*(.86*(1-t)-.39)
        }else if(type==='minor'||type==='levator'){
          const t=ramp(type==='minor'?-22:-19,-44,g.base[i+1])
          const a=t*side.upper
          p[i]+=s*a*(type==='minor'?2.15:.65)
          p[i+1]+=3.85*a
          p[i+2]+=a*(1.1*(1-t)-.82)
        }else if(type==='lower'||type==='mentalis'){
          // Insertions move on the same drive as the overlying tissue.
          // Keep the mandibular origin free to follow the hinge.
          const f=side===L?fibre.left:fibre.right
          const h=g.base[i+1],depth=g.base[i+2]
          if(type==='lower'){
            const a=ramp(-85,-68,h)*ramp(1,16,depth)
            p[i]+=a*(.36*excursion(fibre,g.base[i])+.54*s*f.down)
            p[i+1]-=1.48*a*f.down
            p[i+2]-=.72*a*f.down
          }else{
            const a=ramp(-78,-89,h)
            p[i+1]+=a*(1.35*f.chin+3.16*liftPad)
            p[i+2]+=a*(.83*f.chin+.98*liftPad)
          }
        }else if(type==='mouth'){
          const t=rightWeight(x),corner=ramp(1,26,u)
          const wide=blend(L.wide,R.wide,t),up=blend(L.lift,R.lift,t)
          const press=blend(L.press,R.press,t)
          const center=-60-6*c.masculine
          const lift=ramp(18,3,u)*ramp(12,21,p[i+2])*ramp(center-2,center+4,y)*ramp(center+21,center+8,y)
          const rim=ramp(24,8,u)*ramp(12,20,p[i+2])*ramp(10,4,Math.abs(y-center))
          const h=g.base[i+1]
          const bottom=ramp(-59,-65,h)*ramp(-82,-72,h)*ramp(22,11,u)
          if(bottom){
            const down=blend(fibre.left.down,fibre.right.down,t)
            const support=blend(fibre.left.chin,fibre.right.chin,t)+.48*liftPad
            const flank=bottom*ramp(0,8,u)
            p[i]+=bottom*excursion(fibre,g.base[i])
            p[i+1]+=1.05*(bottom-flank)*support-1.42*flank*down
            p[i+2]+=.42*(bottom-flank)*support-.56*flank*down
          }
          p[i]+=s*corner*(2.5*wide+2.1*up-.55*press)
          p[i+1]+=corner*(6.4*up+1.5*wide+1.6*blend(L.offset,R.offset,t)+1.9*blend(L.suspension,R.suspension,t))
            +ramp(13,22,Math.abs(g.base[i]))*blend(L.rise,R.rise,t)
            +(.8*c.mouthOpen+1.1*(blend(L.upper,R.upper,t)-up))*lift-.7*rim*press*Math.tanh((y-center)/3)
          p[i+2]+=-corner*(1.9*wide+1.2*up)+.48*press*rim
            -1.5*ramp(.45,1,c.part)*ramp(center,center-4,y)
              *ramp(center-20,center-13,y)*ramp(25,13,u)*ramp(5,16,rest[i+2])
        }else if(type==='orb'){
          p[i+1]+=raise*ramp(1,-18,y)*1.1*ramp(3,12,p[i+2])-frown*ramp(4,17,y)*2.3
        }else if(type==='fat'){
          // Soft pads glide most on their superficial side. The deep face
          // remains anchored to the orbital floor and maxilla.
          const superficial=!/deep|SOOF/i.test(mesh.name)
          const flex=superficial?ramp(1,12,p[i+2]):ramp(3,9,p[i+2])*.27
          const expansion=c.fullness<0?c.fullness*.19:c.fullness
          const rise=superficial?raise:side.deepRaise
          const pad=superficial?side.pad:side.deepPad
          p[i]+=s*flex*(pad*1.6+expansion*.75)
          p[i+1]+=rise*flex*(1.9+1.6*ramp(-7,-41,y))
          p[i+2]+=flex*(1.28*rise+expansion*1.8)
          if(superficial)fatLayer?.deformPad(p,i,g.base)
        }
        if((puffL||puffR)&&!eye)inflate(p,i,(x<0?puffL:puffR)*(type==='fat'?.85:.58))
      }
      if(g.attachment&&jaw.angle)for(let i=0;i<p.length;i+=3)moveJaw(p,i,g.attachment[i/3],jaw)
      if(!isBone){
        sculptLips(p,g.base,c)
        turnLips(p,g.base,c)
        if(layer==='muscle'||type==='fat')recruitMouth(p,g.base,c,action,layer)
        pullCorners(p,g.base,c)
        bands.apply(g,p)
      }
      placeMouth(p,c)
      attr.needsUpdate=true
      mesh.geometry.computeVertexNormals()
    }
  }
}
