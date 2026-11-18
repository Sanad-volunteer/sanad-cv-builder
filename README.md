# Sanad CV Builder — منشئ السيرة الذاتية وتحليلها

## 1. هيكل المشروع

```
Browser (React + Vite)                     Vercel Serverless Functions (api/)            External services
────────────────────────                   ──────────────────────────────────            ─────────────────
Wizard (7 steps) + live preview   ──POST─▶ /api/pdf        HTML → PDF (headless Chromium)
Template + language pickers       ──POST─▶ /api/docx       DOCX builder (docx library)
Export (download / e-mail)        ──POST─▶ /api/send-email PDF + mail (nodemailer / Gmail SMTP)
CV analyzer page                  ──POST─▶ /api/analyze    CV text + job → JSON review ──▶ OpenRouter (LLM)
Skill suggestions in the wizard   ──POST─▶ /api/skills     job title → skills        ──▶ OpenRouter (LLM)
Admin page (#admin)               ──────▶  /api/admin      list / download / delete  ──▶ Supabase (Postgres)
Status check                      ──GET──▶ /api/ai-check   is the AI model (Nvidia model) reachable?      ──▶ OpenRouter
In-browser fallback analyzer (no server, no AI)
```

- **Frontend:** React 18 + Vite. No router: the views (`home`, `create`, `analyze`, `admin`) are state-driven in `src/App.jsx`. The analyzer and admin pages are lazy-loaded.
- **Backend:** there is no separate server. Each file in `api/` (not starting with `_`) is one Vercel serverless function. Files starting with `_` are shared modules.
- **Database:** Supabase (Postgres) through its REST API with the service-role key (no extra npm package). One table: `cvs` (`supabase.sql`).
- **AI:** OpenRouter (OpenAI-compatible API). The model is configurable with an environment variable.

## 2. Repository layout

```
src/                     Frontend
main.jsx          نقطة بدء الموقع: يركّب التطبيق داخل index.html
App.jsx           هيكل التطبيق: التنقل بين الصفحات، ومعالج إنشاء السيرة (7 خطوات)، والتحقق من الحقول، والحفظ التلقائي في المتصفح
Home.jsx          الصفحة الرئيسية: «إنشاء سيرة ذاتية» و«تحليل سيرتي الذاتية»
LangPick.jsx      أول شاشة في الإنشاء: اختيار لغة السيرة (عربي / إنجليزي)
TplPick.jsx       ثاني شاشة: اختيار قالب السيرة، وكل بطاقة تعرض القالب الحقيقي ببيانات تجريبية
Preview.jsx       المعاينة الحية للسيرة (بنفس تنسيق ملف PDF)، وفيها أسماء الأشهر
Export.jsx        آخر خطوة: تحميل PDF / Word أو الإرسال بالبريد بعد سؤال الموافقة
Notice.jsx        نافذة سؤال الموافقة على حفظ نسخة، ودالة الإغلاق التدريجي للنوافذ
Analyze.jsx       صفحة تحليل السيرة: رفع الملف، واستدعاء /api/analyze، وعرض النتيجة
localAnalyze.js   محلّل السيرة داخل المتصفح (بالقواعد، بلا ذكاء اصطناعي) واستخراج النص من PDF/DOCX
analyzeRules.js   قواميس المحلّل المحلي (المجالات والمهارات والأفعال)، قابلة للتعديل دون خبرة برمجية
Admin.jsx         لوحة التحكم (#admin): الدخول، وجدول السير المحفوظة، والبحث، والتحميل، والحذف
files.js          بناء ملفات ZIP وExcel داخل المتصفح (تستخدمها لوحة التحكم)
cities.js         توحيد كتابة أسماء المدن السورية (تستخدمها لوحة التحكم فقط)
Select.jsx        قائمة منسدلة منسّقة تُستخدم في حقول النموذج
api.js            دالة إرسال الطلبات للخادم (post) مع مهلة، وإرسال السر العشوائي الذي يعرّف المتصفح
cvText.js         تحويل السيرة إلى نص عادي ليحلّله المحلّل دون رفع ملف
styles.css        تنسيقات الموقع كلها
assets/           الشعار والتميمة وأيقونة التحليل
--------------------------------------------------------------
api/                     Backend (serverless)
  api/pdf.js         // POST /api/pdf: يحوّل السيرة الذاتية (JSON) إلى ملف PDF ويعيده للمستخدم، ولا يحتفظ بنسخة إلا إذا وافق صاحبها (keep === true).
api/docx.js        // POST /api/docx: يحوّل السيرة الذاتية (JSON) إلى ملف Word ويعيده للمستخدم، ولا يحتفظ بنسخة إلا إذا وافق صاحبها (keep === true).
api/send-email.js  // POST /api/send-email: يرسل السيرة بالبريد كمرفق PDF (أو داخل نص الرسالة إذا فشل الـ PDF) عبر Gmail، ومحمي بحدود على عدد الإرسال.
api/_pdf.js        // يبني ملف الـ PDF: يفتح HTML السيرة (api/_cv.js) في متصفح Chromium بلا واجهة ويطبعه بحجم A4. تستخدمه pdf.js وsend-email.js وadmin.js.
api/analyze.js     // POST /api/analyze: يراجع السيرة مقابل وظيفة محددة بالذكاء الاصطناعي ويعيد درجة و13 فحصاً لمعايير ATS (تعليمات الذكاء الاصطناعي هي نص SYSTEM أدناه).
api/_ai.js          // الوحدة الوحيدة التي تتواصل مع الذكاء الاصطناعي (OpenRouter): ترسل الطلب، وتعيد المحاولة عند ازدحام الخدمة، وتتوقف عند انتهاء المهلة المحددة.
api/_cv.js          // يحوّل بيانات السيرة (JSON) إلى HTML جاهز لملف PDF والبريد، مع تنظيف كل القيم. يطابق شكل المعاينة في src/Preview.jsx، وتشاركه وحدة Word في النصوص والعناوين.
api/_db.js          // الوصول إلى قاعدة بيانات Supabase عبر REST: دالة sb() لتنفيذ الطلبات، ودالة storeReady() للتأكد من ضبط الإعدادات. لا تُظهر المفتاح أو الرابط في الأخطاء.
api/_docx.js        // يبني نسخة Word (.docx) من السيرة بنفس أقسامها وترتيبها وصياغتها الموجودة في api/_cv.js.
api/_font_serif.js  // خط Lora العريض (حروف لاتينية) مضمَّن داخل الملف لقالب «التنفيذي»، حتى لا يعتمد الـ PDF على تحميل خط من الإنترنت.
api/_fonts.js       // خط Cairo مضمَّن داخل الملف لنصوص الـ PDF العربية والإنجليزية، حتى لا يعتمد على تحميل خط من الإنترنت.
api/_limit.js       // تحديد عدد الطلبات: لكل متصفح رصيده الخاص، وسقف أعلى لكل IP (لأن الأداة تُستخدم من مركز واحد)، والعدّ يتم في Supabase ليعمل مع كل النسخ. وفيه أيضاً حارس محاولات كلمة المرور الخاطئة.
api/_lists.js       // مصدر واحد للقوائم المشتركة (المستويات التعليمية ومستويات اللغات والمهارات واسم الملف وترتيب الأحدث أولاً)، يستخدمه الموقع والخادم معاً حتى لا يختلفا.
api/_store.js       // حفظ السير في Supabase بعد موافقة المستخدم فقط: سيرة واحدة لكل بريد، مع منع الكتابة فوق سيرة يملكها متصفح آخر.
api/_tpl.js         // قوالب السيرة (classic وexec): ورقة تنسيق واحدة تستخدمها المعاينة وملف الـ PDF، وملف Word يحاكيها. أقسام القالبين واحدة (متوافقة مع ATS) والاختلاف في الشكل فقط.
api/admin.js        // واجهة لوحة التحكم، وتتطلب كلمة مرور الأدمن: عرض السير المحفوظة وتحميلها (PDF أو Word أو JSON) وحذف سجل أو عدة سجلات.
api/ai-check.js     // GET /api/ai-check: فحص عام لحالة الذكاء الاصطناعي (يعمل أم لا)، ويُحفظ ناتجه 5 ثوانٍ حتى لا يُستنزف رصيد الذكاء الاصطناعي.
api/skills.js       // POST /api/skills: يقترح مهارات تقنية وشخصية لمسمى وظيفي معيّن، ويظهر بهدوء في معالج إنشاء السيرة، وأي فشل يعني فقط «لا اقتراحات».
```

## 3. تدفق العمل

### إنشاء CV
1. The visitor picks the CV language (ar/en) and a template (`classic` or `exec`).
2. A 7-step wizard (personal, education, experience, skills, languages, extras, export) edits one `cv` object. It is autosaved to `localStorage` (key `sanad-cv-v1`, with a schema version and migrations).
3. Required fields are validated per step. Enter / “التالي” moves forward; errors are shown only after the first attempt.
4. Export sends the `cv` JSON to `/api/pdf`, `/api/docx` or `/api/send-email`. The server renders it again (same HTML/CSS as the preview) so PDF = preview.
5. **Consent:** before export the person is asked whether the foundation may keep a copy. Only if `keep === true` the server stores the CV (`saveCv`). Otherwise nothing is stored.

### تحليل CV
1. The browser reads the uploaded PDF/DOCX (pdfjs-dist / mammoth), restores Arabic reading order, and extracts the text.
2. The text (+ page count and font names for PDFs) is sent to `/api/analyze`, which asks the LLM for a JSON review: score, verdict, summary, missing keywords and 13 ATS checks. The answer is validated; only known check ids are kept.
3. The AI has a 45 s deadline (`AI_DEADLINE_MS`). On any failure (timeout, rate limit, bad JSON) the browser silently falls back to `localAnalyze.js` (the same checks implemented with rules, no network).
4. **Consent:** the same “keep a copy?” question. The AI review runs in both cases; only with `keep === true` the server stores the extracted text and the original file (`saveAnalyzed`, source = `analyzed`).

### Back office (`/#admin`)
- `/api/admin` requires the `ADMIN_PASSWORD` (Bearer header, compared in constant time). Failed attempts are limited per IP.
- Lists saved CVs, downloads PDF/Word (builder CVs are rendered on demand; analyzed CVs are returned in their original format), exports Excel, bulk ZIP, deletes records.

## 4. Data stored (Supabase, table `cvs`)
One row per (`email`, `source`): `source = 'builder'` (made in the wizard) or `'analyzed'` (uploaded to the analyzer). 
The `cv` column holds the JSON (builder) or `{ raw, file }` (analyzer). 
RLS is enabled with no policies: only the server (service-role key) can read or write. Nothing is stored without the person’s “yes”.

## 5. Environment variables
Copy `.env.example` and set the values in Vercel → Project → Settings → Environment Variables (Production). **Never commit real values.**

| Variable | Required | Purpose |
|---|---|---|
| `OPENROUTER_API_KEY` | yes (AI) | OpenRouter key (mark as Sensitive in Vercel) |
| `OPENROUTER_MODEL` | no | Model id, default `nvidia/nemotron-3.5-super-vl:free` |
| `AI_DEADLINE_MS` | no | Total time allowed for the analysis, default `45000` |
| `AI_THINKING` | no | Set to `1` to allow “thinking” on reasoning models (slower) |
| `SUPABASE_URL` | yes (storage/admin) | `https://xxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes (storage/admin) | Server-only key. Never expose to the browser |
| `ADMIN_PASSWORD` | yes (admin) | Long, random password for `/api/admin` |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | yes (e-mail) | Gmail SMTP with an app password |
| `SITE_URL` | no | Public URL, used for the logo in e-mails |

Without the AI key the analyzer still works (browser fallback). Without Supabase nothing is stored and the admin page is unavailable.

## 6. Run locally
```bash
npm install
npm run dev        # Vite dev server (frontend only)
npm test           # Vitest
npm run build      # production build into dist/
```
The `api/` functions run on Vercel. To run them locally use `npx vercel dev` (needs the Vercel CLI and the environment variables).

## 7. Deployment
https://vercel.com/mouayad-sanad/sanad-cv-builder

## 8. Security and privacy notes (for the reviewer)
- **Consent-gated storage:** the server stores a CV only when the request has `keep === true`.
- **Untrusted input to the LLM:** the CV and job text are passed as data; the system prompt tells the model to ignore instructions inside them; the answer is parsed and validated (known ids only, clamped score, truncated strings).
- **Rate limiting** is in memory (`api/_limit.js`): per warm instance, resets on cold start. Enough against casual abuse, not a hard guarantee. A shared store (e.g. Supabase or Redis) would be the next step.
- **Admin:** password in an environment variable; constant-time comparison; failed-attempt limiter; no secrets in the browser bundle.
- **External AI:** the CV text is sent to a third-party LLM through OpenRouter. The pages tell the user so. Free OpenRouter models may log prompts, so use a paid model if that is not acceptable.
- Personal data in the table (name, e-mail, phone, city, education) is subject to the foundation’s privacy policy; deletion is available from the admin page.

## 9. Known limitations / ideas
- In-memory rate limiter (see above).
- Free LLM models can be slow or rate-limited; the browser fallback hides this from the user.
- `src/App.jsx` and `src/styles.css` are large and could be split.
- Analyzer rules exist twice (the LLM prompt in `api/analyze.js` and the rule engine in `src/localAnalyze.js`); they should be kept in sync.
- Tests cover the in-browser analyzer; the API handlers have no automated tests yet. ESLint / CI are not set up.
