import type { Config } from '../config.js';

// ---------------------------------------------------------------------------
//  TEMPLATE legal pages. They describe what this app actually does, but they are
//  NOT legal advice: have a lawyer review them before you publish the app.
// ---------------------------------------------------------------------------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const LEGAL_LAST_UPDATED = '2026-11-08';

function layout(c: Config, title: string, body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} - ${esc(c.appName)}</title>
<style>
 body{font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:0 auto;padding:24px 18px 64px;color:#1b1f24;background:#fff}
 h1{font-size:28px;margin-top:0} h2{font-size:20px;margin-top:32px} a{color:#2b6cb0}
 nav{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:24px;font-size:14px}
 table{border-collapse:collapse;width:100%;font-size:14px} td,th{border:1px solid #d0d7de;padding:6px 8px;text-align:left;vertical-align:top}
 .muted{color:#57606a;font-size:14px}
 @media (prefers-color-scheme:dark){body{background:#0d1117;color:#e6edf3} a{color:#79b8ff} td,th{border-color:#30363d} .muted{color:#9da7b3}}
</style></head><body>
<nav><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Use</a><a href="/delete-account">Delete account</a><a href="/support">Support</a></nav>
<h1>${esc(title)}</h1><p class="muted">Last updated: ${LEGAL_LAST_UPDATED}</p>
${body}
</body></html>`;
}

export function privacyPage(c: Config): string {
  const app = esc(c.appName);
  const co = esc(c.companyName);
  const mail = esc(c.contactEmail);
  return layout(
    c,
    'Privacy Policy',
    `
<p>This policy explains how <strong>${co}</strong> ("we", "us"), ${esc(c.companyAddress)}, processes personal data when you use the ${app} mobile app (the "App") and its servers. Contact: <a href="mailto:${mail}">${mail}</a>.</p>

<h2>1. Data we process</h2>
<table>
<tr><th>Data</th><th>Why</th><th>Legal basis (GDPR)</th></tr>
<tr><td><strong>Anonymous account ID</strong> (random UUID) and the access token stored on your device</td><td>To identify your account, restore your progress and unlock your purchase</td><td>Contract (Art. 6(1)(b))</td></tr>
<tr><td><strong>Settings</strong>: explanation language, starting level, daily word goal</td><td>To personalise lessons</td><td>Contract</td></tr>
<tr><td><strong>Learning progress</strong>: which words you completed and when (week collections)</td><td>To provide weekly collections and games, and to back up progress</td><td>Contract</td></tr>
<tr><td><strong>Email address and password</strong> (only if you create a login; the password is stored as a salted hash that we cannot read)</td><td>To sign you in on your devices and to link Premium to your account</td><td>Contract (Art. 6(1)(b))</td></tr>
<tr><td><strong>Purchase status</strong> (premium yes/no, purchase receipt handled by the Apple App Store / Google Play and RevenueCat)</td><td>To remove ads after a purchase and to restore it</td><td>Contract; legal obligation (accounting)</td></tr>
<tr><td><strong>Technical data</strong>: IP address, request time, app version, OS (server logs)</td><td>Security, abuse prevention, debugging. Logs are kept up to 30 days</td><td>Legitimate interest (Art. 6(1)(f))</td></tr>
<tr><td><strong>Name of the app that is open</strong> (Android only, only if you switch on <em>Settings &rarr; Focus</em> and grant "Usage access")</td><td>To show a break reminder when you have spent the time you chose in the apps you chose. The check runs on your device; the app name is compared with your list and is <strong>not stored, logged or sent to us or anyone else</strong></td><td>Consent (Art. 6(1)(a)); you can switch it off at any time</td></tr>
<tr><td><strong>Web address shown in your browser, and which screen of Instagram, YouTube or Facebook is open</strong> (Android only, only if you add sites to <em>Settings &rarr; Blocker</em> and switch on NoRot in "Accessibility")</td><td>To block the sites or sections (for example Reels or Shorts) that you chose. The check runs on your device; the address is compared with your list and is <strong>not stored, logged or sent to us or anyone else</strong></td><td>Consent (Art. 6(1)(a)); you can switch it off at any time</td></tr>
<tr><td><strong>Names of the servers the apps you chose want to reach</strong> (Android only, only if you switch on <em>Hide pictures &amp; videos</em>)</td><td>On your phone only: compared with a fixed list of picture / video servers. Never stored or sent.</td><td>Hiding pictures and videos</td></tr>
<tr><td><strong>Advertising data</strong> collected by Google AdMob on free accounts: advertising ID, IP address, device and app information, ad interactions</td><td>To show and measure ads</td><td>Consent (Art. 6(1)(a)) where required; you can change your choice in Settings</td></tr>
</table>
<p>Videos and subtitle files you open with the "Watch with subtitles" feature are read on your device only; they are never uploaded to us. Word lookups from subtitles happen offline on your device. Cards you create yourself (words, meanings, example sentences and pictures you choose from your gallery) are stored only on your device and are never uploaded; they are deleted when you delete your account or the app.</p>
<p>We do <strong>not</strong> ask for your name, phone number, contacts, precise location, photos or microphone. Reminder notifications are scheduled locally on your device; no notification content is sent to us.</p>
<p><strong>Focus reminders (Android, optional).</strong> If you turn on "Warn me when I scroll too long", ${app} asks you to allow Android's "Usage access" and runs a small background service (a permanent low-priority notification is shown while it runs). It only learns which app is in front and adds up the minutes spent in the apps you selected, so it can remind you to take a break. It does not read what is on screen, what you type or any content inside other apps, and nothing from this check leaves your device. You can switch it off in <em>Settings &rarr; Focus</em> or withdraw the permission in your phone's system settings at any time.</p>
<p><strong>Blocker (Android, optional).</strong> If you add sites to the block list, ${app} asks you to switch it on in Android's "Accessibility" settings. While it is on, it reads only the address bar of supported browsers and the names of screen elements in Instagram, YouTube and Facebook, so it can recognise a blocked site or a Reels / Shorts screen and close it. It does not read your messages or what you type, does not keep a history and does not send anything anywhere. You can switch it off in ${app} or in Android's Accessibility settings at any time.</p>
<p><strong>Hide pictures &amp; videos (Android, optional).</strong> This uses Android's VPN feature, but nothing leaves your phone through ${app}. Only the apps you choose are affected, and only their name look-ups (DNS) pass through ${app}: when such an app asks for a known picture or video server, ${app} answers "not found"; every other look-up is passed on to your normal DNS server unchanged. Your traffic itself does not go through ${app}. Nothing is logged, stored or sent; ${app} only counts how many look-ups it stopped, on the phone. You can switch it off at any time in the app or in Android's VPN settings.</p>

<h2>2. Advertising (free version)</h2>
<p>The free version shows a full-screen ad after every 10 new words. Ads are provided by Google AdMob. Where required by law (EEA, UK, Switzerland) we ask for your consent through Google's consent form before personalised ads are loaded. On iOS we also ask for permission under Apple's App Tracking Transparency framework; if you decline, ads are not personalised using the advertising ID. You can review or withdraw your choice at any time in <em>Settings &rarr; Privacy &amp; ads</em>. Learn more in <a href="https://policies.google.com/technologies/partner-sites">Google's explanation of how it uses data</a>.</p>
<p>Buying the one-time <strong>Premium</strong> upgrade removes ads. Premium accounts do not load ads.</p>

<h2>3. Who receives data (processors)</h2>
<ul>
<li><strong>Hosting / database provider</strong> of our servers (${co} chooses the region; see section 5).</li>
<li><strong>RevenueCat, Inc.</strong> - manages in-app purchase status (receives your anonymous account ID and purchase data).</li>
<li><strong>Apple App Store / Google Play</strong> - process payments; we never see your payment card.</li>
<li><strong>Google Ireland Ltd / Google LLC (AdMob)</strong> - advertising for free accounts.</li>
</ul>
<p>We do not sell your personal data.</p>

<h2>4. Retention and deletion</h2>
<p>We keep account and progress data while your account exists. You can delete your account at any time in <em>Settings &rarr; Delete account</em> (see also <a href="/delete-account">how to delete your account</a>). Deletion removes your account, settings and progress from our servers immediately; backups are overwritten within 35 days. Records of purchases may be kept without a link to your account where the law requires us to keep accounting records.</p>

<h2>5. International transfers</h2>
<p>Some processors (for example Google and RevenueCat) are located in or access data from the United States. Where required we rely on the EU-US Data Privacy Framework or Standard Contractual Clauses.</p>

<h2>6. Your rights</h2>
<p>Depending on where you live (EU/EEA, UK, California and others) you have the right to access, correct, delete and export your data, to object to or restrict processing, to withdraw consent at any time, and to lodge a complaint with your data-protection authority. Write to <a href="mailto:${mail}">${mail}</a> and include your Account ID (Settings &rarr; Account). California residents: we do not "sell" or "share" personal information for cross-context behavioural advertising except through the advertising partner described above, which you can opt out of in Settings.</p>

<h2>7. Children</h2>
<p>${app} is not directed to children under 13 (or under 16 where the law of your country sets a higher age for digital consent). We do not knowingly collect data from them. If you believe a child has used the App, contact us and we will delete the data.</p>

<h2>8. Security</h2>
<p>Data is transmitted over HTTPS. Access tokens are stored in the secure storage of your device (Keychain / Keystore). No system is 100% secure.</p>

<h2>9. Changes</h2>
<p>We will update this page when our practices change and, for material changes, inform you in the App.</p>

<h2>10. Contact</h2>
<p>${co}, ${esc(c.companyAddress)} &middot; <a href="mailto:${mail}">${mail}</a></p>`,
  );
}

export function termsPage(c: Config): string {
  const app = esc(c.appName);
  const co = esc(c.companyName);
  const mail = esc(c.contactEmail);
  return layout(
    c,
    'Terms of Use',
    `
<p>These terms govern your use of the ${app} app provided by <strong>${co}</strong>. By installing or using the App you agree to them.</p>

<h2>1. The service</h2>
<p>${app} helps you learn vocabulary with daily word lists, example sentences, weekly collections and games. Learning content is provided for educational purposes and may contain errors; we do not guarantee that you will reach a particular proficiency level.</p>

<h2>2. Free version and Premium</h2>
<p>The free version is supported by advertising (a full-screen ad after every 10 new words). <strong>Premium</strong> is a one-time, non-subscription purchase that removes ads for your account. Prices are shown in the App in your local currency before you buy. Payment is handled by Apple or Google; refunds are handled according to their policies. You can restore a previous purchase in the App ("Restore purchases"). Premium is tied to your store account and the ${app} account on which it was activated; we may adjust or discontinue features, but we will not remove ads from paying users while the App is offered.</p>

<h2>3. Your account</h2>
<p>An anonymous account is created when you first open the App. You can turn it into an account with an email address and password; keep your password secret and use an email address that belongs to you. If you delete the App data or your device without a store backup, you may lose access to the account; purchases can still be restored through your store account.</p>

<h2>4. Acceptable use</h2>
<p>Do not reverse engineer, scrape or redistribute the content, interfere with the service, or use the App unlawfully. We may suspend accounts that abuse the service.</p>

<h2>5. Intellectual property</h2>
<p>The App, its design and its content are owned by ${co} or its licensors and are licensed to you for personal, non-commercial use.</p>

<h2>6. Warranty and liability</h2>
<p>The App is provided "as is". To the extent permitted by law we are not liable for indirect or consequential damages, and our total liability is limited to the amount you paid for the App in the 12 months before the claim. Nothing in these terms limits liability that cannot be limited by law, or your statutory consumer rights.</p>

<h2>7. Apple-specific terms</h2>
<p>These terms are between you and ${co}, not Apple. Apple has no obligation to provide maintenance or support, and is a third-party beneficiary of these terms for iOS users. The Apple Media Services terms and the standard licensed-application end-user licence agreement apply to the iOS app.</p>

<h2>8. Changes and termination</h2>
<p>We may update these terms; continued use after an update means you accept it. You can stop using the App and delete your account at any time.</p>

<h2>9. Governing law</h2>
<p>Replace this paragraph with the governing law and venue of your country (consumer protection laws of your country of residence remain unaffected).</p>

<h2>10. Contact</h2>
<p><a href="mailto:${mail}">${mail}</a></p>`,
  );
}

export function deleteAccountPage(c: Config): string {
  const app = esc(c.appName);
  const mail = esc(c.contactEmail);
  return layout(
    c,
    'Delete your account',
    `
<p>You can delete your ${app} account and all associated data in two ways.</p>

<h2>Option 1 - inside the app (instant)</h2>
<ol><li>Open ${app}</li><li>Go to <strong>Settings</strong></li><li>Tap <strong>Delete account</strong> and confirm</li></ol>

<h2>Option 2 - by email</h2>
<p>If you no longer have the app, email <a href="mailto:${mail}?subject=Delete%20my%20${encodeURIComponent(c.appName)}%20account">${mail}</a> with the subject "Delete my account" and, if you can, your Account ID (shown in Settings &rarr; Account). We will delete your data within 30 days and confirm by email.</p>

<h2>What is deleted</h2>
<ul>
<li>Your account (including your email address and password hash, if you created a login), settings and learning progress (week collections) - deleted immediately; backups are overwritten within 35 days.</li>
<li>Server logs containing your IP address are removed automatically after 30 days.</li>
</ul>
<h2>What is not deleted</h2>
<ul>
<li>Purchases are stored by Apple / Google. Deleting your account does not cancel or refund them; you can request refunds from the store.</li>
<li>Records we must keep by law (for example accounting records of purchases), stored without a link to your account.</li>
<li>Data held by Google AdMob under Google's own policies (manage it at <a href="https://myadcenter.google.com">myadcenter.google.com</a>).</li>
</ul>`,
  );
}

export function supportPage(c: Config): string {
  const app = esc(c.appName);
  const mail = esc(c.contactEmail);
  return layout(
    c,
    'Support',
    `
<p>Need help with ${app}? Email <a href="mailto:${mail}">${mail}</a>. Please include your Account ID (Settings &rarr; Account), your phone model and OS version. We usually reply within 2 business days.</p>
<h2>Frequently asked</h2>
<p><strong>I bought Premium but still see ads.</strong> Open Settings &rarr; <em>Restore purchases</em> while signed in to the same App Store / Google Play account you used to buy.</p>
<p><strong>How do I delete my data?</strong> See <a href="/delete-account">Delete your account</a>.</p>
<p><strong>How do I change my ad choices?</strong> Settings &rarr; Privacy &amp; ads.</p>`,
  );
}
