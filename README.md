# Softmax Forms

Google Forms / SurveyHeart jaisa form builder — **Next.js 14 + Firebase + Google Sheets API**.

- Signup / login: Firebase Authentication (Email+Password aur Google)
- **Users table**: Firestore collection `users` (doc id = Firebase `uid`, name, email, photo, provider, createdAt, lastLoginAt …)
- User form banata hai → uske **apne Google Drive me Google Sheet (Excel)** ban jaati hai
- Har response us sheet me **naya row** ban kar aata hai (sirf owner hi access kar sakta hai) + Firestore me backup
- Per-form settings: **sign-in required / not**, **captcha on / off**, one-response-per-person, form open/close, confirmation message, accent colour
- Form **iframe se kisi bhi website me embed** hota hai (auto-height ke saath)
- Sheet ko `.xlsx` ya `.csv` me download kar sakte ho

---

## 1. Local me chalane ke steps

```bash
npm install
cp .env.example .env.local     # phir values bharo (neeche steps)
npm run dev                    # http://localhost:3000
```

Node 18.17+ chahiye.

---

## 2. Firebase setup (Auth + Firestore)

1. https://console.firebase.google.com → **Add project**
2. **Build → Authentication → Get started → Sign-in method**
   - **Email/Password** → Enable
   - **Google** → Enable
3. **Authentication → Settings → Authorized domains** me apna production domain add karo
   (`localhost` already hota hai).
4. **Build → Firestore Database → Create database** (production mode).
   Phir **Rules** tab me is repo ki `firestore.rules` file paste karke **Publish** karo.
5. **Project settings → General → Your apps → Web (`</>`)** → app register karo →
   config ki values `.env.local` ke `NEXT_PUBLIC_FIREBASE_*` me daalo.
6. **Project settings → Service accounts → Generate new private key** → JSON download hogi.
   - `project_id` → `FIREBASE_ADMIN_PROJECT_ID`
   - `client_email` → `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `private_key` → `FIREBASE_ADMIN_PRIVATE_KEY` (quotes ke andar, `\n` waise ke waise rehne do)

> Firestore me koi index manually banane ki zaroorat nahi hai.

---

## 3. Google Drive / Sheets setup (OAuth)

1. https://console.cloud.google.com → project select/create (Firebase wala project bhi use kar sakte ho)
2. **APIs & Services → Library** → enable karo:
   - **Google Sheets API**
   - **Google Drive API**
3. **APIs & Services → OAuth consent screen**
   - User type: **External**
   - App name, support email bharo
   - Scopes add karo: `.../auth/spreadsheets`, `.../auth/drive.file`, `.../auth/userinfo.email`
   - **Testing mode** me ho to **Test users** me apni Gmail IDs add karo.
     Public launch ke liye "Publish app" karna hoga (Google verification maang sakta hai
     kyunki `spreadsheets` scope sensitive hai).
4. **Credentials → Create credentials → OAuth client ID → Web application**
   - **Authorized redirect URIs**:
     - `http://localhost:3000/api/google/callback`
     - `https://YOUR-DOMAIN.com/api/google/callback`
5. Client ID / Secret ko `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` me daalo.

Kaise kaam karta hai: user dashboard me **Connect Google Drive** dabata hai → Google consent screen →
refresh token server-side `private/{uid}` doc me store hota hai (browser ko kabhi nahi milta, Firestore rules
isse block karte hain). Uske baad har naye form pe uske Drive me sheet ban jaati hai.

---

## 4. `.env.local`

| Variable | Kya hai |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Site ka URL (`http://localhost:3000` / `https://your-domain.com`) — OAuth redirect isi se bante hain |
| `APP_SECRET` | Koi bhi lamba random string (`openssl rand -hex 32`) — captcha + OAuth state sign karta hai |
| `NEXT_PUBLIC_FIREBASE_*` | Firebase web app config (6 values) |
| `FIREBASE_ADMIN_*` | Firebase service account (3 values) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth web client |

---

## 5. Online deploy (Vercel — easiest)

1. Is folder ko GitHub pe push karo.
2. https://vercel.com → **Add New Project** → repo import karo (Framework: Next.js auto-detect).
3. **Environment Variables** me `.env.example` ke saare variables daalo.
   `NEXT_PUBLIC_APP_URL` = `https://tumhara-vercel-ya-custom-domain`.
4. Deploy.
5. Deploy ke baad:
   - Google Cloud OAuth client me `https://tumhara-domain/api/google/callback` redirect URI add karo
   - Firebase **Authorized domains** me domain add karo

Koi bhi Node hosting chalegi (Render, Railway, VPS: `npm run build && npm start`).

---

## 6. Embed kaise karein

Editor me **Share & embed** tab me ready code milta hai:

```html
<iframe src="https://YOUR-DOMAIN.com/f/FORM_ID?embed=1"
        width="100%" height="700" style="border:0;max-width:100%"></iframe>
```

"Automatic height" wala snippet form ki height ko content ke hisaab se adjust kar deta hai
(`postMessage` se).  Sirf `/f/*` pages hi iframe me allow hain (`next.config.js`), dashboard/editor
doosri sites par frame nahi ho sakte.

Sign-in-required form iframe me: Email/Password chalta hai; Google popup kuch browsers me third-party
iframe me block ho sakta hai, isliye "Open in a new tab" link bhi dikhta hai.

---

## 7. Project structure

```
app/
  page.js                      landing page
  login/  signup/              auth pages
  dashboard/                   forms list, templates, Google connect
  forms/[id]/                  editor: Questions · Settings · Responses · Share & embed
  f/[id]/                      PUBLIC form (also used for iframe embed)
  api/
    me/                        create/read user row in `users` collection
    google/{auth-url,callback,disconnect}
    forms/                     list/create
    forms/[id]/                get/update (autosave)/delete
    forms/[id]/responses       list/delete responses
    forms/[id]/sheet           create sheet / re-sync
    forms/[id]/export          .xlsx (via Drive API) or .csv
    public/forms/[id]          public form definition
    public/forms/[id]/submit   submit response (sign-in + captcha + validation + sheet append)
    captcha/                   built-in maths captcha
components/                    UI + editor panels
lib/                           firebase client/admin, google (Sheets/Drive), validation, helpers
firestore.rules                paste in Firebase console
```

### Firestore data model

- `users/{uid}` → `{ uid, name, email, photoURL, provider, plan, createdAt, lastLoginAt }`
- `private/{uid}` → `{ googleRefreshToken, googleEmail }` (server only)
- `forms/{formId}` → `{ ownerId, title, description, fields[], settings{…}, theme{…}, sheetId, sheetUrl, responseCount, … }`
- `forms/{formId}/responses/{id}` → `{ submittedAt, answers{fieldId: value}, respondentUid, respondentEmail, sheetSynced }`

---

## 8. Security notes

- Saara data access API routes se hota hai (Firebase Admin). Browser sirf apna `users/{uid}` doc padh sakta hai.
- Har API route Firebase ID token verify karta hai; owner check har form pe hota hai.
- Server-side validation: har answer form definition ke against check hota hai.
- Sheet me values `RAW` mode me likhi jaati hain → `=formula` jaisa text formula nahi banta. CSV export me bhi guard hai.
- Spam: hidden honeypot field (hamesha) + optional captcha. Captcha stateless hai (signed token, 15 min expiry);
  heavy abuse ke liye Cloudflare Turnstile / reCAPTCHA lagana better rahega.

## 9. Known limits / ideas

- Google Sheets API ka per-user write quota ~60 requests/min. Bahut zyada traffic wale form ke liye queue lagani padegi.
- Sheet ke columns questions ke saath sync hote hain (question add/rename/delete karne par poori sheet Firestore se rebuild hoti hai).
  Sheet me manually likhe extra columns/data rebuild par mit sakte hain — extra analysis ke liye alag tab banao.
- Time-stamps UTC me hain.
- Next ideas: file upload question, conditional logic, email notifications, team sharing, charts/analytics.

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `auth/unauthorized-domain` | Firebase → Authentication → Settings → Authorized domains me domain add karo |
| `auth/operation-not-allowed` | Firebase me Email/Password ya Google provider enable karo |
| "Google Sheets API has not been used…" | Google Cloud me Sheets API + Drive API enable karo |
| `redirect_uri_mismatch` | OAuth client me exact `…/api/google/callback` URI add karo (http/https aur port match hona chahiye) |
| "Access blocked: app not verified" | OAuth consent screen Testing me hai → apni Gmail **Test users** me add karo |
| `Error: Failed to parse private key` | `FIREBASE_ADMIN_PRIVATE_KEY` quotes me ho aur `\n` waise hi rahe; Vercel me poora value paste karo |
| Responses sheet me nahi aa rahe | Dashboard me Google connected dikh raha hai? Form → Settings → **Re-sync sheet** |
