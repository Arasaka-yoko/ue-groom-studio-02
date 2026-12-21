import {decodeDisplay} from './quick-mesh.js'

// Decoded byte lengths, since Pages may apply HTTP compression on top of GLB.
const sizes = {"h35_ex01":[641294,17773160],"h35_ex02":[639945,18685576],"h35_ex03":[626163,17748388],"h35_ex04":[640454,18342508],"h35_ex05":[617127,18545276],"h35_ex06":[575310,16259684],"h35_ex07":[563698,16886720],"h35_ex08":[707632,19432132],"h35_ex09":[634622,18031324],"h35_ex10":[661597,19457452],"h35_ex11":[678789,19804396],"h35_ex12":[663597,18393556],"atelier_01":[661145,21493788],"atelier_02":[576604,20506604],"atelier_03":[689609,22624956]}
const decoded = new Map()
export const draftMesh = mesh => decoded.get(mesh?.studioStyle) || mesh
const get = id => document.getElementById(id)
let selection,upgrade

function timeout(promise,ms) {
  let timer
  const limit = new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('读取超时')),ms)})
  return Promise.race([promise,limit]).finally(()=>clearTimeout(timer))
}
async function transfer(path,expected,signal,notify,again) {
  const request = new AbortController()
  const abort = () => request.abort()
  signal.throwIfAborted()
  signal.addEventListener('abort',abort,{once:true})
  try {
    const response = await timeout(fetch(path,{signal:request.signal,priority:'high',cache:again?'reload':'default'}),15000)
    if (!response.ok) throw Error('HTTP '+response.status)
    const reader = response.body.getReader()
    const bytes = new Uint8Array(expected)
    let offset = 0, last = -1
    for (;;) {
      const {done,value} = await timeout(reader.read(),15000)
      if (done) break
      bytes.set(value,offset)
      offset += value.length
      const pct = Math.floor(offset*100/expected)
      if (pct!==last) notify(last=pct)
    }
    if (offset!==expected) throw Error('模型下载不完整')
    return bytes.buffer
  } finally {
    signal.removeEventListener('abort',abort)
    abort()
  }
}

async function load(id,full,signal,notify,parse) {
  if (!Object.hasOwn(sizes,id)) throw Error('没有找到该发型')
  const path = full ? './styles/'+id+'.glb' : './quick/'+id+'.bin'
  const size = sizes[id][full?1:0]
  const key = new URL(path+'?mesh=v1-'+size,document.baseURI).href
  let cache, data
  try {
    cache = await timeout(caches.open('groom-02-mesh-v1'),750)
    const hit = await timeout(cache.match(key),750)
    if (hit) data = await timeout(hit.arrayBuffer(),2000)
  } catch { /* Private browsing and low storage must not prevent loading. */ }
  const cached = data?.byteLength===size
  if (!cached) {
    try { data = await transfer(path,size,signal,notify,false) }
    catch {
      signal.throwIfAborted()
      notify('重试中')
      data = await transfer(path,size,signal,notify,true)
    }
  }
  signal.throwIfAborted()
  notify('解析中')
  try {
    const mesh = await timeout(parse(data),full?60000:12000)
    signal.throwIfAborted()
    if (!cached && cache) cache.put(key,new Response(data)).catch(()=>{})
    return mesh
  } catch (e) {
    if (!signal.aborted && cached) cache.delete(key).catch(()=>{})
    throw e
  }
}

export function cancelDetail() {
  upgrade?.abort()
  upgrade = null
}
export function endSelection() {
  selection?.abort()
  selection = null
  get('modelLoad').hidden = true
  get('retryModel').onclick = null
  get('detailMesh').hidden = true
  cancelDetail()
}
export async function chooseModel(id,decoder,retry) {
  if (decoded.has(id)) return decoded.get(id)
  const {signal} = selection = new AbortController()
  const retryButton = get('retryModel')
  const card = get('modelLoad')
  const title = get('status')
  const caption = get('modelCaption')
  const bar = get('modelBar')
  card.hidden = false
  retryButton.hidden = true
  const image = get('modelThumb')
  image.hidden = false
  image.onerror = ()=>{image.hidden=true}
  image.src = './quick/'+id+'.webp'
  function update(p) {
    if (signal.aborted) return
    const amount = typeof p==='number' ? p+'%' : p
    bar.style.width = typeof p==='number' ? amount : p==='解析中' ? '100%' : '0%'
    title.textContent = '载入 '+amount
    caption.textContent = '加载三维模型 · '+amount
  }
  update(0)
  try {
    const mesh = await load(id,false,signal,update,bytes=>decodeDisplay(bytes,decoder,id))
    signal.throwIfAborted()
    decoded.set(id,mesh)
    if (decoded.size>5) decoded.delete(decoded.keys().next().value)
    card.hidden = true
    return mesh
  } catch(e) {
    signal.throwIfAborted()
    bar.style.width = '0%'
    caption.textContent = '模型加载失败，请检查网络后重试'
    retryButton.hidden = false
    retryButton.onclick = retry
    throw e
  }
}
export async function loadDetail(source,parse) {
  const id=source.quickStyle
  const {signal} = upgrade = new AbortController()
  const meter = get('meter')
  function update(p) {
    if(signal.aborted)return
    const label = typeof p==='number'? p+'%' : p
    get('status').textContent = '原模 '+label
    meter.hidden = false
    meter.firstElementChild.textContent = '载入高清原模'
    meter.lastElementChild.textContent = label
    meter.style.setProperty('--p',typeof p==='number'?label:p==='解析中'?'100%':'0%')
  }
  update(0)
  try {
    const mesh = await load(id,true,signal,update,buf=>parse(buf,id+'.glb',false))
    signal.throwIfAborted()
    mesh.studioStyle = id
    return mesh
  } catch(e) {
    if (!signal.aborted) throw e
  }
}

