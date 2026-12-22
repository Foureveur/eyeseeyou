// French visual speech sketch. Durations and poses are artistic estimates.
// UTF-16 offsets match SpeechSynthesisEvent.charIndex. The host can retime
// each word independently, seek or slow down without any solver history.
function lips(jawOpen,mouthOpen,part,spread,advance,round,extra={}){
  return {jawOpen,mouthOpen,part,cornerLX:-spread,cornerRX:spread,
    lipAdvance:advance,lipFunnel:round,lipUpperZ:.35*round,lipLowerZ:.48*round,
    lipUpperL:-.86*round,lipUpperR:-.86*round,lipLowerL:.86*round,lipLowerR:.86*round,
    rollUpper:-.18*round,rollLower:-.24*round,...extra}
}
const shapes={
  A:lips(.46,.69,.34,.62,0,0,{lipUpperY:.52,lipLowerY:-.65,lipRelease:.77}),
  É:lips(.16,.33,.13,1.58,0,0,{lipUpperY:.55,lipRelease:.32}),
  E:lips(.14,.26,.12,-.96,1.32,.42),
  I:lips(.06,.21,.08,2.46,0,0,{lipUpperY:.83,lipUpperL:.57,lipUpperR:.57}),
  O:lips(.31,.53,.23,-2.14,2.75,.84),
  OU:lips(.115,.24,.065,-2.94,3.8,.96),
  U:lips(.058,.18,.05,-2.44,3.4,.84,{lipUpperY:.4}),
  'M/P/B':lips(0,0,0,-.14,.28,0,{lipSeal:.83,rollLower:.15,rollUpper:.12,chinLift:.15}),
  'F/V':lips(0,.034,0,.53,0,0,{lipBite:.96,rollLower:.18,lipUpperY:.32}),
  CH:lips(.05,.15,.035,-1.69,1.92,.55),
  S:lips(.032,.16,.045,1.1,0,0,{lipUpperY:.44}),
  L:lips(.125,.22,.07,.45,0,0,{tongueLift:.51,tongueReach:.32}),
  T:lips(.06,.15,.04,.3,0,0,{tongueLift:.31}),
  R:lips(.16,.22,.085,-.18,.24,.08),
  K:lips(.14,.23,.09,.04,0,0)
}
const channels=[...new Set(Object.values(shapes).flatMap(Object.keys))]
const rest=Object.fromEntries(channels.map(k=>[k,0]))
const vowels=new Set(['A','É','E','I','O','U','OU'])
const vowel='aàâäeéèêëiîïoôöuùûüyœ'
const simple={a:'A',e:'E',i:'I',y:'I',o:'O',u:'U',b:'M/P/B',p:'M/P/B',m:'M/P/B',
  f:'F/V',v:'F/V',s:'S',z:'S',x:'S',j:'CH',r:'R',l:'L',t:'T',d:'T',n:'T',c:'K',k:'K',q:'K',g:'K',w:'OU'}
const pairs={au:'O',ou:'OU',eu:'E','œu':'E',ai:'É',ei:'É',oi:'OU A',ph:'F/V',ch:'CH',qu:'K',gn:'T'}
function readWord(text){
  let s=text.normalize('NFC').toLowerCase().replace(/['’]/g,'')
  if(s==='est'||s==='et'||s==='es')return ['É']
  if(s==='un'||s==='une')return s==='un'?['E']:['U','T']
  if(s==='ou'||s==='où')return ['OU']
  if(s==='oui')return ['OU','I']
  if(s.length>1)s=s.replace(/(?:e[rz]|ai[ts]|aient)$/,'é')
    .replace(/([aàâeéèêiouy])[stxd]$/,'$1').replace(/([aàâeéèêiouy]n)[ts]$/,'$1')
    .replace(/([bcdfghjklmnpqrstvwxz])es?$/,(all,c,i)=>i>0?c:all)

  const out=[]
  for(let i=0;i<s.length;i++){
    const c=s[i],next=s[i+1],pair=s.slice(i,i+2)
    if(s.startsWith('eau',i)){out.push('O');i+=2;continue}
    if(c===s[i-1]&&!vowel.includes(c))continue
    const two=pairs[pair]
    if(two){out.push(...two.split(' '));i++;continue}
    if(vowel.includes(c)&&/[nm]/.test(next??'')&&!vowel.includes(s[i+2]??'!')&&s[i+2]!==next){
      out.push(c==='o'?'O':c==='i'||c==='y'?'É':c==='u'?'E':'A')
      i++;continue
    }
    if(/[éèêë]/.test(c)){out.push('É');continue}
    if(c==='ç'||(c==='c'&&/[eiéèêy]/.test(next??''))){out.push('S');continue}
    if(c==='g'&&/[eiéèêy]/.test(next??'')){out.push('CH');continue}
    const viseme=simple[c.normalize('NFD')[0]]
    if(viseme)out.push(viseme)
  }
  return out.length?out:['E']
}
const smooth=x=>x*x*(3-2*x)
export function score(text,rate=1){
  const words=[],keys=[]
  const speed=Number.isFinite(rate)?Math.max(.15,Math.min(4,rate)):1
  const add=(at,viseme='')=>keys.push({at:at/speed,viseme,pose:shapes[viseme]??rest})
  const line=String(text??'')
  let clock=0,last=0
  add(0)
  for(const token of line.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu)){
    const index=token.index,word=token[0]
    const punctuation=line.slice(last,index)
    if(words.length&&/[,.!?:;…\n]/.test(punctuation)){
      const pause=/[.!?…\n]/.test(punctuation) ? .32 : .17
      add(clock+.069)
      clock+=pause
      add(clock-.056)
    }
    const start=clock,phones=readWord(word)
    for(const [i,viseme] of phones.entries()){
      const seal=viseme==='M/P/B',bite=viseme==='F/V'
      const span=(vowels.has(viseme) ? .105 : seal ? .083 : bite ? .089 : .061)
        +(i===phones.length-1 ? .026 : 0)+(phones.length===1 ? .051 : 0)
      add(clock+span*(seal ? .29 : bite ? .39 : .49),viseme)
      if(seal||bite)add(clock+span*.73,viseme)
      clock+=span
    }
    words.push({start:start/speed,end:clock/speed,index,text:word})
    last=index+word.length
  }
  const duration=words.length?(clock+.09)/speed:0
  if(words.length)add(clock+.09)
  function sample(t){
    if(!(t>=0&&t<duration))return {word:-1,viseme:'',pose:{...rest}}
    let lo=0,hi=keys.length-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(keys[mid].at<=t)lo=mid
      else hi=mid
    }
    const a=keys[lo],b=keys[hi],u=(t-a.at)/(b.at-a.at)
    const phase=smooth(u)
    // Lip rounding anticipates a vowel, while closure still holds at
    // both contacts. No lookahead past a bilabial stop or a pause.
    const forward=smooth(u+.28*u*(1-u))
    const pose={}
    for(const k of channels){
      const x=a.pose[k]??0,y=b.pose[k]??0
      const lead=(k==='lipAdvance'||k==='lipFunnel'||k==='lipUpperZ')&&y>x
      pose[k]=x+(y-x)*(lead?forward:phase)
    }
    lo=0;hi=words.length
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(words[mid].start<=t)lo=mid
      else hi=mid
    }
    const word=t<words[lo].end?lo:-1
    return {word,viseme:(u<.5?a:b).viseme,pose}
  }
  return {words,duration,sample}
}
