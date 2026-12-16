// Drafts live outside the editable, exportable groom. Only the full solve
// button can create a new final result. A draft is valid for one mesh + head.
const toggle = document.getElementById('livePreview')
const pool = 2800
const displayFraction = count => Math.min(1, Math.sqrt(count / 64000))
const geometryKey = p => [p.frontAxis,p.partingMode,p.pointsPerCurve,p.flowPrecision,p.volumeLoft].join('/')
const title = document.getElementById('status')
const number = new Intl.NumberFormat('en-US')

export function pixelRatio(canvas, maximum) {
  const dpr = window.devicePixelRatio || 1
  if (document.body.dataset.phase === 'result') return Math.min(dpr, maximum)
  return Math.min(dpr, 1.35, Math.sqrt(1850000 / Math.max(1,canvas.clientWidth * canvas.clientHeight)))
}

export function createDraft(api) {
  let cache, current, worker, running, debounce, release, frame, serial = 0
  let movingUntil = 0
  // Selecting a source is inspection only. An edit or explicit toggle arms a draft.
  let armed = false
  let dragging = false, refreshOnRelease = false
  document.addEventListener('pointerdown', event => {
    dragging = event.target.matches('input[type="range"]')
  }, true)
  function endDrag() {
    dragging = false
    if (refreshOnRelease) {
      refreshOnRelease = false
      clearTimeout(debounce)
      debounce = setTimeout(refresh, 140)
    }
  }
  for (const name of ['pointerup','pointercancel','blur']) window.addEventListener(name,endDrag)
  const available = () => armed && api.mesh() && api.idle() && toggle.checked
  const sameSource = entry => entry && entry.mesh === api.mesh() && entry.head === api.head()
  function status(text) {
    if (title.textContent !== text) title.textContent = text
  }
  function describe() {
    if (!current) return
    const n = Math.round(current.groom.renderCount * displayFraction(api.params().strandCount) * api.coverage())
    status('预览约 ' + number.format(n) + ' 根')
  }
  function stop() {
    clearTimeout(release)
    worker?.terminate()
    worker = running = null
  }
  function reset() {
    armed = false
    title.title = '旋转、缩放或换色查看完整模型。调整生成参数后开始发丝预览。'
    clearTimeout(debounce)
    cancelAnimationFrame(frame)
    frame = debounce = 0
    refreshOnRelease = false
    stop()
    if (current) api.clear()
    current = null
    if (!sameSource(cache)) cache = null
    movingUntil = 0
  }
  function show(entry) {
    current = cache = entry
    title.title = entry.precomputed ? '已载入本地预览曲线，生成时按目标根数重新解算' : '实时预览，数量为估算的基础发丝数'
    api.present(entry.groom)
    describe()
  }
  function fail(message) {
    console.warn('稀疏预览',message)
    stop()
    if (available()) status(current ? '预览更新失败' : '预览失败 · 源模型')
  }
  function refresh(initial = false) {
    debounce = 0
    if (!available()) return
    const params = {...api.params()}
    // While the user first drags, use the local neutral guides for a fast response.
    // Defer rebuilding curves to the end of the gesture.
    if (initial && !current && api.asset?.() && !params.frontAxis && !params.partingMode) {
      Object.assign(params,{rootRadiusMm:.108,tipRadiusMm:.028,volumeLoft:1,pointsPerCurve:24,flowPrecision:2})
    }
    const key = geometryKey(params)
    if (current?.key === key) { describe(); return }
    if (current && dragging) { refreshOnRelease = true; return }
    if (running) return // on completion, only service the latest requested geometry
    status(current ? '更新预览中…' : '准备预览中…')
    try {
      if (!crossOriginIsolated) throw Error('浏览器未启用跨源隔离')
      clearTimeout(release)
      const fresh = !worker
      const active = worker ||= new Worker('./wasm/solver-worker.js', { type:'module' })
      const job = running = { id: ++serial, key, params, mesh:api.mesh(), head:api.head() }
      active.onerror = e => { if (active === worker) fail(e.message) }
      active.onmessage = ({data}) => {
        if (worker !== active || job !== running || data.id !== job.id || !available() || !sameSource(job)) return
        if (data.type === 'needSource') {
          active.postMessage({id:job.id, ...api.source(), params:{...params,preview:true,strandCount:pool}})
          return
        }
        if (data.type !== 'done' && data.type !== 'error') return
        running = null
        release = setTimeout(stop, 15000)
        const latest = geometryKey(api.params()) === job.key
        if (data.type === 'error' || !data.groom?.renderCount) {
          if (latest) return fail(data.error || '未找到有效曲线')
        } else if (latest || !current) {
          // Even the first preview can be adjusted immediately while dragging.
          show({...job, groom:data.groom, precomputed:data.precomputed})
        }
        if (!latest && !debounce) refresh()
      }
      // Don't clone a multi-million triangle mesh to read a precomputed preview.
      const draftAsset = fresh && api.asset?.()
      active.postMessage({
        id:job.id, ...(fresh ? (draftAsset ? {draftAsset} : api.source()) : {}),
        params:{...params, preview:true, strandCount:pool}
      })
    } catch (e) { fail(e) }
  }
  function resume() {
    if (!available()) return
    if (!sameSource(cache)) cache = null
    if (!current && cache) show(cache)
    if (!current) status('准备预览中…')
    clearTimeout(debounce)
    debounce = setTimeout(()=>refresh(true), 40)
  }
  function change(geometry=false) {
    movingUntil = performance.now() + 120
    if (api.mesh() && api.idle() && toggle.checked && !current) {
      armed = true
      if (!running && !debounce) resume()
      return
    }
    if (!frame && (current || !api.idle())) frame = requestAnimationFrame(() => {
      frame = 0
      api.paint()
      if (current && !running) describe()
    })
    if (!available() || !geometry) return
    clearTimeout(debounce)
    if (dragging && current) { debounce = 0; refreshOnRelease = true }
    else debounce = setTimeout(refresh, 230)
  }
  toggle.onchange = () => {
    if (!api.idle() || !api.mesh()) return
    if (toggle.checked) { armed=true; resume() }
    else { reset(); api.sourceView(); status('源模型预览') }
  }
  return {
    reset, resume, change,
    get groom() { return current?.groom },
    get adjusting() { return !!current && (dragging || performance.now() < movingUntil) },
    finish(style) {
      if (!current) return style
      const p = api.params()
      const factor = displayFraction(p.strandCount)
      return {
        ...style,
        density:style.density * factor,
        // Sparse strokes get a modest display-only width compensation.
        radiusScale:style.radiusScale * 1.65 * p.rootRadiusMm / (api.cpu() ? .108 : current.params.rootRadiusMm),
        loftDelta:p.volumeLoft - current.params.volumeLoft
      }
    }
  }
}
