# Titan OS — Transactional Emails (MJML)

HTML email templates for the Titan Account flows. Source is **MJML**; the build
compiles each email **once** and emits two files: a **Rails `.html.erb`** (with
i18n) for the backend, and a **static preview** you can open in a browser.

Emails built so far:
- **Email Verification OTP** (`AccountMailer#send_access`) → `dist/send_access.html.erb`
- **Account Deletion OTP** (`AccountMailer#send_delete`) → `dist/send_delete.html.erb`

Both share the same `_header` + `_footer`; only the card copy differs.

---

## How it was built (short)

- **Design source:** Figma `Newsletter` file, node `548:13` — the frame under the
  **"Final version"** label. Pulled exact tokens, the hero image, and the white
  `TITAN OS` logo straight from Figma.
- **Design tokens:** page `#F4F5F6` · card `#FFFFFF` · Titan Red `#F7414B` ·
  link `#1D98DE` · legal `#686868` · **Arial** (email-safe, no web font) ·
  16px/24px body · 8px radius · 600px width · 32px card padding.
- **Structure = reusable.** The header is a shared partial (`src/partials/`).
  Every email is identical except the card copy — that's the whole point of the
  design, so adding emails #2–#7 is copy + paste + change text.
- **Zero hardcoded copy — everything is an i18n key.** The card + footer use
  neutral `{{tokens}}`; `build.js` swaps them:
  - → `dist/send_access.html.erb` : real Rails `t('.key')` / `@ivars`
  - → `dist/preview/send_access.html` : sample text + local images
- **Footer** (About Us · Latest news · LinkedIn · unsubscribe · legal): text uses
  **new shared keys** `account_mailer.shared.footer_*` (these were not in the
  original key list — the footer copy had none, so they were added rather than
  hardcoded). Nav link URLs are the brand URLs from the Product Definition.
- **Images:** `assets/titan-logo.png` (logo) and `assets/email-header.png` (hero).
  The header is the hero photo as a **background** with the logo centered on top,
  and a `#F7414B` color fallback if images are blocked. Outlook gets an automatic
  **VML** fallback so the hero still renders there.
- **i18n keys** live in `config/locales/account_mailer.en.yml` (mirror of the
  Product Definition).

```
email/
├─ assets/                      logo + hero (PNG)
├─ config/locales/account_mailer.en.yml
├─ src/
│  ├─ partials/_head.mjml _header.mjml _footer.mjml   ← shared by all emails
│  └─ emails/send_access.mjml                          ← the OTP email
├─ dist/
│  ├─ send_access.html.erb      ← give THIS to the backend
│  └─ preview/send_access.html  ← open in a browser to QA
├─ build.js
└─ package.json
```

---

## How to test

### 1. Build
```bash
npm install        # already done once
npm run build      # writes dist/
npm run watch      # optional: rebuild on every save
```

### 2. Visual QA in a browser
Open the preview (sample data + local images, no backend needed):
```bash
open dist/preview/send_access.html
```

### 3. Real inbox / client test (recommended)
The static preview renders fine in browsers but **email clients (especially
Outlook) differ**. To check real rendering, paste the preview HTML into a tester:
- [Litmus](https://litmus.com) / [Email on Acid](https://www.emailonacid.com) — full client matrix, or
- send it to yourself: `cat dist/preview/send_access.html | pbcopy`, paste into a
  Gmail "compose" via a tool, or use a service like [Putsmail](https://putsmail.com).

### 4. Rails integration (backend)
1. Copy `dist/send_access.html.erb` → `app/views/account_mailer/send_access.html.erb`.
2. Merge `config/locales/account_mailer.en.yml` into your locales.
3. The mailer sets the subject + ivars:
   ```ruby
   class AccountMailer < ApplicationMailer
     def send_access
       @account_name        = params[:account_name]
       @code                = params[:code]
       @expiration_minutes  = params[:expiration_minutes] # e.g. 15
       mail(to: params[:email],
            subject: t('account_mailer.send_access.subject'))
     end
   end
   ```
4. Preview in dev with [`rails_email_preview`](https://github.com/glebm/rails_email_preview)
   or an `ActionMailer::Preview`.

`send_delete` works the same way: copy `dist/send_delete.html.erb` →
`app/views/account_mailer/send_delete.html.erb`, same ivars (`@account_name`,
`@code`, `@expiration_minutes`), subject `t('account_mailer.send_delete.subject')`.

---

## Before you send (backend checklist)

- **Images → CDN.** Upload `assets/email-header.png` and `assets/titan-logo.png`
  to your CDN, then set `CDN_BASE` at the top of `build.js` and re-run
  `npm run build`. Email images **must** be absolute URLs.
- Subject is set by the **mailer**, not the template.
- **Blank name:** the greeting key is `"Hi %{account_name},"`. If `@account_name`
  can be empty (`USER_NAME_OR_BLANK`), `"Hi ,"` would render. Have the mailer pass
  a cleaned value (e.g. `@account_name = name.presence`) and use a fallback
  greeting when blank, so it reads `"Hi,"` — the template can't decide this since
  the greeting is a single i18n key.

---

## Adding emails #2–#7

1. `cp src/emails/send_access.mjml src/emails/<name>.mjml`
2. Keep the `_head` / `_header` / `_footer` includes; change only the **card** content.
3. Add a `<name>:` block to `EMAILS` in `build.js` with that email's tokens
   (`erb` + `preview` values).
4. `npm run build`.
