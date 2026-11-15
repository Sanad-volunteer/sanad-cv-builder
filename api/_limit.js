// Rate limiting.
//  - makeLimiter(name, max)                 : kept in server memory. On Vercel every warm instance has its own memory and it resets on a
//                                             cold start, so it only stops casual abuse.
//  - makeLimiter(name, max, { shared: true }): counted in Supabase (function rate_hit, see supabase.sql), so the limit is real across all
//                                             instances. If Supabase is not configured or fails, it silently falls back to the memory limit.
import crypto from 'node:crypto'
import { sb, storeReady } from './_db.js'

const memory = new Map() // key -> timestamps (ms) of recent hits
const HOUR = 3600e3

// Vercel sets x-forwarded-for itself; the first address is the visitor.
export const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'

const recent = (key, now) => {
  const list = (memory.get(key) || []).filter((t) => now - t < HOUR)
  if (list.length) memory.set(key, list)
  else memory.delete(key) // keeps the map from growing forever
  return list
}

// true when `key` already used up `max` hits in the current window of `windowSec` seconds (this call counts as one hit)
async function sharedHit(key, max, windowSec) {
  const r = await sb('rpc/rate_hit', { method: 'POST', body: { p_key: key, p_max: max, p_window: windowSec } })
  return (await r.json()) === true
}

// makeLimiter('mail', 5) -> async (id, windowSec = 3600) => true when this caller exceeded 5 requests in the window
export function makeLimiter(name, max, { shared = false } = {}) {
  return async (id, windowSec = 3600) => {
    if (shared && storeReady()) {
      try { return await sharedHit(`${name}:${id}`.slice(0, 200), max, windowSec) } catch (e) { console.error('shared limiter failed, using memory', e.message) }
    }
    const now = Date.now()
    const list = recent(name + id, now)
    if (list.length >= max) return true
    list.push(now)
    memory.set(name + id, list)
    return false
  }
}

// SHA-256 of the secret that each browser creates once and sends in the "x-owner" header (src/api.js); '' when missing or malformed
export const ownerHash = (req) => {
  const t = String((req && req.headers && req.headers['x-owner']) || '')
  return /^[a-f0-9]{32,64}$/.test(t) ? crypto.createHash('sha256').update(t).digest('hex') : ''
}

// Limiter for visitors. The tool is used from a shared place (many people behind ONE public IP), so the IP alone must not decide:
//  1) each BROWSER gets its own budget `max` (counted by its x-owner secret), and
//  2) the IP only has a high ceiling (max x IP_LIMIT_MULTIPLIER, default 30) that stops someone who just changes the secret again and again.
// A request without the secret is counted by IP, with the high ceiling too. Returns async (req, windowSec) => true when blocked.
export function visitorLimiter(name, max, opts) {
  const mult = +process.env.IP_LIMIT_MULTIPLIER || 30
  const perBrowser = makeLimiter(name, max, opts)
  const perIp = makeLimiter(`${name}-ip`, max * mult, opts)
  return async (req, windowSec) => {
    const o = ownerHash(req)
    if (await perIp(clientIp(req), windowSec)) return true
    return o ? perBrowser(o.slice(0, 32), windowSec) : false
  }
}

// makeFailGuard('adminfail', 10) -> { blocked(ip), fail(ip) }: counts only FAILED attempts (e.g. wrong passwords) per hour.
// blocked() only looks, fail() records one failure. Correct requests never use up the budget.
export function makeFailGuard(name, max) {
  return {
    async blocked(ip) { return recent(name + ip, Date.now()).length >= max },
    async fail(ip) { const now = Date.now(); const list = recent(name + ip, now); list.push(now); memory.set(name + ip, list) },
  }
}
