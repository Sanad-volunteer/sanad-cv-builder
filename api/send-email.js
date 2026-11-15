import nodemailer from 'nodemailer'
import { makePdf } from './_pdf.js'
import { cvHtml, cvFileName } from './_cv.js'
import { makeLimiter, visitorLimiter } from './_limit.js'
import { saveCv } from './_store.js'

// ---------- Edit the email wording here ----------
const SENDER_NAME = 'Sanad Youth' // the name recipients see as the sender
const SUBJECT = (name) => (name ? `السيرة الذاتية – ${name}` : 'السيرة الذاتية')
const TITLE_PDF = 'سيرتك الذاتية بصيغة PDF | مؤسسة سند الشباب' // header shown at the top of the email
const TITLE_TEXT = 'سيرتك الذاتية | مؤسسة سند الشباب' // header used when the CV is sent inside the email instead of as a PDF
const ATTACHED_TEXT = 'يمكنك تحميل ملف سيرتك الذاتية بصيغة CV' // sentence under the header when the PDF is attached
const FOLLOW_US = 'تابع صفحات سند الشباب:'
const SOCIAL = [
  ['Facebook', 'https://www.facebook.com/SanadTFD/'],
  ['Instagram', 'https://www.instagram.com/SanadTFD'],
  ['LinkedIn', 'https://www.linkedin.com/company/sanadtfd1/mycompany'],
]
// -------------------------------------------------

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// The logo is public/logo.png of this site. SITE_URL is optional (Vercel's production URL is used when it is not set).
const SITE = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
const LOGO_URL = SITE ? `${SITE.replace(/\/$/, '')}/logo.png` : ''

const FOOTER = `<div style="margin-top:34px;font-size:15px;line-height:1.8;text-align:left">
  <div dir="rtl" style="text-align:left">${FOLLOW_US}</div>
  ${SOCIAL.map(([n, u]) => `<div>${n}<br><a href="${u}" style="color:#1a5fc9">${u}</a></div>`).join('<div>---</div>')}
</div>`

// cvInner is empty when the PDF is attached; otherwise it holds the CV itself (fallback).
const EMAIL = (name, cvInner = '') => `<div style="max-width:640px;margin:0 auto;font-family:Tahoma,Arial,sans-serif;color:#1a1a1a">
  ${LOGO_URL ? `<img src="${LOGO_URL}" width="170" alt="Sanad Youth" style="display:block;margin:0 auto 18px">` : ''}
  <div style="border-top:1px dashed #d5d5d5;padding-top:22px">
    <h1 dir="rtl" style="margin:0 0 26px;text-align:center;font-size:21px;line-height:1.5;color:#2c3e50">${cvInner ? TITLE_TEXT : TITLE_PDF}</h1>
  </div>
  <div dir="rtl" style="font-size:15px;line-height:1.9;text-align:right">
    <p style="margin:0 0 8px">مرحباً،</p>
    <p style="margin:0">${cvInner ? `تعذّر إرفاق ملف PDF، وتجد السيرة الذاتية${name ? ` الخاصة بـ <b>${esc(name)}</b>` : ''} أدناه.` : ATTACHED_TEXT}</p>
  </div>
  ${cvInner ? `<div style="margin-top:22px;padding-top:6px;border-top:1px solid #e5e5e5">${cvInner}</div>` : ''}
  ${FOOTER}
</div>`

// The mail account belongs to the foundation, so it must not become a spam relay. Three independent limits (all shared across instances):
const byVisitor = visitorLimiter('mail', 5, { shared: true })      // 5 e-mails per hour per browser (shared IP ceiling applies, see visitorLimiter)
const byRecipient = makeLimiter('mailto', 3, { shared: true })  // 3 e-mails per hour to the same address (stops one person being flooded)
const overall = makeLimiter('mailall', +process.env.MAIL_DAILY_MAX || 300, { shared: true }) // total per day (Gmail itself blocks around 500)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const { cv, to } = req.body || {}
  if (!cv || typeof cv !== 'object' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || '')) || String(to).length > 200)
    return res.status(400).json({ error: 'bad_request' })

  const user = (process.env.GMAIL_USER || '').trim()
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '') // Google shows the app password in groups with spaces
  if (!user || !pass) return res.status(500).json({ error: 'missing_mail_config' })

  const recipient = String(to).trim().toLowerCase()
  if ((await byVisitor(req)) || (await byRecipient(recipient)) || (await overall('all', 86400))) return res.status(429).json({ error: 'rate_limited' })

  try {
    // Preferred: the CV as a PDF attachment. If PDF generation fails, send the CV inside the email body instead.
    let pdf = null
    try { pdf = await makePdf(cv) } catch (e) { console.error('pdf failed', e) }

    const name = String((cv.p && cv.p.name) || '').replace(/[\r\n]+/g, ' ').slice(0, 80).trim()
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
    await transporter.sendMail({
      from: `"${SENDER_NAME}" <${user}>`,
      to: recipient,
      subject: SUBJECT(name),
      html: pdf ? EMAIL(name) : cvHtml(cv, { wrap: (inner) => EMAIL(name, inner) }),
      attachments: pdf ? [{ filename: `${cvFileName(name)}.pdf`, content: pdf, contentType: 'application/pdf' }] : [],
    })
    if (req.body.keep === true) await saveCv(req, cv) // a copy is kept only when the person said yes
    res.status(200).json({ ok: true, attached: !!pdf })
  } catch (e) {
    console.error('send failed:', e.code, e.message)
    const code = e.responseCode === 534 ? 'app_password_required' : e.code === 'EAUTH' ? 'auth_failed' : ['ESOCKET', 'ECONNECTION', 'ETIMEDOUT', 'EDNS'].includes(e.code) ? 'smtp_unreachable' : 'send_failed'
    res.status(500).json({ error: code })
  }
}
