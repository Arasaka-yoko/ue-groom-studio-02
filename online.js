// Load the solver after the first navigation under COOP/COEP, without an offline bulk download.
async function isolate() {
  if (window.crossOriginIsolated || !window.isSecureContext || !('serviceWorker' in navigator)) return false
  const key = 'groom-02-isolation'
  try {
    await navigator.serviceWorker.register('./coi-serviceworker.js', {updateViaCache:'none'})
    if (sessionStorage.getItem(key)) return false
    await navigator.serviceWorker.ready
    sessionStorage.setItem(key,'1')
    location.reload()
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
if (!await Promise.race([isolate(),new Promise(resolve => setTimeout(resolve,4500,false))])) {
  if (window.crossOriginIsolated) try { sessionStorage.removeItem('groom-02-isolation') } catch {}
  await import('./assets/index-BWLe7H1X.js?v=atelier-1')
}
