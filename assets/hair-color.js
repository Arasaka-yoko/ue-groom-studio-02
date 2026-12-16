// Presets share a three-stop linear gradient across the mesh, hair, and optional ABC colours.
// The original texture, curve attributes and the user's custom stops remain untouched.
const el = id => document.getElementById(id)
const presets = [
  ['曜石黑','#10101a','#272734','#514f5c'],
  ['深棕','#1e1715','#38281f','#704b31'],
  ['枫糖红','#631f25','#b64b37','#f2a15d'],
  ['香槟金','#866333','#c7a26a','#f2d69e'],
  ['月光银','#767689','#c4c9d9','#fcfaff'],
  ['樱花粉','#934b72','#ec94ae','#ffddda'],
  ['紫藤','#49316f','#9a76d5','#dbcbff'],
  ['宝石蓝','#182857','#3252a4','#82c7fc'],
  ['青瓷','#143841','#288c8f','#97e4cd']
]
const linear = hex => hex.slice(1).match(/../g).map(v=>(parseInt(v,16)/255)**2.2)
const colors = new Map(presets.map(([key,...stops])=>[key,stops.map(linear)]))
const buttons=new Map()
let shade,original,custom,lastName
function choose(key) {
  shade.value=key
  shade.dispatchEvent(new Event('change',{bubbles:true}))
}
export function setupDye() {
  shade=el('shade')
  original=shade.options[0].value
  custom=shade.options[3].value
  const row=el('swatches')
  for(const [key,a,b,c] of presets) {
    if(!Array.from(shade.options).some(item=>item.value===key)) shade.add(new Option(key,key))
    const btn=document.createElement('button')
    btn.type='button'
    btn.title=key
    btn.setAttribute('aria-label',key)
    btn.style.backgroundImage='linear-gradient(132deg,'+a+' 2%,'+b+' 43%,'+c+' 78%,'+b+' 115%)'
    btn.onclick=()=>choose(key)
    row.append(btn)
    buttons.set(key,btn)
  }
  const picker=document.createElement('input')
  picker.type='color'
  picker.id='pickDye'
  picker.title='自选发色'
  picker.setAttribute('aria-label',picker.title)
  picker.value=el('midCol').value
  picker.oninput=()=>{
    const col=picker.value.slice(1).match(/../g).map(s=>parseInt(s,16))
    const tint=(f,add=0)=>'#'+col.map(v=>Math.min(255,Math.round(v*f+add)).toString(16).padStart(2,'0')).join('')
    el('rootCol').value=tint(.64)
    el('midCol').value=picker.value
    el('tipCol').value=tint(.77,59)
    choose(custom)
  }
  row.append(picker)
  el('dyeReset').onclick=()=>choose(original)
  updateDye()
}
export function updateDye() {
  const name=shade.value
  if(name!==lastName){
    lastName=name
    for (const [key,btn] of buttons) btn.setAttribute('aria-pressed',String(key===name))
    el('dyeName').textContent=name
    el('dyeReset').disabled=name===original
    el('pickDye')?.classList.toggle('chosen',name===custom)
  }
  el('colors').hidden=name!==custom
  const [rootColor,midColor,tipColor]=colors.get(name)||['rootCol','midCol','tipCol'].map(k=>linear(el(k).value))
  return {mode:name===original?0:3,rootColor,midColor,tipColor}
}
// Draw source colour in the 2D fallback without changing its geometry.
export function meshTint(s,t,light) {
  const a=t<.5?s.rootColor:s.midColor,b=t<.5?s.midColor:s.tipColor
  const w=Math.max(0,Math.min(1,t*2-(t<.5?0:1)))
  return 'rgb('+a.map((v,i)=>Math.round(255*(v+(b[i]-v)*w)**(1/2.2)*(light/79))).join(' ')+')'
}
export function dyeForExport(g,style,enabled){
  if (!enabled || !style.mode) return g
  const copy={...g}
  for (const type of ['guide','render']){
    const offsets=g[type+'Offsets'], rgba=g[type+'Color']?.slice()
    if(!offsets||!rgba)continue
    for(let i=0;i+1<offsets.length;i++){
      const from=offsets[i],to=offsets[i+1]
      for(let j=from;j<to;j++){
        const t=2*(j-from)/Math.max(1,to-from-1)
        const a=t<1?style.rootColor:style.midColor,b=t<1?style.midColor:style.tipColor
        for(let k=0;k<3;k++) rgba[j*4+k]=a[k]+(b[k]-a[k])*(t<1?t:t-1)
      }
    }
    copy[type+'Color']=rgba
  }
  return copy
}
