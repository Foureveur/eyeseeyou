import {skullKeys,choices} from '../src/config.js'
import {base,userMesh} from '../src/cranial.js'

// Keep the attribution with each contributor, including transferred relief.
// Never copy arbitrary imported comments, file names or private database IDs.
const scan=sex=>`# Visible Human ${sex}, Visible Human Project, National Library of Medicine.
# BoneHub segmentation by Seyed Hamidreza Alavi and Malte Asseln (2026).
# Visible Human 3D Models https://doi.org/10.57967/hf/10464
# https://huggingface.co/datasets/BoneHub/visible-human-3d-models
# CT registration by the University of Denver, T. E. Andreassen, D. R. Hume,
# L. D. Hamilton et al. (2023) https://doi.org/10.1038/s41597-022-01905-2
# Creative Commons Attribution 4.0 International (CC BY 4.0)
# https://creativecommons.org/licenses/by/4.0/
# Partiqle Studio recentered, reoriented, decimated and quantized the mesh.
`
const credits={
  female:scan('Female'),
  male:scan('Male'),
  neanderthal:`# Homo neanderthalensis skull (cast), La Ferrassie 1. Resin replica, MGUV 22814.
# Jose A. Villena, Museo [UV] Historia Natural, Universitat de València, 2019.
# https://sketchfab.com/3d-models/homo-neanderthalensis-skull-cast-a1ffe02b7e2f42ff972953484f3212d3
# Via Objaverse, Allen Institute for AI. https://huggingface.co/datasets/allenai/objaverse
# Creative Commons Attribution 4.0 International (CC BY 4.0). https://creativecommons.org/licenses/by/4.0/
# Partiqle Studio removed textures, merged vertices, aligned, scaled, simplified and quantized the mesh.
# Artistic scale in mm. No mandible. No endorsement by the authors.
`,
  erectus:`# Homo erectus skull (recreation). Ceramic reconstruction, MGUV 22821.
# Jose Luis Herrainz, Museo [UV] Historia Natural, Universitat de València, 2019.
# https://sketchfab.com/3d-models/homo-erectus-skull-recreation-809bc537e5a648c9bc355f4b1541578d
# Via Objaverse, Allen Institute for AI. https://huggingface.co/datasets/allenai/objaverse
# Creative Commons Attribution 4.0 International (CC BY 4.0). https://creativecommons.org/licenses/by/4.0/
# Partiqle Studio removed textures, merged vertices, aligned, scaled and quantized the mesh.
# Artistic scale in mm. No mandible. No endorsement by the authors.
`
}
function publicId(id){
  if(Object.hasOwn(credits,id))return id
  if(typeof id==='string'&&id.startsWith('local-'))return 'local'
  throw Error('Source inconnue. Vérifie la base et le donneur.')
}
const donor=(params,id)=>params?.boneBlend>0&&params.donorId!==id?params.donorId:null

function header(params,id,inherited){
  const selected=publicId(id),from=donor(params,id)
  const distance=params?.distance??base(id).distance
  if(!Number.isFinite(distance)||distance<1||distance>180)throw Error('Écart des yeux invalide.')
  const borrowed=from?publicId(from):null
  const lines=['# EyeSeeYou / Partiqle Studio\n',
    '# Units in mm. +X right, +Y up, +Z toward the frontal camera.\n',
    '# Visual study only. No clinical validation or endorsement by the authors.\n',
    '# baseId='+selected+'\n','# distance='+distance+'\n']
  if(params===null){
    lines.push(selected==='local'?'# Local import. Registered mesh without further deformation.\n':
      '# Source morphology. Registered proportions retained.\n')
  }else{
    lines.push('# Custom morphology. Artistic parameters applied by EyeSeeYou.\n')
    for(const key of skullKeys){
      if(key!=='distance'&&Number.isFinite(params[key]))lines.push('# '+key+'='+params[key]+'\n')
    }
    if(borrowed){
      if(!Object.hasOwn(choices.boneZone,params.boneZone)||!Number.isFinite(params.boneBlend))
        throw Error('Réglage d’hybridation invalide.')
      lines.push('# Relief transferred from donor field to base geometry.\n',
        '# donorId='+borrowed+'\n','# boneZone='+params.boneZone+'\n','# boneBlend='+params.boneBlend+'\n')
    }
  }
  if(selected==='local'||borrowed==='local'){
    lines.push('# Local import. Orientation, scale and eye registration set by the user.\n',
      '# Verify original permissions and retain any additional credits before redistribution.\n',
      '# Licenses below cover only the identified sources. No license granted for user imports.\n')
  }
  for(const key of new Set([selected,borrowed,...inherited])){
    if(Object.hasOwn(credits,key))lines.push('# sourceCredit='+key+'\n',credits[key])
  }
  return lines
}

export function makeOBJ(geometry,params=null,id=params?.baseId??'female',inherited=[]){
  const [xyz,indices,,jawStart]=geometry
  if(!(xyz instanceof Float32Array)||xyz.length%3||!(indices instanceof Uint32Array)||indices.length%3||
    !Number.isInteger(jawStart)||jawStart%3||jawStart<0||jawStart>indices.length)
    throw TypeError('Maillage ou séparation de la mandibule invalide')

  const parts=header(params,id,inherited)

  // Batch lines to limit transient allocations on mobile. Preserve the float
  // values and winding, changing only the zero-based indices to OBJ's base 1.
  const lines=[]
  function flush(){
    parts.push(lines.join(''))
    lines.length=0
  }
  const vertices=xyz.length/3
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2]
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))
      throw RangeError('Coordonnée de sommet non finie')
    lines.push('v '+x+' '+y+' '+z+'\n')
    if(lines.length===4096)flush()
  }
  function group(name,start,end){
    lines.push('g '+name+'\n')
    for(let i=start;i<end;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2]
      if(a>=vertices||b>=vertices||c>=vertices)throw RangeError('Indice de sommet invalide')
      lines.push('f '+(a+1)+' '+(b+1)+' '+(c+1)+'\n')
      if(lines.length>=4096)flush()
    }
  }
  group('skull_maxilla',0,jawStart)
  if(jawStart<indices.length)group('mandible',jawStart,indices.length)
  flush()
  return new Blob(parts,{type:'model/obj'})
}

export async function exportOBJ(geometry,params=null,id=params?.baseId??'female'){
  const inherited=[]
  for(const key of [id,donor(params,id)]){
    if(key?.startsWith('local-')){
      const mesh=await userMesh(key)
      if(mesh.sourceCredits)inherited.push(...mesh.sourceCredits)
    }
  }
  const link=document.createElement('a')
  const prefix=id.startsWith('local-')?'eyeseeyou-crane-local-':'eyeseeyou-crane-'
  link.download=prefix+(params===null?'source.obj':'personnalise.obj')
  const url=URL.createObjectURL(makeOBJ(geometry,params,id,inherited))
  link.href=url
  document.body.append(link)
  try{link.click()}
  finally{
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
}
