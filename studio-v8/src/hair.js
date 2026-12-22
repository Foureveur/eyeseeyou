// Groom for the HM08 head. Distances are in millimetres. Left is anatomical (+X).
// The classic heads keep their triangular tubes. Naturel resolves subpixel
// coverage on individual 3D curves, using the same binding as the handles.
import {naturalLashes} from './natural-lashes.js'
import {plantBrow,createBrowBatch} from './natural-brow.js'
import {browCurve,browControls,browLandmarks,registerBrowSurface} from './brow-shape.js'
import {browKeys} from './ref515/src/config.js'
const SIDES = [{name:'left',sign:1},{name:'right',sign:-1}]
const sculptureKeys=browKeys.flatMap(key=>[key,key+'R'])

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const clamp = x => Math.max(0, Math.min(1, x));
function ease(x) {
  x = clamp(x);
  return x*x*(3-2*x);
}

// Bind only once, in the first frame. Subsequent samples follow the same
// triangles through frowns, blinks and edits to the underlying facial shape.
function browProjector(p, triangles, landmarks) {
  // Query a local bin for each root instead of scanning the refined head.
  const bins = new Map(), cell=x=>Math.floor(x/3);
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const id of landmarks) {
    const x = p[3*id], y = p[3*id+1];
    xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
    yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
  }
  for (let i=0; i<triangles.length; i+=3) {
    const a=3*triangles[i], b=3*triangles[i+1], c=3*triangles[i+2];
    const x=p[a], y=p[a+1];
    if (x<xMin-18 || x>xMax+12 || y<yMin-18 || y>yMax+24 || p[a+2]<-40) continue;
    const bx=p[b]-x, by=p[b+1]-y, cx=p[c]-x, cy=p[c+1]-y;
    const det=bx*cy-cx*by;
    if (det<=1e-8) continue;
    const face={a,b,c,x,y,bx,by,cx,cy,inv:1/det};
    const xa=cell(Math.min(x,p[b],p[c])), xb=cell(Math.max(x,p[b],p[c]));
    const ya=cell(Math.min(y,p[b+1],p[c+1])), yb=cell(Math.max(y,p[b+1],p[c+1]));
    for(let i=xa;i<=xb;i++) for(let j=ya;j<=yb;j++) {
      const key=i+256*j;
      if(!bins.has(key)) bins.set(key,[]);
      bins.get(key).push(face);
    }
  }
  function bind(x,y) {
    let z=-Infinity, hit;
    for (const t of bins.get(cell(x)+256*cell(y)) || []) {
      const dx=x-t.x, dy=y-t.y;
      const v=(dx*t.cy-dy*t.cx)*t.inv;
      if (v<0 || v>1) continue;
      const w=(dy*t.bx-dx*t.by)*t.inv;
      if (w<0 || w+v>1) continue;
      const u=1-v-w, depth=p[t.a+2]*u+p[t.b+2]*v+p[t.c+2]*w;
      if (depth>z) {
        z=depth;
        hit={a:t.a,b:t.b,c:t.c,u,v,w};
      }
    }
    return hit;
  }
  return bind;
}

function readBound(p,b,out) {
  const {a,c,u,v,w}=b, j=b.b;
  return out.set(
    u*p[a] + v*p[j] + w*p[c],
    u*p[a+1] + v*p[j+1] + w*p[c+1],
    u*p[a+2] + v*p[j+2] + w*p[c+2]
  );
}

// Cubic basis along each palpebral edge, sampled from the two outermost
// rows of the wet margin. The small spread across rows gives several ranks.
function lashBinding(rings,t,upper,row) {
  const path = upper ? [25,26,27,0,1,2,3,4,5,6] : [19,18,17,16,15,14,13,12,11,10,9];
  const arc = upper ? [0,.119,.265,.42,.558,.69,.796,.875,.94,1] :
                      [0,.053,.133,.28,.44,.60,.743,.837,.913,.962,1];
  let j=0;
  while (j<arc.length-2 && arc[j+1]<t) j++;
  const u=(t-arc[j])/(arc[j+1]-arc[j]), u2=u*u, u3=u*u2;
  const basis=[-.5*u+u2-.5*u3, 1-2.5*u2+1.5*u3, .5*u+2*u2-1.5*u3, -.5*u2+.5*u3];
  const index=[], weight=[];
  for (let k=0;k<4;k++) {
    const i=path[Math.max(0,Math.min(path.length-1,j+k-1))];
    index.push(3*rings[2][i],3*rings[3][i]);
    weight.push(basis[k]*(1-row),basis[k]*row);
  }
  return {index,weight};
}

function groomLashes(rings,sign,upper,rand,strands) {
  const count=upper ? 138 : 72;
  let bundle=0, sweep=0, reach=0, remaining=0;
  for (let i=0;i<count;i++) {
    const t=(i+rand())/count;
    if (!remaining) {
      remaining=1+Math.floor(rand()*(upper?5:3));
      bundle=(i+remaining*.5)/count;
      sweep=(rand()-.5)*.24;
      reach=.86+.23*rand();
    }
    remaining--;
    const density=ease(t*4.1)*ease((1-t)*4.5);
    const length=(upper?8.2:4.1) * (.43+.57*density) * (.70+.36*t) *
                 reach * (.77+.34*rand());
    const fan=-.34+1.12*t+sweep+(bundle-t)*3.15+(rand()-.5)*.21;
    strands.push({
      ...lashBinding(rings,t,upper,.14+.72*rand()), rings, sign, upper,
      radius:(upper ? .087 : .065)*(.73+.40*rand())*(.68+.32*density),
      length, fan, curl:(upper ? .66 : -.69)+(rand()-.5)*.34, hue:rand(),
      bend:(rand()-.5)*.15
    });
  }
}

function classicBrow(curve,project,sign,rand,strands,cfg) {
  const {x0,x1,height}=curve
  const n=485;
  for (let i=0;i<n;i++) {
    const t=Math.pow((i+rand())/n,1.12);
    const head=ease(t/.23), tail=ease((t-.55)/.49);
    const u=(rand()+rand()*.45)/1.45*2-1;
    const root=ease(t/.115)
    const width=(2.65+.65*head)*(1-.83*tail)*cfg.browWidth*(.66+.34*root);
    const x=x0+(x1-x0)*t+(1-root)*(.83*u+(rand()-.5)*1.8), y=height(t)+width*u+(rand()-.5)*.48;
    const length=(3.1+rand()*3.05)*(1-.43*tail);
    const dx=length*(.18+.79*ease(t/.27))*(.72+.43*rand())*(1-.44*tail);
    const rise=(1-head)*length*(.34+.42*rand())-u*width*(.47+rand()*.49);
    const dy=height(Math.min(1.05,t+dx/(x1-x0)))-height(t)+rise+(rand()-.5)*1.25;
    const a=project(sign*x,y);
    const b=project(sign*(x+dx*.44),y+dy*.54+(.19+.52*rand())*(1-tail));
    const c=project(sign*(x+dx),y+dy);
    // Consume the same random sequence even if a follicle leaves the
    // projected silhouette when editing an extreme pose on the other side.
    const radius=(.054+rand()*.043)*(.52+.3*root+.18*head),lift=.15+rand()*.29,hue=rand()
    if (a&&b&&c)strands.push({a,b,c,sign,radius,lift,hue})
  }
}

function groomBrow(p,project,sign,rand,strands,cfg) {
  const curve=browCurve(p,cfg,sign)
  if(cfg.originEye)plantBrow(curve,project,sign,randomSource(54931+1024*sign),cfg.browWidth??1,strands)
  else classicBrow(curve,project,sign,rand,strands,cfg)
  const {x0,x1,height,anchors,handles,split}=curve
  // Sample both spans separately so the displayed guide passes exactly
  // through the peak, even when it is very close to an endpoint.
  const trace=Array.from({length:49},(_,i)=>{
    const t=i<=24?split*(i/24):split+(1-split)*((i-24)/24)
    const x=sign*(x0+(x1-x0)*t),y=height(t)
    return {x,y,hit:project(x,y)}
  })
  return {anchors,hits:anchors.map(([x,y])=>project(x,y)),handles,trace}
}

// Match the in-plane rotation of eyePlacement. Project the aperture onto
// the local vertical so that tilting the eye doesn't also curl the lashes.
function lashFrame(p,c,h) {
  const tilt=c.subject==='cyclops'?0:c[h.sign<0?'eyeTiltL':'eyeTiltR']??0
  const angle=h.sign*Math.max(-19,Math.min(19,tilt))*Math.PI/180
  const cos=Math.cos(angle),sin=Math.sin(angle)
  const ring=h.rings[3],a=3*ring[0],b=3*ring[15]
  const gap=(p[a+1]-p[b+1])*cos-(p[a]-p[b])*sin
  return {cos,sin,shut:1-ease(gap/8)}
}

function createBatch(THREE,parent,strands,brow) {
  const segments=brow?4:6;
  const count=strands.length*(segments+1)*3;
  const xyz=new Float32Array(count*3), normal=new Float32Array(count*3);
  const color=new Float32Array(count*3), triangles=new Uint16Array(strands.length*segments*18);
  const dark=new THREE.Color(brow?0x351e15:0x160e0a);
  const light=new THREE.Color(brow?0x724a35:0x4c3021);
  const tint=new THREE.Color();
  let ii=0,vertex=0;
  for (const h of strands) {
    for(let i=0;i<=segments;i++) {
      const s=i/segments;
      tint.copy(dark).lerp(light,h.hue*h.hue*.78+.21*s);
      for(let j=0;j<3;j++) {
        const a=vertex+j,b=vertex+(j+1)%3;
        tint.toArray(color,a*3);
        if(i===segments) continue;
        triangles[ii++]=a; triangles[ii++]=b; triangles[ii++]=a+3;
        triangles[ii++]=a+3; triangles[ii++]=b; triangles[ii++]=b+3;
      }
      vertex+=3;
    }
  }
  const geo=new THREE.BufferGeometry();
  const pos=new THREE.BufferAttribute(xyz,3).setUsage(THREE.DynamicDrawUsage);
  const nor=new THREE.BufferAttribute(normal,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('normal',nor);
  geo.setAttribute('color',new THREE.BufferAttribute(color,3));
  geo.setIndex(new THREE.BufferAttribute(triangles,1));
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:brow ? .78 : .62});
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name=brow?'Sourcils':'Cils';
  mesh.frustumCulled=false;
  parent.add(mesh);

  const root=new THREE.Vector3(), control=new THREE.Vector3(), end=new THREE.Vector3();
  const center=new THREE.Vector3(), tangent=new THREE.Vector3();
  const axis=new THREE.Vector3(), u=new THREE.Vector3(), v=new THREE.Vector3();
  const widths=Array.from({length:segments+1},(_,i)=>.015+.985*(1-Math.pow(i/segments,1.5)));
  return (p,c,colored=true)=>{
    if(brow&&mat.vertexColors!==colored){
      mat.vertexColors=colored
      mat.color.set(colored?0xffffff:0xd6d5d4)
      mat.needsUpdate=true
    }
    const density=brow?c.browDensity:c.lashDensity
    mesh.visible=density>0
    if(!mesh.visible)return
    let k=0,frame,side;
    for(const h of strands) {
      if(density<1&&h.hue>density){
        xyz.fill(0,k,k+9*(segments+1))
        k+=9*(segments+1)
        continue
      }
      if(brow) {
        readBound(p,h.a,root);
        readBound(p,h.b,control);
        readBound(p,h.c,end);
        // Fit a quadratic through the bound midpoint to follow the skull.
        const nx=h.sign*clamp((Math.abs(control.x)-19)/42),nz=Math.sqrt(1-nx*nx);
        axis.set(nx,0,nz);
        root.addScaledVector(axis,-.06);
        end.addScaledVector(axis,h.lift*.78);
        control.addScaledVector(axis,h.lift).multiplyScalar(2)
          .addScaledVector(root,-.5).addScaledVector(end,-.5);
      } else {
        let x=0,y=0,z=0;
        for(let i=0;i<8;i++) {
          const j=h.index[i],w=h.weight[i];
          x+=p[j]*w; y+=p[j+1]*w; z+=p[j+2]*w;
        }
        if(side!==h.sign){
          side=h.sign
          frame=lashFrame(p,c,h)
        }
        const {cos,sin,shut}=frame
        const fan=h.fan, reach=h.length*c.lashLength/Math.sqrt(1+fan*fan);
        const curl=h.curl-(h.upper ? .92 : .08)*shut+(h.upper?1:-1)*c.lashCurl;
        const forward=h.upper ? .77 : .71;
        root.set(x,y,z-.12);
        const dx=h.sign*reach*(.42*fan+h.bend),dy=-reach*(h.upper ? .08+.3*shut : .22)
        const tx=h.sign*reach*fan,ty=reach*curl
        control.set(x+dx*cos-dy*sin,y+dy*cos+dx*sin,z+reach*.60);
        end.set(x+tx*cos-ty*sin,y+ty*cos+tx*sin,z+reach*forward);
        axis.set(cos,sin,0);
      }
      for(let i=0;i<=segments;i++) {
        const t=i/segments, s=1-t, radius=h.radius*widths[i]*Math.max(1,density);
        center.copy(root).multiplyScalar(s*s).addScaledVector(control,2*s*t).addScaledVector(end,t*t);
        tangent.copy(end).multiplyScalar(t).addScaledVector(control,s-t).addScaledVector(root,-s).normalize();
        u.crossVectors(axis,tangent).normalize();
        v.crossVectors(tangent,u);
        for(let j=0;j<3;j++) {
          const a=j===0?1:-.5, b=j===0?0:j===1 ? .8660254 : -.8660254;
          const nx=u.x*a+v.x*b,ny=u.y*a+v.y*b,nz=u.z*a+v.z*b;
          normal[k]=nx; xyz[k++]=center.x+radius*nx;
          normal[k]=ny; xyz[k++]=center.y+radius*ny;
          normal[k]=nz; xyz[k++]=center.z+radius*nz;
        }
      }
    }
    pos.needsUpdate=nor.needsUpdate=true;
  };
}

export function makeHair(THREE,parent,data,naturalRest,eyes) {
  let lashes,brows,rest,signature,mesh,classic,natural
  const projectors={},naturalProjectors={},bindings={}
  return function update(positions,c,coloredBrows=true,frame) {
    if(!lashes) {
      const rand=randomSource(0x9e3779b9);
      rest=positions.slice()
      const lashSet=[];
      for(const side of SIDES) {
        groomLashes(data[side.name],side.sign,true,rand,lashSet);
        groomLashes(data[side.name],side.sign,false,rand,lashSet);
      }
      lashes=createBatch(THREE,parent,lashSet,false);
      mesh=parent.getObjectByName('Cils')
      classic={geometry:mesh.geometry,material:mesh.material,onBeforeRender:mesh.onBeforeRender}
    }
    // Editing a lid in the close-up tool must not replant either eyebrow.
    const sculpt=c.originEye?sculptureKeys.map(k=>c.sculpt515?.[k]).join('/'):''
    const next=[sculpt,!!c.originEye,c.browWidth,c.browHeight,c.browArc,c.browRoot,c.browInset,...browControls.map(([k])=>c[k])].join('/')
    if(signature!==next){
      signature=next
      const existing=parent.getObjectByName('Sourcils')
      if(existing){
        parent.remove(existing)
        existing.geometry.dispose()
        existing.material.dispose()
      }
      const rand=randomSource(0x9e3779b9),browSet=[]
      const origin=c.originEye&&naturalRest
      const surfaces=origin?naturalProjectors:projectors
      for(const {sign} of SIDES){
        surfaces[sign]??=browProjector(origin||rest,data.tri,browLandmarks[sign])
        bindings[sign]=groomBrow(origin||rest,surfaces[sign],sign,rand,browSet,c)
      }
      brows=c.originEye?createBrowBatch(THREE,parent,browSet,readBound):createBatch(THREE,parent,browSet,true)
    }
    registerBrowSurface(positions,bindings)
    if(c.originEye){
      natural??=naturalLashes(THREE,data,naturalRest??rest,browProjector,eyes)
      if(mesh.geometry!==natural.binding.geometry)Object.assign(mesh,natural.binding)
      natural.update(mesh,positions,c,frame)
    }else{
      if(mesh.geometry!==classic.geometry){
        natural.hideShadow()
        Object.assign(mesh,classic)
      }
      lashes(positions,c)
    }
    brows(positions,c,coloredBrows);
  };
}

