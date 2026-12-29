# Going live, step by step

What only the owner's accounts can do, in order. Secret values go straight into
the site that needs them: never into a file here, and never into a chat.

## 1. Put the app and its rules online

The new app and the new rules need each other, so do these one after the other.

```bash
git push origin main
```

```bash
firebase login
```

```bash
npm run deploy:rules
```

If it asks whether to delete indexes that are not in the file, answer no.

**It worked if** the newest deployment in Vercel says Ready, and
[the legal notice](https://thethirdspaceapp.com/legal?tab=notice) opens. The
old version doesn't have that page.

## 2. Two values in Vercel

Vercel → project `third-space-app` → Settings → Environment Variables → Add New.
Tick Production and choose the Secret type for both.

| Name | Value |
|---|---|
| `MODERATOR_EMAILS` | The email you sign in to the app with. Several can be separated by commas |
| `CRON_SECRET` | A long random text. The command below copies one to the clipboard; paste it into Vercel |

```bash
openssl rand -hex 32 | pbcopy
```

New values only reach new deployments. Do step 3 first if you are doing it the
same day, then redeploy once: Deployments → the newest → the three dots → Redeploy.

**It worked if** thethirdspaceapp.com/moderation opens when you are signed in
with that address, once the address is confirmed.

## 3. Email

Confirmation and password emails already work: Firebase sends those. This is for
everything else: requests, answers, reminders, the weekend ideas.

1. Create an account at [resend.com](https://resend.com). The free plan sends 100
   emails a day and 3,000 a month.
2. Domains → Add Domain → `thethirdspaceapp.com`. Pick the European region if it
   is offered.
3. It lists a few DNS records. The domain's DNS is managed in Vercel: Domains →
   `thethirdspaceapp.com` → DNS Records. Copy each one across exactly: type,
   name, value, and priority where there is one.
4. Back in Resend, start the verification. It usually takes about 15 minutes,
   and can take up to three days.
5. Create an API key there and add it in Vercel as `RESEND_API_KEY`, the same way
   as in step 2. Then redeploy.

**It worked if** the host gets an email when a second account asks to join one of
their activities.

## 4. Restrict the Firebase key

This is what Google's warning emails were about.

[Google Cloud credentials](https://console.cloud.google.com/apis/credentials?project=thirdspace-8092b)
→ the browser key.

- **Application restrictions → Websites**, and add:
  - `thethirdspaceapp.com/*`
  - `*.thethirdspaceapp.com/*`
  - `thirdspace-8092b.firebaseapp.com/*` (the page behind the confirmation and
    password links)
- **API restrictions → Restrict key**, and tick: Identity Toolkit, Token Service,
  Cloud Firestore, Cloud Storage for Firebase, Firebase Installations, Firebase
  App Check, Firebase Management.

It can take a few minutes to apply. Then, on the live site, sign out, sign in with
an email, sign in with Google, and open a password reset link. If one fails, set
the restriction back to None and say which.

After this, `npx expo start` on your own machine can't reach the real database.
Use `npm run local` or demo mode, or add `localhost:8081/*` to the list.

## 5. Keep scripts out (App Check)

1. [reCAPTCHA in Google Cloud](https://console.cloud.google.com/security/recaptcha?project=thirdspace-8092b)
   (it may be called Fraud Defense). Enable the API if it asks.
2. Create a key: type **Web**, domain `thethirdspaceapp.com`. Leave the checkbox
   challenge off, and don't add localhost.
3. [Firebase console](https://console.firebase.google.com/project/thirdspace-8092b/appcheck)
   → App Check → Apps → the web app → reCAPTCHA Enterprise → paste the key → Save.
4. **Don't press Enforce yet.** It would lock everyone out until the app sends the
   proof. The key is public, so it can be shared for the code to be added.

After that code is live and the App Check page shows verified requests, press
Enforce for Firestore, Storage and Authentication.

## 6. Check who Vercel thinks you are

The legal notice says a private individual publishes the site, without a name.
French law allows that for a site that isn't a business, as long as the host knows
who the publisher is. So check that the Vercel account holds your real name and
contact details. If the site ever earns money, the notice needs your name and
address. This is a reading of the law, not legal advice.

## 7. Fill it, then walk through it

Add 10 to 15 real activities over the next two or three weeks. Then, with a second
person and on two phones:

- [ ] They sign up and confirm their email
- [ ] They join one activity and ask to join another. You approve it
- [ ] They see the address only once they have a place
- [ ] You write to each other
- [ ] After it ends, you rate each other
- [ ] They report something, and it shows on the moderation page
