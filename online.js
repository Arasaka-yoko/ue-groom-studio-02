// Load the solver after the first navigation under COOP/COEP, without an offline bulk download.
async function isolate() {
  if (window.crossOriginIsolated || !window.isSecureContext || !('serviceWorker' in navigator)) return false
  const key = 'groom-02-isolation'
  try {
    await navigator.serviceWorker.register('./coi-serviceworker.js', {updateViaCache:'none'})
    if (sessionStorage.getItem(key)) return false
    await navigator.serviceWorker.ready
    return true
  } catch (error) {
    console.warn('无法启动浏览器隔离模式', error)
    return false
  }
}
document.querySelectorAll('.share').forEach(button => {
  let restore
  button.onclick = async () => {
    const url = new URL('./',location.href).href
    try {
      await navigator.clipboard.writeText(url)
      clearTimeout(restore)
      button.textContent = '已复制'
      restore = setTimeout(() => { button.textContent = '复制链接' }, 1800)
    } catch {
      prompt('复制工作台网址（不会分享个人存档）',url)
    }
  }
})
// Never reload a working session after a slow service worker registration.
if (await Promise.race([isolate(),new Promise(resolve => setTimeout(resolve,8000,false))])) {
  sessionStorage.setItem('groom-02-isolation','1')
  location.reload()
} else {
  if (window.crossOriginIsolated) try { sessionStorage.removeItem('groom-02-isolation') } catch {}
  // Start the first style in parallel with renderer setup on a cold visit only.
  if ('caches' in window) {
    const href='./quick/atelier_01.bin'
    caches.match(href,{cacheName:'groom-02-mesh-v1',ignoreSearch:true}).then(hit=>{
      if (hit || document.querySelector('#modelLoad').hidden || document.querySelector('#samples .row.on')) return
      const link=document.createElement('link')
      Object.assign(link,{rel:'preload',as:'fetch',crossOrigin:'anonymous',href,fetchPriority:'high'})
      document.head.append(link)
    }).catch(()=>{})
  }
  try {
    await import('./assets/index-BWLe7H1X.js?v=quick1')
  } catch (error) {
    console.error(error)
    document.querySelector('#modelCaption').textContent='工作台加载失败，请重试'
    const retry=document.querySelector('#retryModel')
    retry.hidden=false
    retry.onclick=()=>location.reload()
  }
}
