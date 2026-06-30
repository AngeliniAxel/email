/*
 * Titan OS email build.
 *
 * Compiles each src/emails/*.mjml ONCE, then post-processes the HTML into two
 * outputs by swapping {{TOKENS}}:
 *   dist/<name>.html.erb      -> Rails template (i18n t(...) + @ivars preserved)
 *   dist/preview/<name>.html  -> static, browser-openable preview (sample data,
 *                                local image paths)
 *
 * Run:  npm run build      (one-off)
 *       npm run watch      (rebuild on change)
 */
const fs = require('fs');
const path = require('path');
const mjml2html = require('mjml');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'src', 'emails');
const DIST = path.join(ROOT, 'dist');
const PREVIEW = path.join(DIST, 'preview');

// === Production image host. CHANGE to the real CDN base before sending. ===
const CDN_BASE = 'https://cdn.titanos.tv/emails';

// Tokens shared by every email: {{TOKEN}} -> { erb (production), preview }
const GLOBALS = {
  HEADER_IMAGE_URL: { erb: `${CDN_BASE}/email-header.png`, preview: '../../assets/email-header.png' },
  LOGO_IMAGE_URL:   { erb: `${CDN_BASE}/titan-logo.png`,   preview: '../../assets/titan-logo.png' },

  // Footer (shared by every email). Text -> new account_mailer.shared.footer_* keys.
  PREFERENCES_URL:         { erb: 'https://my.titanos.tv/preferences', preview: 'https://my.titanos.tv/preferences' },
  footer_about:            { erb: "<%= t('account_mailer.shared.footer_about') %>",            preview: 'About Us' },
  footer_news:             { erb: "<%= t('account_mailer.shared.footer_news') %>",             preview: 'Latest news' },
  footer_linkedin:         { erb: "<%= t('account_mailer.shared.footer_linkedin') %>",         preview: 'LinkedIn' },
  footer_unsubscribe:      { erb: "<%= t('account_mailer.shared.footer_unsubscribe') %>",      preview: 'If you no longer wish to receive this type of emails, please update your preferences or unsubscribe' },
  footer_unsubscribe_link: { erb: "<%= t('account_mailer.shared.footer_unsubscribe_link') %>", preview: 'here' },
  footer_copyright:        { erb: "<%= t('account_mailer.shared.footer_copyright') %>",        preview: 'Copyright 2026 TitanOS SSL. All rights reserved.' },
  footer_address:          { erb: "<%= t('account_mailer.shared.footer_address') %>",          preview: 'Plaza Catalunya 9 — 08026 — Barcelona (Spain)' },
};

// Per-email content tokens. erb = Rails i18n / ivar, preview = sample value.
// EMAIL_TITLE / EMAIL_PREVIEW feed the shared _head.mjml so it stays reusable.
const EMAILS = {
  send_access: {
    EMAIL_TITLE:        { erb: "<%= t('account_mailer.send_access.subject') %>", preview: 'Your Titan OS Account verification code' },
    greeting:           { erb: "<%= t('account_mailer.shared.greeting', account_name: @account_name) %>", preview: 'Hi,' },
    verification_label: { erb: "<%= t('.verification_code') %>",                                            preview: 'Your verification code is:' },
    otp_code:           { erb: "<%= @code %>",                                                              preview: '739216' },
    code_expires:       { erb: "<%= t('.code_expires', expiration_minutes: @expiration_minutes) %>",        preview: 'This code expires in 15 minutes. If you did not request this code, you can safely ignore this email.' },
    never_share:        { erb: "<%= t('.never_share_code') %>",                                             preview: 'For security, never share this code with anyone. Titan will never ask you for your code via phone or chat.' },
    signature:          { erb: "<%= t('account_mailer.shared.titan_os_signature') %>",                      preview: 'The Titan OS Team' },
  },

  send_delete: {
    EMAIL_TITLE:            { erb: "<%= t('account_mailer.send_delete.subject') %>",                            preview: 'Confirm your Titan OS Account deletion' },
    greeting:               { erb: "<%= t('account_mailer.shared.greeting', account_name: @account_name) %>",  preview: 'Hi Alex,' },
    delete_intro:           { erb: "<%= t('.delete_request_received') %>",                                      preview: 'We received a request to delete your Titan OS Account. To confirm, enter the following code:' },
    otp_code:               { erb: "<%= @code %>",                                                              preview: '739216' },
    code_expires:           { erb: "<%= t('.code_expires', expiration_minutes: @expiration_minutes) %>",        preview: 'This code expires in 15 minutes.' },
    important:              { erb: "<%= t('.important') %>",                                                    preview: 'Important' },
    delete_warning:        { erb: "<%= t('.delete_warning') %>",                                               preview: ': Deleting your account is permanent and cannot be undone. You will lose:' },
    warn_li1:              { erb: "<%= t('.delete_warning_li1') %>",                                           preview: 'All linked devices' },
    warn_li2:              { erb: "<%= t('.delete_warning_li2') %>",                                           preview: 'Your favorite apps, channels, and watchlist' },
    warn_li3:              { erb: "<%= t('.delete_warning_li3') %>",                                           preview: 'All account preferences and profile data' },
    you_didnt_request:     { erb: "<%= t('.you_didnt_request') %>",                                            preview: 'If you did not make this request, do not enter the code and contact support at' },
    customer_service_email:{ erb: "<%= t('.customer_service_email') %>",                                       preview: 'customer.service@titanos.tv' },
    signature:             { erb: "<%= t('account_mailer.shared.titan_os_signature') %>",                      preview: 'The Titan OS Team' },
  },
};

function replaceTokens(html, map) {
  let out = html;
  for (const [token, val] of Object.entries(map)) {
    out = out.split(`{{${token}}}`).join(val);
  }
  const leftover = [...new Set(out.match(/\{\{[A-Za-z0-9_]+\}\}/g) || [])];
  return { out, leftover };
}

function buildOne(name, tokens) {
  const srcPath = path.join(SRC_DIR, `${name}.mjml`);
  const mjmlSrc = fs.readFileSync(srcPath, 'utf8');
  const { html, errors } = mjml2html(mjmlSrc, {
    filePath: srcPath,          // lets <mj-include> resolve the partials
    validationLevel: 'soft',
    minify: false,
  });
  let ok = true;
  if (errors && errors.length) {
    ok = false;
    for (const e of errors) console.error(`  ✗ ${name}: ${e.formattedMessage}`);
  }

  const erbMap = {};
  const previewMap = {};
  for (const [k, v] of Object.entries({ ...GLOBALS, ...tokens })) {
    erbMap[k] = v.erb;
    previewMap[k] = v.preview;
  }

  const erb = replaceTokens(html, erbMap);
  const preview = replaceTokens(html, previewMap);

  fs.mkdirSync(PREVIEW, { recursive: true });
  fs.writeFileSync(path.join(DIST, `${name}.html.erb`), erb.out);
  fs.writeFileSync(path.join(PREVIEW, `${name}.html`), preview.out);

  console.log(`  ✓ ${name}  ->  dist/${name}.html.erb  +  dist/preview/${name}.html`);
  const leftover = [...new Set([...erb.leftover, ...preview.leftover])];
  if (leftover.length) {
    ok = false;
    console.warn(`    ⚠ unresolved tokens: ${leftover.join(', ')}`);
  }
  return ok;
}

function buildAll() {
  console.log('Building Titan OS emails…');
  let ok = true;
  for (const [name, tokens] of Object.entries(EMAILS)) ok = buildOne(name, tokens) && ok;
  return ok;
}

const watching = process.argv.includes('--watch');
const ok = buildAll();
// Fail the process on compile errors / unresolved tokens so CI catches a broken build.
if (!ok && !watching) process.exit(1);

if (watching) {
  const chokidar = require('chokidar');
  console.log('Watching src/ for changes… (Ctrl+C to stop)');
  chokidar.watch(path.join(ROOT, 'src')).on('change', (f) => {
    console.log(`\nchanged: ${path.relative(ROOT, f)}`);
    try { buildAll(); } catch (e) { console.error(e.message); }
  });
}
