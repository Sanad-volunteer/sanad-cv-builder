// Random secret that identifies THIS browser to the server (only its hash is stored there, see api/_store.js).
// It lets the same browser update the CV it saved earlier, while nobody else can overwrite it.
function owner() {
  try {
    let t = localStorage.getItem('sanad-owner')
    if (!/^[a-f0-9]{32,64}$/.test(t || '')) {
      t = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')
      localStorage.setItem('sanad-owner', t)
    }
    return t
  } catch { return '' } // storage blocked: requests still work, the saved copy just cannot be updated from here later
}

// timeoutMs (optional): give up after this long (error.name 'TimeoutError') instead of waiting for the server forever
export async function post(path, body, timeoutMs = 0) {
  const o = owner()
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(o ? { 'x-owner': o } : {}) }, body: JSON.stringify(body), signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined })
  if (!r.ok) {
    let body = null
    try { body = await r.json() } catch { /* response was not JSON */ }
    const err = new Error((body && body.error) || `http_${r.status}`)
    err.status = r.status
    err.body = body
    throw err
  }
  return r
}
