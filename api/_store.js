// Keeps ONE CV per user (the e-mail written on the CV) in Supabase. Database access itself lives in _db.js.
//
// Ownership: the browser creates a random secret once (localStorage) and sends it in the "x-owner" header (src/api.js).
// Only its SHA-256 hash is stored (column owner_hash). A row that already belongs to somebody else is NEVER overwritten, so typing
// another person's e-mail on a CV cannot replace that person's saved CV. (Nobody can prove they own an e-mail without a verification
// mail; this makes the first saver the owner, and the same browser can keep updating its own copy.)
import crypto from 'node:crypto'
import { visitorLimiter, ownerHash } from './_limit.js'
import { sb, storeReady } from './_db.js'
export { sb, storeReady } // admin.js imports them from here

const limited = visitorLimiter('save', 60, { shared: true }) // stops someone from filling the table with junk (60 saves per hour per visitor)
const s = (v, n = 300) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export { ownerHash } // re-exported for the tests

// First e-mail found in a text, without the punctuation that often follows it ("name@mail.com." -> "name@mail.com")
export const findEmail = (text) => {
  const m = String(text || '').match(/[\w.+-]+@[\w-]+\.[\w.-]+/)
  const e = m ? m[0].replace(/[.\-+]+$/, '').toLowerCase() : ''
  return EMAIL.test(e) && e.length <= 200 ? e : ''
}

// true when a row for (email, source) exists and belongs to a different browser
async function ownedByOther(email, source, owner) {
  const rows = await (await sb(`cvs?email=eq.${encodeURIComponent(email)}&source=eq.${source}&select=owner_hash`)).json()
  if (!rows.length) return false
  const current = rows[0].owner_hash
  return !!current && current !== owner // rows saved before this feature have no owner: the next save claims them
}

async function upsert(row, owner) {
  if (await ownedByOther(row.email, row.source, owner)) return false
  await sb('cvs?on_conflict=email,source', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: { ...row, owner_hash: owner || null, updated_at: new Date().toISOString() },
  })
  return true
}

// Never throws: a failed save must not stop the user from getting their file. Returns true when saved.
export async function saveCv(req, cv) {
  try {
    if (!storeReady()) return false
    const p = (cv && cv.p) || {}
    const email = s(p.email, 200).toLowerCase()
    if (!EMAIL.test(email)) return false
    if (JSON.stringify(cv).length > 1_500_000) return false
    if (await limited(req)) return false
    const e = (Array.isArray(cv.edu) && cv.edu[0]) || {} // the form asks for newest first, so [0] is the latest education
    return await upsert({
      source: 'builder', email, name: s(p.name, 120), title: s(p.title, 160), phone: s(p.phone, 40), city: s(p.city, 80), residence: s(p.residence, 120),
      university: s(e.school, 160), major: s(e.major, 160), level: s(e.level, 20), lang: cv.lang === 'en' ? 'en' : 'ar', cv,
    }, ownerHash(req))
  } catch (err) {
    console.error('saveCv failed', err.message)
    return false
  }
}

// A CV uploaded to the analyzer (only its text is kept). One row per e-mail found in the text; without an e-mail, one row per identical text.
// Never throws. Returns true when saved.
export async function saveAnalyzed(req, { text, fileName, jobTitle, orig, ext }) {
  try {
    if (!storeReady()) return false
    const t = String(text || '').slice(0, 60000)
    // the uploaded file itself: only a real PDF (%PDF) or DOCX (zip) up to ~3.4 MB of base64 is kept
    const okFile = typeof orig === 'string' && orig.length <= 3_500_000 && ((ext === 'pdf' && orig.startsWith('JVBERi')) || (ext === 'docx' && orig.startsWith('UEsD')))
    if (t.trim().length < 40) return false
    if (await limited(req)) return false
    // The owner's e-mail is normally in the header, i.e. the first lines. Look there first so a referee's e-mail further down is not taken.
    const email = findEmail(t.split(/\r?\n/).slice(0, 15).join('\n')) || findEmail(t)
      || `no-email-${crypto.createHash('sha1').update(t).digest('hex').slice(0, 16)}@analyzed.invalid`
    const first = (t.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '')
    const name = first.length <= 60 && !/[@\d]/.test(first) ? first : ''
    const phone = (t.replace(/\S+@\S+/g, ' ').match(/\+?\d[\d\s().-]{7,}\d/) || [''])[0]
    return await upsert({
      source: 'analyzed', email, name: s(name, 120), title: s(jobTitle, 160), phone: s(phone, 40), file_name: s(fileName, 160),
      lang: /[؀-ۿ]/.test(t) ? 'ar' : 'en', cv: okFile ? { raw: t, file: { ext, b64: orig } } : { raw: t },
    }, ownerHash(req))
  } catch (err) {
    console.error('saveAnalyzed failed', err.message)
    return false
  }
}
