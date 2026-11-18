export const MONTHS = {
  ar: ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
// Full month names for the date pickers (the CV itself prints the short English names).
export const MONTH_NAMES = {
  ar: MONTHS.ar,
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}

// Language levels: the key is stored, the label depends on the CV language.
export const LEVELS = [['beginner', 'مبتدئ'], ['intermediate', 'متوسط'], ['upper', 'فوق المتوسط'], ['fluent', 'متمرس']] // "native" is a separate checkbox (x.native), not a level
import { EDU_LEVELS, EDU_LEVEL, langParts, langName, skillText, byRecent } from '../api/_lists.js'
import { TPL_CSS, tplOf } from '../api/_tpl.js'
export { EDU_LEVELS }
// Optional personal details line (date of birth, gender, marital status)
const DETAILS = {
  ar: { dob: 'تاريخ الميلاد', gender: 'الجنس', marital: 'الحالة الاجتماعية', male: 'ذكر', female: 'أنثى', single: 'أعزب', singleF: 'عزباء', married: 'متزوج', marriedF: 'متزوجة' },
  en: { dob: 'Date of birth', gender: 'Gender', marital: 'Marital status', male: 'Male', female: 'Female', single: 'Single', singleF: 'Single', married: 'Married', marriedF: 'Married' },
}
// Labels printed (in bold) before each contact line
const CONTACT = {
  ar: { residence: 'مكان السكن', city: 'المدينة', email: 'البريد الإلكتروني', phone: 'الهاتف', link: 'لينكدإن' },
  en: { residence: 'Residence', city: 'City', email: 'Email', phone: 'Phone', link: 'LinkedIn' },
}
const dobText = (iso, l) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
  const month = m && MONTH_NAMES[l][+m[2] - 1]
  return month ? `${+m[3]} ${month} ${m[1]}` : ''
}
const T = {
  ar: { summary: 'نبذة', skills: 'المهارات', tech: 'المهارات التقنية', soft: 'المهارات الشخصية', langs: 'اللغات', courses: 'الكورسات التدريبية', edu: 'التعليم', exp: 'الخبرات', vol: 'العمل التطوعي', confs: 'المؤتمرات', now: 'حتى الآن' },
  en: { summary: 'Summary', skills: 'Skills', tech: 'Technical', soft: 'Interpersonal Skills', langs: 'Languages', courses: 'Courses & Workshops', edu: 'Education', exp: 'Work Experience', vol: 'Volunteer Work', confs: 'Conferences', now: 'Present' },
}

const fmt = (d, l) => (!d || !d.y ? '' : d.y === 'now' ? T[l].now : (d.m ? MONTHS[l][d.m - 1] + ' ' : '') + d.y)
const range = (s, e, l) => [fmt(s, l), fmt(e, l)].filter(Boolean).join(' – ')

const href = (u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`) // add https:// when the user omitted it
const Sec = ({ h, children }) => <section><h2>{h}</h2>{children}</section>
const Row = ({ a, b }) => <div className="r"><b>{a}</b><span>{b}</span></div>
const Bullets = ({ text }) => {
  const l = text.split('\n').map((s) => s.trim()).filter(Boolean)
  return l.length ? <ul>{l.map((s, i) => <li key={i}>{s}</li>)}</ul> : null
}
const JobRow = ({ i, l }) => (
  <div className="r">
    <span className="l">{i.company ? <><b>{i.company}</b>{i.title && <> - <i className="jt">{i.title}</i></>}</> : <b>{i.title}</b>}{i.loc && <>{l === 'ar' ? '، ' : ', '}{i.loc}</>}</span>
    <span>{range(i.start, i.end, l)}</span>
  </div>
)
const Jobs = ({ items, h, l }) => {
  const f = byRecent(items.filter((i) => i.title || i.company))
  if (!f.length) return null
  return (
    <Sec h={h}>
      {f.map((i) => (
        <div key={i.id}>
          <JobRow i={i} l={l} />
          <Bullets text={i.bullets} />
        </div>
      ))}
    </Sec>
  )
}

// Plain, single-column, black-on-white markup so ATS parsers read it cleanly.
export default function Preview({ cv }) {
  const { lang, p, tech, soft, edu, exp, vol } = cv
  const courseF = (cv.courses || []).filter((c) => c.title || c.org)
  const confF = (cv.confs || []).filter((c) => c.title)
  const langF = (cv.langs || []).filter((x) => x.name && x.name.trim())
  const t = T[lang]
  const d = DETAILS[lang]
  const genderLine = (p.gender === 'male' || p.gender === 'female') && [d.gender, d[p.gender]] // [label, value]
  const details = [
    dobText(p.dob, lang) && [d.dob, dobText(p.dob, lang)],
    (p.marital === 'single' || p.marital === 'married') && [d.marital, d[p.marital + (p.gender === 'female' ? 'F' : '')]],
  ].filter(Boolean)
  const sep = lang === 'ar' ? '، ' : ', '
  const contact = [['residence', p.residence], ['city', p.city], ['email', p.email], ['phone', p.phone], ['link', p.link, true], ['github', p.github, true], ['behance', p.behance, true], ['portfolio', p.portfolio, true]].filter(([, v]) => v) // [key, text, isLink]
  const eduF = byRecent(edu.filter((e) => e.school || e.major || e.level))
  const hasJobs = [...exp, ...vol].some((i) => i.title || i.company)
  const empty = !p.name && !p.title && !contact.length && !p.summary && !p.photo && !genderLine && !details.length && !tech.length && !soft.length && !langF.length && !courseF.length && !confF.length && !eduF.length && !hasJobs

  const photo = p.photo && /^data:image\//.test(p.photo) ? p.photo : ''
  const join = (xs) => xs.flatMap((x, i) => (i ? [' ', x] : [x]))
  const line1 = [ // how to reach the person
    p.residence && <span key="res"><b>{CONTACT[lang].residence}:</b> <bdi>{p.residence}</bdi></span>,
    p.city && <span key="city"><b>{CONTACT[lang].city}:</b> <bdi>{p.city}</bdi></span>,
    p.email && <span key="em"><bdi>{p.email}</bdi></span>,
    p.phone && <span key="ph"><bdi>{p.phone}</bdi></span>,
    p.link && <span key="ln"><bdi><a href={href(p.link)} target="_blank" rel="noreferrer">{p.link}</a></bdi></span>,
    p.github && <span key="gh"><bdi><a href={href(p.github)} target="_blank" rel="noreferrer">{p.github}</a></bdi></span>,
    p.behance && <span key="be"><bdi><a href={href(p.behance)} target="_blank" rel="noreferrer">{p.behance}</a></bdi></span>,
    p.portfolio && <span key="pf"><bdi><a href={href(p.portfolio)} target="_blank" rel="noreferrer">{p.portfolio}</a></bdi></span>,
  ].filter(Boolean)
  const line2 = [ // gender, date of birth, marital status
    genderLine && <span key="g"><b>{genderLine[0]}:</b> {genderLine[1]}</span>,
    ...details.map(([k, v]) => <span key={k}><b>{k}:</b> {v}</span>),
  ].filter(Boolean)
  const head = (p.name || p.title || line1.length > 0 || line2.length > 0 || photo) && (
    <header className={`hd${photo ? ' ph' : ''}`}>
      <div className="hd-c">
        {p.name && <h1>{p.name}</h1>}
        {p.title && <p className="ttl">{p.title}</p>}
        {(line1.length > 0 || line2.length > 0) && <div className="ct">{line1.length > 0 && <p>{join(line1)}</p>}{line2.length > 0 && <p>{join(line2)}</p>}</div>}
      </div>
      {photo && <img src={photo} alt="" />}
    </header>
  )

  return (
    <div className={`paper cv tpl-${tplOf(cv)}`} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <style>{TPL_CSS}</style>
      {empty ? (
        <p className="hint">ابدأ بتعبئة النموذج لتظهر سيرتك الذاتية هنا</p>
      ) : (
        <>
          {head}
          {p.summary && <Sec h={t.summary}><p>{p.summary}</p></Sec>}
          {eduF.length > 0 && (
            <Sec h={t.edu}>
              {eduF.map((e) => {
                const line = EDU_LEVEL[lang][e.level] || '' // "Bachelor's Degree"
                return (
                  <div key={e.id}>
                    <Row a={[e.school, e.major].filter(Boolean).join(' - ')} b={range(e.start, e.end, lang)} />
                    {line && <p>{line}</p>}
                  </div>
                )
              })}
            </Sec>
          )}
          <Jobs items={exp} h={t.exp} l={lang} />
          {(tech.length > 0 || soft.length > 0) && (
            <Sec h={t.skills}>
              {tech.length > 0 && <p><b>{t.tech}:</b> {tech.map((s) => skillText(s, (cv.lvl || {})[s], lang)).join(sep)}</p>}
              {soft.length > 0 && <p><b>{t.soft}:</b> {soft.map((s) => skillText(s, (cv.lvl || {})[s], lang)).join(sep)}</p>}
            </Sec>
          )}
          {langF.length > 0 && (
            <Sec h={t.langs}>
              {langF.map((x) => <p key={x.id}><b>{langName(x.name, lang)}</b>{langParts(x, lang).map(([tx, b], i) => (b ? <b key={i}>{tx}</b> : tx))}</p>)}
            </Sec>
          )}
          {courseF.length > 0 && (
            <Sec h={t.courses}>
              <ul>{courseF.map((c) => <li key={c.id}>{[[c.title, c.org].filter(Boolean).join(' – '), fmt(c.date, lang) && `(${fmt(c.date, lang)})`].filter(Boolean).join(' ')}</li>)}</ul>
            </Sec>
          )}
          <Jobs items={vol} h={t.vol} l={lang} />
          {confF.length > 0 && (
            <Sec h={t.confs}>
              {confF.map((c) => <div key={c.id}><Row a={c.title} b={fmt(c.date, lang)} /></div>)}
            </Sec>
          )}
        </>
      )}
    </div>
  )
}
