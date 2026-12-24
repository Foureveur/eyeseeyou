// Sculpture par zones : chaque réglage déplace la peau du neutre, en millimètres, avant toute pose.
// Les champs sont calculés une fois sur le maillage GNM (paupières et globes protégés), puis additionnés.
const step=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)}
const g=(...u)=>Math.exp(-u.reduce((s,x)=>s+x*x,0)),flat=(x,r)=>Math.exp(-((x/r)**4)),band=(a,b,c,d,x)=>step(a,b,x)*(1-step(c,d,x))

// p : x y z (mm, +x gauche du modèle), a=|x|, s=signe, n normale, ear et lip masques. Rend [dx,dy,dz].
const out=(p,k)=>p.n.map(v=>v*k),noseW=p=>flat(p.a,20)*step(100,118,p.z)
// L'oreille se déplace d'un bloc, avec la peau qui la porte.
const seat=p=>{const e=p.ear;return {a:p.a+(72-p.a)*e,y:p.y+(284-p.y)*e,z:p.z+(20-p.z)*e}}
const fields={
  // Nez
  noseLength:p=>[0,-5*noseW(p)*step(304,268,p.y)*step(243,257,p.y),0],
  noseProj:p=>[0,0,6*flat(p.a,17)*step(304,268,p.y)*step(247,259,p.y)*step(104,126,p.z)],
  noseTurn:p=>{const w=.24*flat(p.a,17)*g((p.y-266)/15)*step(112,126,p.z);return [0,(p.z-122)*w,-(p.y-262)*w]},
  noseBump:p=>[0,0,3.6*g(p.a/7,(p.y-286)/8)],
  noseRoot:p=>[0,0,4.5*g(p.a/9,(p.y-301)/10)],
  noseBridge:p=>[p.s*2.4*g((p.a-8)/6)*band(268,280,300,312,p.y),0,0],
  noseTip:p=>[p.x*.30*g(p.a/14,(p.y-269)/9)*step(122,134,p.z),0,0],
  noseWings:p=>[p.x*.30*flat(p.a,22)*g((p.y-263)/9)*step(100,118,p.z),0,0],
  noseFlare:p=>[0,3*g((p.a-13)/6,(p.y-262)/6)*step(108,120,p.z),0],
  noseHoles:p=>{const w=.42*g((p.a-7.2)/6,(p.y-260)/6)*step(118,126,p.z);return [p.s*(p.a-7.2)*w,0,(p.z-134)*w*.8]},
  noseColumella:p=>[0,-3*g(p.a/5,(p.y-259)/5)*step(122,132,p.z),0],
  noseHeight:p=>[0,0,4.2*g(p.a/9)*band(259,276,297,311,p.y)*step(96,112,p.z)],
  noseBone:p=>[p.s*2.8*g((p.a-11)/8)*band(280,290,303,314,p.y),0,0],
  noseBall:p=>out(p,3.2*g(p.a/10,(p.y-268)/8.5)*step(119,131,p.z)),
  noseHook:p=>{const w=g(p.a/9,(p.y-266)/10)*step(118,133,p.z);return [0,-5.5*w,.8*w]},
  noseSplit:p=>{const w=g((p.y-268)/7)*step(125,133,p.z);return [0,0,w*(-1.9*g(p.x/1.9)+.9*g((p.a-4.4)/2.6))]},
  noseThick:p=>out(p,2*g((p.a-14)/4.5,(p.y-262)/6.5)*step(104,117,p.z)),
  noseGroove:p=>out(p,-1.7*g((p.a-15)/3,(p.y-269)/4)*step(100,112,p.z)),
  noseSlit:p=>{const w=.34*g((p.a-7.2)/6,(p.y-260)/6)*step(118,126,p.z);return [-p.s*(p.a-7.2)*w,0,(p.z-134)*w*.9]},
  noseTwist:p=>[4.5*noseW(p)*step(304,268,p.y)*step(245,258,p.y),0,0],
  // Bouche
  mouthWidth:p=>[p.x*.24*flat(p.a,36)*g((p.y-232)/14)*step(70,95,p.z),0,0],
  mouthY:p=>[0,4*flat(p.a,37)*flat(p.y-232,16)*step(80,100,p.z),0],
  mouthZ:p=>[0,0,4.5*g(p.a/27,(p.y-232)/15)*step(105,122,p.z)],
  lipUpper:p=>{const c=flat(p.a,21)*step(118,127,p.z);return [0,3.4*c*step(232.4,240.5,p.y)*(1-step(242,254,p.y)),2.4*c*g((p.y-237)/4.6)]},
  lipLower:p=>{const c=flat(p.a,20)*step(118,127,p.z);return [0,-3.6*c*step(232.2,223,p.y)*(1-step(221,209,p.y)),2.6*c*g((p.y-227)/4.8)]},
  cupid:p=>{const c=step(120,128,p.z);return [0,c*(1.9*g((p.a-6.2)/3.6,(p.y-241)/3.6)-1.9*g(p.a/3.1,(p.y-241)/3.6)),0]},
  lipEdge:p=>[0,0,1.3*step(118,127,p.z)*flat(p.a,19)*(g((p.y-242)/1.9)+.8*g((p.y-221.8)/1.9))],
  // Tubercule médian de la lèvre haute, deux coussinets sur la basse ; la ligne de contact ondule avec eux.
  lipPillow:p=>{const c=step(116,125,p.z),l=g((p.y-232.5)/4.2);return [0,c*l*(-.80*g(p.x/5.2)+.50*g((p.a-11)/5.5)),c*(1.9*g(p.x/4.4,(p.y-235.6)/3.2)+.8*g((p.a-11)/5,(p.y-237)/3)+1.9*g((p.a-6.8)/4.6,(p.y-227.6)/3.8)-.9*g(p.x/2.4,(p.y-227)/4)-1.3*g(p.a/15,(p.y-219.5)/3.2))]},
  lipSplit:p=>[0,0,-1.5*step(120,128,p.z)*g(p.x/2.7,(p.y-227)/4.5)],
  mouthCorner:p=>[0,4.5*g((p.a-24)/8,(p.y-232)/8)*step(88,104,p.z),0],
  philtrum:p=>{const w=band(240.5,244.5,251,256.5,p.y)*step(118,127,p.z);return [0,0,w*(-2.5*g(p.x/2.6)+1.7*g((p.a-5.2)/2.2))]},
  mouthTwist:p=>[0,3*p.x/24*flat(p.a,36)*g((p.y-232)/14)*step(80,100,p.z),0],
  // Pommettes et joues
  cheekWidth:p=>[p.s*6*g((p.a-58)/17,(p.y-274)/15,(p.z-82)/30)*(1-p.ear),0,0],
  cheekProj:p=>out(p,5.5*g((p.a-42)/15,(p.y-268)/12)*step(70,95,p.z)),
  cheekY:p=>[0,6*g((p.a-46)/18,(p.y-268)/16)*step(60,90,p.z),0],
  cheeks:p=>out(p,8*g((p.a-44)/18,(p.y-237)/20,(p.z-100)/38)*(1-.8*p.lip)),
  // Mâchoire et menton
  jawWidth:p=>[p.s*8.5*g((p.a-60)/24,(p.y-216)/25,(p.z-55)/46)*(1-.6*p.ear),0,0],
  jawAngle:p=>{const w=g((p.a-60)/16,(p.y-210)/15,(p.z-38)/26)*(1-.6*p.ear);return [p.s*5*w,-7*w,-2*w]},
  chinWidth:p=>[p.x*.34*g(p.a/30,(p.y-196)/14)*step(80,108,p.z),0,0],
  chinLength:p=>[0,-9*(1-step(196,224,p.y))*step(150,184,p.y)*step(45,100,p.z)*g(p.a/50),0],
  chinProj:p=>[0,0,8*g(p.a/25,(p.y-198)/17)*step(75,105,p.z)],
  chinCleft:p=>[0,0,-2.6*g(p.x/3,(p.y-200)/7)*step(110,122,p.z)],
  // Front et crâne
  foreHeight:p=>[0,11*step(322,356,p.y),0],
  foreSlope:p=>[0,0,-10*step(322,372,p.y)*step(20,80,p.z)],
  foreWidth:p=>[p.x*.10*g((p.y-338)/26)*step(-10,60,p.z),0,0],
  browRidge:p=>[0,0,4.5*(g((p.a-20)/17,(p.y-319)/7)+.5*g(p.a/9,(p.y-315)/8))*step(90,108,p.z)],
  // Tempe : un creux large derrière le rebord osseux de l'œil, qui reste saillant ; la boîte crânienne suit.
  temples:p=>{const q=seat(p),hollow=g((q.y-318)/27,(q.z-50)/27)*step(46,62,q.a),follow=step(270,318,q.y)*step(-85,10,q.z)*(1-.55*step(70,98,p.z));return [p.s*(4.6*hollow+.036*q.a*follow),0,0]},
  // Côté de l'œil : du coin de l'œil jusqu'à l'oreille, d'un seul tenant, pour que le visage tourne sans marche.
  orbitSide:p=>{const q=seat(p),w=g((q.y-303)/33)*step(40,70,q.a)*step(-75,30,q.z)*(1-p.eye);return [p.s*5*w,0,2.4*w*step(30,75,q.z)]},
  skullWidth:p=>{const q=seat(p);return [p.s*q.a*.10*step(278,342,q.y)*(1-.35*step(75,110,p.z)),0,0]},
  faceWidth:p=>[p.x*.085,0,0],
  skullBack:p=>[0,0,-12*step(20,-70,p.z)*step(215,275,p.y)],
  // Oreilles
  earSize:p=>{const w=.30*p.ear;return [(p.x-p.s*72)*w,(p.y-270)*w,(p.z-26)*w]},
  earOut:p=>{const u=Math.max(0,34-p.z)*p.ear;return [p.s*u*.50,0,u*.16]},
  earY:p=>[0,7*p.ear,0],
  earTip:p=>[p.s*3*p.ear*step(286,303,p.y),15*p.ear*step(284,304,p.y)*g((p.z-14)/13),-3*p.ear*step(286,303,p.y)],
  earLobe:p=>[p.s*1.5*p.ear*g((p.y-246)/7),-7*p.ear*g((p.y-245)/9),0],
  // Cou
  neck:p=>{const w=.13*band(95,138,176,214,p.y)*(1-p.ear);return [p.x*w,0,(p.z-5)*w]},
  // Orbites : déplacements rigides autour de chaque œil
  eyeGap:p=>[p.s*3.4*p.eye,0,0],eyeY:p=>[0,4*p.eye,0],eyeZ:p=>[0,0,3.5*p.eye],
  // Asymétrie naturelle : un sourcil et une commissure plus hauts, nez à peine dévié, mâchoire et pommettes inégales.
  asym:p=>{
    const s=p.s,w=fields.mouthCorner(p),j=fields.jawWidth(p),c=fields.cheekProj(p),n=fields.noseTwist(p),b=1.5*s*g((p.a-28)/26,(p.y-319)/9)*step(85,105,p.z)
    return [n[0]*.20+Math.abs(j[0])*.16+c[0]*s*.13,b-w[1]*s*.20+c[1]*s*.13+1.3*s*p.ear,c[2]*s*.13]
  },
  browY:p=>[0,5*g((p.a-28)/26,(p.y-321)/8)*step(85,105,p.z),0]
}
// Charpente : primitives anatomiques, en mm sur le profil [z, y]. Lignes relevées sur un crâne réel recalé dans la tête
// (BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan). L'os ne fait pas de bourrelet : ce sont les
// sillons derrière et dessous qui le dessinent.
const near=(line,z,y)=>{ // distance signée à une ligne et abscisse 0–1
  let best=1e9,sign=1,at=0;const n=line.length-1
  for(let i=0;i<n;i++){const [az,ay]=line[i],[bz,by]=line[i+1],dz=bz-az,dy=by-ay,t=Math.max(0,Math.min(1,((z-az)*dz+(y-ay)*dy)/(dz*dz+dy*dy))),ez=z-az-dz*t,ey=y-ay-dy*t,d=Math.hypot(ez,ey);if(d<best){best=d;sign=dz*ey-dy*ez>=0?1:-1;at=(i+t)/n}}
  return [best*sign,at]
}
const bones={
  arch:[[34,281],[48,278],[62,275],[78,271]],
  groove:[[33,256],[34,241],[37,226],[43,213],[54,204],[70,197],[88,189]],   // angle moyen
  open:[[33,256],[35,243],[41,230],[51,218],[63,204],[76,192],[90,187]],      // angle ouvert, 130°
  masseter:[[62,272],[63,250],[66,226]],
  hollow:[[112,252],[102,238],[92,224],[85,211]],
  neck:[[10,250],[19,234],[30,216],[40,199],[48,182],[56,163],[66,140]]
}
for(const k in bones)for(let n=0;n<3;n++){const l=bones[k],q=[l[0]];for(let i=0;i<l.length-1;i++)for(const t of [.25,.75])q.push([0,1].map(c=>l[i][c]+(l[i+1][c]-l[i][c])*t));q.push(l.at(-1));bones[k]=q}
// Les commissures ne suivent pas la joue : la peau y est trop serrée pour glisser.
const lips=p=>1-step(24,8,Math.hypot(p.a-23,(p.y-231)*1.1))*step(80,100,p.z)
const add=(a,b,k)=>a.map((v,c)=>v+b[c]*k)
const jaw=(line,p)=>{const [d,t]=near(line,p.z,p.y);return out(p,step(8,30,p.a)*(1-p.ear)*(-3.9*g(d/(d>0?8:11))*step(0,.22,t)*(1-step(.72,1,t))+.8*g((d-17)/9)*step(.12,.4,t)*(1-step(.6,.95,t))))}
const side=p=>step(18,42,p.a)*(1-p.ear)
Object.assign(fields,{
  boneArch:p=>{const [d,t]=near(bones.arch,p.z,p.y);return out(p,side(p)*(1-p.eye)*(1.5*g(d/8)*step(0,.25,t)*(1-.5*step(.7,1,t))+1.5*g((p.y-265)/10,(p.z-104)/12)))},
  boneTemple:p=>out(p,step(20,40,p.a)*(1-p.ear)*(1-p.eye)*(1.4*g((p.y-303)/11,(p.z-93)/8)+1*g((p.y-342)/13,(p.z-88)/11)-1.7*g((p.y-324)/13,(p.z-78)/14))),
  boneJaw:p=>add(jaw(bones.groove,p),out(p,step(8,30,p.a)*1.4*g((p.y-195)/8,(p.z-104)/11)*step(12,22,p.a)),1),
  boneAngle:p=>add(jaw(bones.open,p),jaw(bones.groove,p),-1),
  muscleTemple:p=>out(p,2*g((p.y-326)/20,(p.z-44)/22)*step(40,58,p.a)*(1-p.ear)*(1-p.eye)),
  muscleJaw:p=>{const [d,t]=near(bones.masseter,p.z,p.y);return out(p,side(p)*1.4*g(d/19)*band(-.01,.25,.7,1.01,t))},
  muscleNeck:p=>{const [d,t]=near(bones.neck,p.z,p.y);return out(p,(1-p.ear)*step(8,22,p.a)*step(0,.15,t)*(1-step(.8,1,t))*(3*g(d/9)-1.4*g((d+18)/11)))},
  fatCheek:p=>{const [d,t]=near(bones.hollow,p.z,p.y);return out(p,step(20,32,p.a)*(1-.8*p.lip)*lips(p)*2*g(d/11)*band(-.01,.3,.75,1.01,t))}
})
// Curseur maître : à 0 la tête d'origine, inchangée ; à 1 toute la charpente, qui remplace le creux rond des joues et l'amincissement global.
// La mandibule comme une pièce : la peau qu'elle porte la suit, la joue s'étire au-dessus et le cou au-dessous. Les lèvres restent jointes.
const jawbone=p=>{
  const back=step(100,45,p.z),low=197+20*back
  return step(236+44*back,204+10*back,p.y)*step(low-78,low-8,p.y)*step(2,38,p.z)*(1-p.ear)*(1-.9*p.lip)
}
Object.assign(fields,{
  jawY:p=>[0,-6*jawbone(p),0],
  jawZ:p=>[0,0,5*jawbone(p)],
  jawSize:p=>{const w=jawbone(p)*.085;return [p.x*w,(p.y-250)*w*.8,(p.z-38)*w*.6]},
  jawShape:p=>[p.x*jawbone(p)*(.17*g((p.z-114)/36)-.1*g((p.z-50)/36)),0,0],
  jawRamus:p=>{const w=jawbone(p)*step(92,48,p.z);return [0,-7*w,-1.5*w]}
})
const frame={boneArch:1,boneTemple:1,boneJaw:1,muscleTemple:.6,muscleJaw:1,muscleNeck:.8,fatCheek:-.8,cheeks:.6,faceWidth:.28,jawWidth:0,boneAngle:.25}
fields.structure=p=>{const r=[0,0,0];for(const k in frame){const v=fields[k](p),w=frame[k]*(k==='faceWidth'?1:lips(p));for(let c=0;c<3;c++)r[c]+=v[c]*w}return r}
const moves=new Set(['jawY','jawZ','jawSize','jawShape','jawRamus'])
const orbital=new Set(['orbitSide','eyeGap','eyeY','eyeZ'])
// Corpulence : des coussins de graisse sous la peau (joues, bajoues, double menton, cou). La peau
// qui se trouve à l'intérieur est poussée jusqu'à leur surface ; os du menton et nez dépassent toujours.
const pads=[[44,236,76,33,37,44],[46,207,58,39,31,46],[0,179,56,58,28,60],[0,150,6,90,76,78]]
const inside=(a,y,z)=>{ // union lisse, négative à l'intérieur
  let e=0;for(const [cx,cy,cz,rx,ry,rz] of pads)e+=Math.exp(-(Math.hypot((a-cx)/rx,(y-cy)/ry,(z-cz)/rz)-1)*Math.min(rx,ry,rz)/4.5)
  return -Math.log(e+1e-9)*4.5
}
// Au-delà de ±1, une mâchoire large entraîne aussi la joue et le cou, au lieu de gonfler seule.
const beyond={
  jawWidth:p=>{const f=(1-.6*p.ear)*step(14,54,p.a);return [p.s*f*(8.5*g((p.y-236)/(p.y>236?38:30),(p.z-58)/50)+5*g((p.y-182)/28,(p.z-40)/46))-p.s*3.5*g((p.a-60)/24,(p.y-212)/22,(p.z-50)/40)*(1-.6*p.ear),0,0]},
  jawAngle:p=>{const w=g((p.a-58)/24,(p.y-214)/24,(p.z-44)/34)*(1-.6*p.ear);return [p.s*3.5*w,-4*w,-w]}
}
const shape={
  fat:p=>{
    const oy=p.y<196?p.y+(196-p.y)*.35:p.y-(p.y-196)*.5,d=[p.a,p.y-oy,p.z-20],l=Math.hypot(...d)||1,u=d.map(v=>v/l)
    let t=0;for(let k=0;k<24&&t<60;k++){const f=inside(p.a+u[0]*t,p.y+u[1]*t,p.z+u[2]*t);if(f>-.05)break;t-=f*.7}
    const w=t/2.5*(1-p.ear),r=out(p,1.6*g((p.a-60)/20,(p.y-262)/26,(p.z-70)/40)+1*step(300,340,p.y))
    return [r[0]+(p.a?p.x/p.a:0)*u[0]*w,r[1]+u[1]*w,r[2]+u[2]*w]
  },
  thin:p=>{
    const k=1-p.ear,neck=band(95,138,176,214,p.y)*k
    const r=out(p,-6.5*g((p.a-44)/14,(p.y-236)/19,(p.z-96)/34)*(1-p.lip)-3.5*g((p.a-64)/12,(p.y-310)/18,(p.z-74)/24)-3*g((p.a-56)/18,(p.y-212)/16,(p.z-60)/40)*k)
    return [r[0]-p.x*.10*neck,r[1]+4*g(p.a/40,(p.y-180)/14,(p.z-80)/34),r[2]-(p.z-5)*.09*neck]
  }
}
// Féminin / masculin : écart moyen appris par GNM (demi-différence), renforcé par les traits qui le portent.
export const genderCoeffs=[.307,.118,.043,-.037,-.17,.086,.043,-.126,-.121,-.101,.072,-.044,.035,-.126,.012,-.028,.107,-.156,.009,.049,-.015,-.08,.1,-.018,.069,.147,.099,-.025,.06,.018,.041,.071,.085,.023,-.131,.003,-.177,-.011,-.176,-.057,.044,-.15,-.032,-.028,-.044,.056,.131,-.127]
const feminine={jawWidth:-.75,jawAngle:-.8,chinWidth:-.45,chinLength:-.3,chinProj:.15,browRidge:-.9,foreSlope:-.45,lipUpper:.4,lipLower:.35,mouthWidth:-.15,cupid:.3,noseWings:-.5,noseBridge:-.45,noseTip:-.4,noseLength:-.35,noseTurn:.45,noseBump:-.3,cheekProj:.35,cheekWidth:-.1,neck:-1.2,eyeSize:.55,browY:.35,philtrum:.15,earSize:-.3}

/** Réglages présentés dans l'atelier : groupe → [clé, nom, étiquette gauche/droite]. */
export const sculptGroups={
  'Charpente':[['structure','Structure osseuse'],['boneArch','Pommette et arcade'],['boneTemple','Tempe et orbite'],['boneJaw','Relief de la mâchoire'],['muscleTemple','Muscle de la tempe'],['muscleJaw','Muscle de la mâchoire'],['muscleNeck','Muscles du cou'],['fatCheek','Graisse de la joue']],
  'Os de la mâchoire':[['jawY','Hauteur'],['jawZ','Avancée'],['jawSize','Taille'],['jawShape','En V ou carrée'],['jawRamus','Descente de l’angle'],['boneAngle','Angle fermé ou ouvert']],
  'Visage':[['faceWidth','Largeur du visage'],['foreHeight','Hauteur du front'],['foreWidth','Largeur du front'],['foreSlope','Front fuyant'],['browRidge','Arcade sourcilière'],['temples','Tempes'],['skullWidth','Largeur du crâne'],['skullBack','Arrière du crâne'],['neck','Largeur du cou']],
  'Yeux : position':[['eyeGap','Écartement'],['eyeY','Hauteur'],['eyeZ','Saillie'],['eyeSize','Taille'],['orbitSide','Épaisseur sur les côtés']],
  'Nez':[['noseLength','Longueur'],['noseProj','Projection'],['noseRoot','Racine'],['noseHeight','Hauteur de l’arête'],['noseBump','Creux / bosse'],['noseBone','Largeur de l’os'],['noseBridge','Largeur de l’arête'],['noseTip','Largeur de la pointe'],['noseBall','Rondeur de la pointe'],['noseTurn','Pointe relevée'],['noseHook','Pointe tombante'],['noseSplit','Pointe fendue'],['noseWings','Largeur des ailes'],['noseThick','Épaisseur des ailes'],['noseFlare','Ailes relevées'],['noseGroove','Sillon des ailes'],['noseHoles','Taille des narines'],['noseSlit','Narines allongées'],['noseColumella','Cloison'],['noseTwist','Déviation']],
  'Bouche':[['mouthWidth','Largeur'],['mouthY','Hauteur'],['mouthZ','Avancée'],['lipUpper','Lèvre supérieure'],['lipLower','Lèvre inférieure'],['lipPillow','Relief des lèvres'],['cupid','Arc de Cupidon'],['lipEdge','Ourlet'],['lipSplit','Sillon central'],['mouthCorner','Coins relevés'],['philtrum','Philtrum'],['mouthTwist','Asymétrie']],
  'Pommettes et joues':[['cheekWidth','Largeur des pommettes'],['cheekProj','Saillie des pommettes'],['cheekY','Hauteur des pommettes'],['cheeks','Joues creuses / rondes']],
  'Mâchoire et menton':[['jawWidth','Largeur de la mâchoire'],['jawAngle','Angle de la mâchoire'],['chinWidth','Largeur du menton'],['chinLength','Longueur du menton'],['chinProj','Avancée du menton'],['chinCleft','Fossette']],
  'Oreilles':[['earSize','Taille'],['earOut','Décollement'],['earY','Hauteur'],['earLobe','Lobe'],['earTip','Pointe']]
}
// La charpente est à part : la photo et les visages générés gardent leur liste, donc leurs résultats.
export const boneKeys=['Charpente','Os de la mâchoire'].flatMap(g=>sculptGroups[g].map(([k])=>k))
export const sculptKeys=[...Object.values(sculptGroups).flat().map(([k])=>k).filter(k=>!boneKeys.includes(k)),'browY','weight','gender','asym']
const nose=(label,v)=>({label,v:{...Object.fromEntries(sculptGroups['Nez'].map(([k])=>[k,0])),...v}})
/** Formes de nez de départ : chacune ne fait que placer les curseurs. */
export const noseShapes={
  droit:nose('Droit',{noseHeight:.5,noseBump:.1,noseTip:-.4,noseBridge:-.3}),
  fin:nose('Fin',{noseBridge:-1.2,noseBone:-1,noseTip:-1.1,noseWings:-1.1,noseThick:-.7,noseHeight:.5,noseHoles:-.4,noseSlit:.8}),
  retrousse:nose('Retroussé',{noseTurn:.9,noseBump:-1,noseLength:-.5,noseHeight:-.3,noseTip:-.3,noseBall:.3}),
  aquilin:nose('Aquilin',{noseBump:1.7,noseHeight:.9,noseHook:.7,noseProj:.7,noseLength:.5,noseBridge:-.4}),
  crochu:nose('Crochu',{noseBump:1.4,noseHook:1.8,noseLength:1.2,noseProj:1.2,noseColumella:.8,noseWings:-.3}),
  grec:nose('Grec',{noseRoot:1.7,noseHeight:1.1,noseBump:.2,noseTip:-.4,noseLength:.4}),
  rond:nose('Rond',{noseBall:1.5,noseTip:1.2,noseLength:-.4,noseHeight:-.4,noseThick:.7,noseWings:.4}),
  large:nose('Large',{noseWings:1.6,noseTip:1.3,noseBridge:1,noseBone:.9,noseHeight:-1,noseRoot:-.8,noseThick:.8,noseHoles:.6}),
  epate:nose('Épaté',{noseWings:1.9,noseProj:-1.4,noseHeight:-1.4,noseRoot:-1,noseBall:.6,noseTip:.8,noseGroove:.8}),
  boxeur:nose('Boxeur',{noseTwist:1.1,noseBump:.9,noseBone:1.3,noseHeight:-.7,noseBridge:1,noseTip:.4})
}
export const browDefaults={browHeight:0,browTilt:0,browArch:0,browGap:0,browLong:0,browThick:1,browHair:1,browMess:1,browLinked:1,browPath:Array(20).fill(0)}
export const sculptDefaults={...Object.fromEntries([...sculptKeys,...boneKeys].map(k=>[k,0])),philtrum:.6,cupid:.5,lipEdge:.7,lipPillow:.9,asym:.7}

/** Prépare l'évaluateur pour un visage. Rend (réglages, cible, articulations) → facteur de rayon du globe. */
export function sculptor(pack){
  const {position,masks,part,quads}=pack.arrays,N=position.length/3,M=masks.length/N,normal=new Float32Array(N*3)
  for(let q=0;q<quads.length;q+=4){
    const [a,b,c,d]=quads.subarray(q,q+4),P=(v,k)=>position[v*3+k],u=[0,1,2].map(k=>P(c,k)-P(a,k)),v=[0,1,2].map(k=>P(d,k)-P(b,k))
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const w of [a,b,c,d])for(let k=0;k<3;k++)normal[w*3+k]+=n[k]
  }
  const J=pack.joints.slice(2,4).map(j=>j.map(x=>x*1e3)),points=[],scaled=[]
  for(let i=0;i<N;i++){
    const [x,y,z]=[0,1,2].map(k=>position[i*3+k]*1e3),n=[0,1,2].map(k=>normal[i*3+k]),l=Math.hypot(...n)||1,j=J[x>0?0:1]
    const dist=Math.hypot(x-j[0],y-j[1],z-j[2]),eye=1-step(24,42,dist)
    if(eye>0)scaled.push([i,x>0?0:1,eye])
    points.push(part[i]?null:{x,y,z,a:Math.abs(x),s:Math.tanh(x/3),n:n.map(v=>v/l),ear:masks[i*M+10]/255,lip:masks[i*M+3]/255,inner:y<250&&z>40&&masks[i*M+4]>127,eye,free:step(19,33,dist)})
  }
  // Moyenne sur le voisinage : arrondit la rencontre entre coussins sans toucher au reste.
  const relax=(v,n)=>{
    for(;n--;){
      const sum=v.map(()=>[0,0,0,0])
      for(let q=0;q<quads.length;q+=4)for(let e=0;e<4;e++){const a=quads[q+e],b=quads[q+(e+1)%4];if(v[a]&&v[b])for(const [i,j] of [[a,b],[b,a]]){for(let k=0;k<3;k++)sum[i][k]+=v[j][k];sum[i][3]++}}
      v=v.map((x,i)=>x&&sum[i][3]?x.map((y,k)=>.5*y+.5*sum[i][k]/sum[i][3]):x)
    }
    return v
  }
  // Aux extrêmes, la peau se plierait sur elle-même. Là où une facette pivote trop, le déplacement s'étale sur ses voisines.
  // Rien ne bouge tant qu'aucune facette n'est serrée. Le bord des lèvres a son propre lissage (blendCorners).
  const skin=[],around=points.map(()=>new Set()),touch=points.map(()=>[])
  for(let q=0;q<quads.length;q+=4){
    const Q=quads.subarray(q,q+4);if(Q.some(v=>!points[v]||points[v].lip>.05))continue
    Q.forEach((v,e)=>{touch[v].push(skin.length);around[v].add(Q[(e+1)%4]).add(Q[(e+3)%4])});skin.push(Q)
  }
  const ring=around.map(v=>[...v]),A=[0,0,0],B=[0,0,0]
  const turn=(m,a,b,c,o)=>{a*=3;b*=3;c*=3;const x=m[b]-m[a],y=m[b+1]-m[a+1],z=m[b+2]-m[a+2],u=m[c]-m[a],v=m[c+1]-m[a+1],w=m[c+2]-m[a+2];o[0]=y*w-z*v;o[1]=z*u-x*w;o[2]=x*v-y*u}
  const tight=(base,m,[a,b,c,d])=>{let k=1;for(const [p,q] of [[b,c],[c,d]]){turn(base,a,p,q,A);turn(m,a,p,q,B);k=Math.min(k,(A[0]*B[0]+A[1]*B[1]+A[2]*B[2])/(Math.hypot(...A)*Math.hypot(...B)||1))}return step(.38,-.05,k)}
  const untangle=(base,m)=>{
    let list=[...skin.keys()].filter(q=>tight(base,m,skin[q])>0);if(!list.length)return
    let zone=new Set(list.flatMap(q=>[...skin[q]]));for(let n=0;n<5;n++)zone=new Set([...zone].flatMap(v=>[v,...ring[v]]))
    list=[...new Set([...zone].flatMap(v=>touch[v]))];zone=[...zone]
    const back=zone.map(v=>[m[v*3],m[v*3+1],m[v*3+2]]),sum=()=>list.reduce((s,q)=>s+tight(base,m,skin[q]),0),first=sum()
    const w=new Float32Array(N),soft=new Float32Array(N),next=new Float32Array(zone.length*3)
    for(let pass=0;pass<110;pass++){
      let any=0;for(const v of zone)w[v]*=.7
      for(const q of list){const t=tight(base,m,skin[q]);if(t>0){any=1;for(const v of skin[q])w[v]=Math.max(w[v],t)}}
      if(!any)break
      for(const v of zone){let k=w[v];for(const u of ring[v])k=Math.max(k,w[u]*.6);soft[v]=k}
      zone.forEach((v,i)=>{const n=ring[v];for(let k=0;k<3;k++){let t=0;for(const u of n)t+=m[u*3+k]-base[u*3+k];const o=m[v*3+k]-base[v*3+k];next[i*3+k]=base[v*3+k]+o+(t/n.length-o)*.7*soft[v]}})
      zone.forEach((v,i)=>{for(let k=0;k<3;k++)m[v*3+k]=next[i*3+k]})
    }
    if(sum()>first)zone.forEach((v,i)=>m.set(back[i],v*3))   // une oreille plaquée pivote en bloc : étaler n'aide pas
  }
  // L'intérieur de la bouche reste sous la peau : quand la joue se creuse, il recule avec elle.
  const lining=points.flatMap((p,i)=>{
    const w=p?step(6,13,Math.hypot(p.a-23,p.y-230,(p.z-118)*.7)):0;if(!w||!p.inner||p.a<18)return []   // la commissure garde sa forme
    const near=points.map((q,j)=>q&&!q.inner&&q.lip<.3&&q.s*p.s>0&&masks[j*M+4]<40?[(q.x-p.x)**2+(q.y-p.y)**2+(q.z-p.z)**2,j]:null).filter(Boolean).sort((a,b)=>a[0]-b[0]).slice(0,6)
    return near.length&&near[0][0]<30**2?[[i,near.map(([d,j])=>[j,1/(d+4)]),w]]:[]
  })
  // Dents et gencives du bas : ce que l'ouverture de la mâchoire entraîne.
  const {shapeIndex,shapeDelta}=pack.arrays,drop=pack.shapes.find(s=>s.name==='jaw_drop'),fall=new Float32Array(N)
  for(let j=drop.o;j<drop.o+drop.n;j++)fall[shapeIndex[j]]=-shapeDelta[j*3+1]*drop.s
  const most=Math.max(...fall),lower=[...fall.keys()].filter(i=>part[i]&&fall[i]>most*.02).map(i=>[i,step(.05,.7,fall[i]/most)])
  // Une joue ne peut pas s'enfoncer plus loin que les dents : le creux s'amortit en approchant de la gencive.
  const hard=[...part.keys()].filter(i=>part[i]===1||part[i]===2),wall=points.flatMap((p,i)=>{
    if(!p||p.inner||p.a<26||p.y<205||p.y>262||p.z<52||p.lip>.05||p.n[0]*p.s<.2)return []
    let room=99;for(const h of hard){const d=[0,1,2].map(k=>(position[i*3+k]-position[h*3+k])*1e3),deep=d[0]*p.n[0]+d[1]*p.n[1]+d[2]*p.n[2];if(deep>0&&deep<room&&d[0]**2+d[1]**2+d[2]**2-deep*deep<20)room=deep}
    return room<40?[[i,Math.max(1,room-3.5)*1e-3]]:[]
  })
  const press=new Float32Array(N),spread=new Float32Array(N)
  let belt=new Set(wall.map(([i])=>i));for(let n=0;n<5;n++)belt=new Set([...belt].flatMap(v=>[v,...ring[v]]));belt=[...belt]
  const halt=(base,m)=>{
    let any=0;press.fill(0)
    for(const [i,room] of wall){
      const n=points[i].n;let d=0;for(let k=0;k<3;k++)d-=(m[i*3+k]-base[i*3+k])*n[k]
      const free=room*.6;if(d>free){any=1;press[i]=d-free-(room-free)*Math.tanh((d-free)/(room-free))}
    }
    if(!any)return
    for(let pass=0;pass<8;pass++){for(const v of belt){let t=0;for(const u of ring[v])t+=press[u];spread[v]=ring[v].length?.4*press[v]+.6*t/ring[v].length:0}for(const v of belt)press[v]=spread[v]}
    for(const v of belt)if(points[v].lip<.5)for(let k=0;k<3;k++)m[v*3+k]+=points[v].n[k]*press[v]*1.2*(1-2*points[v].lip)
  }
  const tuck=(base,m)=>{
    for(const [i,near,free] of lining){
      let sum=0,push=0,poke=0;const n=[0,0,0]
      for(const [j,w] of near){const o=points[j].n;let was=0,is=0;for(let k=0;k<3;k++){was+=(base[j*3+k]-base[i*3+k])*o[k];is+=(m[j*3+k]-m[i*3+k])*o[k];n[k]+=o[k]*w}push+=Math.max(0,Math.min(was,2e-3)-is)*w;poke=Math.max(poke,Math.min(was,0)-is-1.3e-3);sum+=w}
      const l=Math.hypot(...n)||1;push/=sum;push*=Math.max(free,step(1.9e-3,2.8e-3,push));push=Math.max(push,poke);   // près de la commissure, seulement si la joue la rattrape
      if(push>0)for(let k=0;k<3;k++)m[i*3+k]-=n[k]/l*push*1.15
    }
  }
  const cache={}
  const field=k=>cache[k]??=(()=>{
    const f=fields[k]??shape[k]??beyond[k.slice(1)]??fields[k.slice(1)],ids=[],d=[];let values=points.map(p=>p&&((k==='+cheeks')!==p.inner&&/cheeks$/.test(k)||p.inner&&(k==='fat'||k==='thin'||frame[k]&&/^(bone|muscle|fat)/.test(k)||k==='structure')?null:f(p)))
    if(k==='fat')values=relax(values,14)
    points.forEach((p,i)=>{
      const v=values[i];if(!v)return
      const w=orbital.has(k)?1e-3:p.free*1e-3
      if(Math.abs(v[0])+Math.abs(v[1])+Math.abs(v[2])<.004||!w)return
      ids.push(i);d.push(v[0]*w,v[1]*w,v[2]*w)
    })
    return {ids:Uint16Array.from(ids),d:Float32Array.from(d)}
  })()
  return (c,target,joints)=>{
    const base=Float32Array.from(target)
    const total={fat:Math.max(0,c.weight??0),thin:Math.max(0,-(c.weight??0))};let size=c.eyeSize??0
    for(const k in fields)total[k]=c[k]??0
    for(const k in feminine){const v=feminine[k]*(c.gender??0);if(k==='eyeSize')size+=v;else total[k]+=v}
    for(const k in beyond){const v=total[k],e=Math.sign(v)*Math.max(0,Math.abs(v)-1);total['+'+k]=e;total[k]=v-e}
    // Remonter et rétrécir la mâchoire se cumulent : la course s'amortit avant que le menton n'atteigne la lèvre.
    const up=-total.jawY-.75*total.jawSize;if(up>1.1){const k=(1.1+.6*Math.tanh((up-1.1)/.9))/up;for(const q of ['jawY','jawSize'])if(total[q]<0)total[q]*=k}
    total['+cheeks']=total.cheeks<-1?Math.min(0,-2-total.cheeks):total.cheeks   // l'intérieur de la bouche ne ressort pas
    const order=[...Object.keys(total).filter(k=>!moves.has(k)),...moves];let held=false
    for(const k of order){
      if(moves.has(k)&&!held){held=true;halt(base,target)}   // l'os se déplace ensuite, avec les dents
      const v=total[k];if(!v)continue
      const {ids,d}=field(k);for(let i=0;i<ids.length;i++){const o=ids[i]*3;target[o]+=d[i*3]*v;target[o+1]+=d[i*3+1]*v;target[o+2]+=d[i*3+2]*v}
    }
    // Les dents du bas appartiennent à la mandibule : elles reculent avec elle, et ne poussent jamais les lèvres.
    const {jawY=0,jawZ=0,jawSize=0,jawShape=0}=total,dy=Math.max(0,-3.6*jawY-3*jawSize)*1e-3,dz=Math.min(0,5*jawZ+3.7*jawSize)*1e-3
    if(dy||dz||jawSize<0||jawShape<0)for(const [i,w] of lower){
      const z=position[i*3+2]*1e3,dx=Math.min(0,.1*jawSize+.19*jawShape*g((z-114)/36))
      target[i*3]+=position[i*3]*dx*w;target[i*3+1]+=dy*w;target[i*3+2]+=dz*w
    }
    untangle(base,target);tuck(base,target)
    for(const e of [0,1]){joints[2+e][0]+=(e?-1:1)*3.4e-3*total.eyeGap;joints[2+e][1]+=4e-3*total.eyeY;joints[2+e][2]+=3.5e-3*total.eyeZ}
    const k=Math.max(-.16,Math.min(.22,size*.07))
    if(k)for(const [i,e,w] of scaled)for(let q=0;q<3;q++)target[i*3+q]+=(target[i*3+q]-joints[2+e][q])*k*w
    return 1+k
  }
}
