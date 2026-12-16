const byId = id => document.getElementById(id)
const layout = document.querySelector('.layout')
const area = byId('center')
const mobile = matchMedia('(max-width: 930px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// Use a continuous transparent render surface. Only move the optical centre, so
// both renderers and the brush projection agree when the tool panels are open.
export const frame = {
  cx: 0, cy: 0, pixels: 0, scale: 1, offsetX: 0, offsetY: 0,
  project(matrix) {
    matrix[0] *= this.scale
    matrix[5] *= this.scale
    matrix[8] = this.offsetX
    matrix[9] = this.offsetY
  }
}
function measure() {
  const bounds = area.getBoundingClientRect()
  const {width, height} = byId('view').getBoundingClientRect()
  if (!width || !height) return
  const top = document.querySelector('.top-stack').getBoundingClientRect().bottom
  const bottom = document.querySelector('.dock').getBoundingClientRect().top
  const space = Math.max(90, bottom - top)
  frame.cx = bounds.left + bounds.width / 2
  frame.cy = top + space * .5
  frame.offsetX = 1 - 2 * frame.cx / width
  frame.offsetY = 2 * frame.cy / height - 1
  frame.pixels = Math.min(space * .86, bounds.width * .83)
  frame.scale = Math.min(space * 1.32, bounds.width * 1.16) / height
  frame.refresh?.()
}
const observer = new ResizeObserver(measure)
for (const el of [area, byId('view'), document.querySelector('.top-stack'), document.querySelector('.dock')]) observer.observe(el)
measure()

function drawer(which) {
  document.body.dataset.drawer = which
  byId('showAssets').setAttribute('aria-expanded', String(which === 'assets'))
  byId('showControls').setAttribute('aria-expanded', String(which === 'controls'))
  byId('scrim').hidden = !which
  if (which) byId(which).querySelector('.drawer-close').focus({preventScroll:true})
}
byId('showAssets').onclick = () => drawer('assets')
byId('showControls').onclick = () => drawer('controls')
byId('scrim').onclick = () => drawer('')
document.querySelectorAll('.drawer-close').forEach(b => b.onclick = () => drawer(''))
mobile.addEventListener('change', () => drawer(''))
export function selectPreview() {
  drawer('')
  byId('solve').disabled = true
}
export function toggleStage() {
  drawer('')
  const full = layout.classList.toggle('full')
  const el = byId('expand')
  el.title = full ? '显示面板' : '展开预览'
  el.setAttribute('aria-label', el.title)
  el.setAttribute('aria-pressed', String(full))
  measure()
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
  if (document.body.dataset.drawer) drawer('')
  else if (layout.classList.contains('full')) toggleStage()
})

const button = byId('solve')
const meter = byId('meter')
const stages = ['扫描发块', '追踪流向', '生成引导线', '聚束与细化', '准备发丝预览']
export function syncStage(ready, solving, result, count) {
  if (!ready || solving || result) byId('status').removeAttribute('title')
  document.body.dataset.phase = solving ? 'solving' : result ? 'result' : ready ? 'preview' : 'loading'
  button.disabled = !ready
  const label = solving ? '取消解算' : result ? '重新生成' : '生成毛发'
  byId('solveLabel').textContent = label
  byId('targetStrands').textContent = count.toLocaleString('en-US') + ' 根'
  button.setAttribute('aria-label', label)
  button.title = solving ? '取消当前解算' : result ? '按当前参数重新生成，将覆盖已梳理的曲线' : '按当前参数生成毛发'
  meter.hidden = !solving
}
export function progress(renderer, ratio) {
  const stage = [.18, .4, .68, .86, 1.01].findIndex(v => v > ratio)
  const active = ratio > 0 && ratio < 1
  renderer?.setSolveVisual?.(active, stage + 1, ratio)
  meter.hidden = !active
  if (active) {
    meter.firstElementChild.textContent = (stage+1) + ' / 5　' + stages[stage]
    meter.lastElementChild.textContent = '预估 ' + Math.floor(ratio * 100) + '%'
    meter.style.setProperty('--p', ratio * 100 + '%')
  } else if (ratio === 1) burst(frame.cx, frame.cy, 34)
}

// Stars share the page background, underneath the transparent GPU / 2D canvas.
const sky = byId('stars')
const context = sky.getContext('2d')
const enabled = byId('spark')
const pointer = {x:-500, y:-500}
let w, h, points = [], sparks = [], last = -100, request = 0
const rand = Math.random
function resizeSky() {
  w = sky.clientWidth
  h = sky.clientHeight
  const ratio = Math.min(devicePixelRatio, 1.25, Math.sqrt(1900000 / Math.max(1,w*h)))
  sky.width = Math.round(w*ratio)
  sky.height = Math.round(h*ratio)
  context.setTransform(ratio,0,0,ratio,0,0)
  const n = Math.max(72, Math.min(640, Math.round(w*h/6200)))
  while (points.length < n) {
    const f = rand()
    points.push({x:rand(),y:rand(),a:rand()*6.28,r:f<.6 ? .6+rand()*.85 : 1.7+rand()**2*3.4, bright:rand()>.22})
  }
  points.length = n
  refreshSky()
}
function star(x,y,r,opacity,white) {
  const c = context
  c.globalAlpha = Math.min(1, opacity)
  c.fillStyle = white ? '#ffffff' : '#8292ae'
  c.beginPath()
  if (r < 1.6) c.arc(x,y,r,0,Math.PI*2)
  else {
    c.moveTo(x,y-r*1.36)
    c.quadraticCurveTo(x+r*.08,y+r*-.09,x+r,y)
    c.quadraticCurveTo(x+r*.08,y+r*.09,x,y+r*1.36)
    c.quadraticCurveTo(x-r*.08,y+r*.09,x-r,y)
    c.quadraticCurveTo(x-r*.08,y-r*.09,x,y-r*1.36)
  }
  c.fill()
}
function renderSky(now) {
  request = 0
  if (document.hidden || !enabled.checked) return
  if (!reduced.matches) request = requestAnimationFrame(renderSky)
  if (now-last < (sparks.length ? 32 : 50)) return
  last = now
  context.clearRect(0,0,w,h)
  const t = reduced.matches ? 0 : now/1000
  for (const s of points) {
    const x=s.x*w+5*Math.sin(s.a+t*.33), y=s.y*h+7*Math.cos(s.a+t*.26)
    const dx=x-pointer.x, dy=y-pointer.y, dist=Math.hypot(dx,dy)||1
    const near = reduced.matches ? 0 : Math.max(0,1-dist/135)
    const pulse=.59+.31*Math.sin(1.5*t+s.a*4)
    star(x+dx/dist*near*35,y+dy/dist*near*35,s.r*(.84+.32*pulse+near*.6),pulse+.48*near,s.bright||near>.1)
  }
  sparks = sparks.filter(p => {
    const age = (now-p.start)/720
    if (age>=1) return false
    const ease=age*(2-age)
    star(p.x+p.vx*ease,p.y+p.vy*ease,4*(1-age),1-age,true)
    return true
  })
}
function refreshSky() {
  cancelAnimationFrame(request)
  last=-100
  context.clearRect(0,0,w,h)
  sparks=[]
  if (enabled.checked && !document.hidden) request=requestAnimationFrame(renderSky)
}
function burst(x,y,n) {
  if (reduced.matches || !enabled.checked) return
  for(let i=0;i<n;i++) {
    const a=rand()*Math.PI*2, speed=30+rand()*105
    sparks.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,start:performance.now()})
  }
}
document.addEventListener('pointermove', e=>{pointer.x=e.clientX;pointer.y=e.clientY},{passive:true})
document.addEventListener('pointerleave', ()=>{pointer.x=pointer.y=-500})
byId('view').addEventListener('pointerdown', e=>burst(e.clientX,e.clientY,14))
document.addEventListener('visibilitychange',refreshSky)
enabled.addEventListener('change',refreshSky)
byId('defaults').addEventListener('click',()=>queueMicrotask(refreshSky))
reduced.addEventListener('change',refreshSky)
new ResizeObserver(resizeSky).observe(sky)
resizeSky()
document.addEventListener('click',event=>{
  const target=event.target.closest('button,summary')
  if(!target || reduced.matches || target===button || !event.detail || target.closest('dialog'))return
  const ring=document.createElement('i')
  ring.className='ripple'
  ring.style.left=event.clientX+'px'
  ring.style.top=event.clientY+'px'
  document.body.append(ring)
  setTimeout(()=>ring.remove(),530)
})
