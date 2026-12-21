// Secret Santa 2026: sends the sign-in code emails through YOUR Gmail account.
// Setup (details in README):
//  1. script.google.com -> New project -> paste this file.
//  2. Project Settings -> Script properties -> add  KEY = a long random string (same value as GMAIL_SCRIPT_KEY on Render).
//  3. Deploy -> New deployment -> type "Web app" -> Execute as: Me -> Who has access: Anyone -> Deploy -> authorise.
//  4. Copy the Web app URL into GMAIL_SCRIPT_URL on Render.
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('KEY');
    if (!key || d.key !== key) return out({ ok: false, error: 'forbidden' });
    if (!d.to || !d.subject) return out({ ok: false, error: 'bad_request' });
    MailApp.sendEmail({ to: d.to, subject: d.subject, body: d.text || '', htmlBody: d.html || undefined, name: d.name || 'Secret Santa 2026' });
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
