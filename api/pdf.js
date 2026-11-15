import { makePdf } from './_pdf.js'
import { cvFileName } from './_cv.js'
import { saveCv } from './_store.js'
import { visitorLimiter } from './_limit.js'

const limited = visitorLimiter('pdf', 20, { shared: true }) // 20 files per hour per visitor (every PDF starts a headless browser, which is expensive)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const cv = req.body && req.body.cv
  if (!cv || typeof cv !== 'object') return res.status(400).json({ error: 'bad_request' })
  if (await limited(req)) return res.status(429).json({ error: 'rate_limited' })
  try {
    const pdf = await makePdf(cv)
    if (req.body.keep === true) await saveCv(req, cv) // a copy is kept only when the person said yes
    res.setHeader('Content-Type', 'application/pdf')
    const fn = `${cvFileName(cv.p && cv.p.name)}.pdf`
    res.setHeader('Content-Disposition', `attachment; filename="cv.pdf"; filename*=UTF-8''${encodeURIComponent(fn)}`)
    res.status(200).send(pdf)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'pdf_failed' })
  }
}
