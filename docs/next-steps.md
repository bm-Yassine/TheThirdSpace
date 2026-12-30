# Going live, step by step

What only the owner's accounts can do, in order. Secret values go straight into
the site that needs them: never into a file here, and never into a chat. Button
names change now and then; the place to look stays the same.

| | Where | What | Time |
|---|---|---|---|
| 1 | Terminal | Put the app and its rules online | 5 min |
| 2 | Vercel | Two values and your name | 10 min |
| 3 | Stripe | One pretend payment on the live site | 10 min |
| 4 | Google Cloud | Restrict the key | 10 min |
| 5 | Firebase | App Check, first half | 10 min |
| 6 | Resend and Vercel | Emails | 15 min, then waiting |
| 7 | Stripe and Vercel | Real payments | When section 7 is settled |
| 8 | The app | Fill it and walk through it | Two weeks |

## 1. Terminal: put the app and its rules online

```bash
git push origin main
```

Wait until the newest deployment in Vercel says Ready, then:

```bash
npm run deploy:rules
```

If it asks whether to delete indexes that are not in the file, answer no.

**It worked if** you can host an activity with a price on the live site. The old
rules refuse one.

## 2. Vercel: two values and your name

1. Open [vercel.com](https://vercel.com) → project `third-space-app` → Settings →
   Environment Variables.
2. Add `MODERATOR_EMAILS`. The value is the email you sign in to the app with.
   Tick Production, choose the Secret type, save.
3. Run the command below. It copies a long random text without showing it.
4. Add `CRON_SECRET` the same way, and paste that text as the value.
5. Deployments → the newest one → the three dots → Redeploy. New values only
   reach new deployments.
6. Click your picture → Account Settings → fill in your name. It is empty at the
   moment: signing in with GitHub only brought the username.

```bash
openssl rand -hex 32 | pbcopy
```

**It worked if** thethirdspaceapp.com/moderation opens when you are signed in
with that address, once the address is confirmed.

Nothing to install from Vercel's marketplace for Stripe. The app talks to your
own Stripe account with your own keys, which are already in Vercel, and the euros
come from the app's code (`lib/money.ts`).

## 3. Stripe: one pretend payment on the live site

The site is in Stripe's test mode, so no card is really charged.

1. Open [dashboard.stripe.com](https://dashboard.stripe.com) and make sure you are
   in test mode (it may be called a sandbox).
2. Developers → Webhooks. There should be one address:
   `https://thethirdspaceapp.com/api/stripe-webhook`, listening to
   `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
   Add whichever of the two is missing.
3. On the live site, host an activity at €5.
4. In a private window, sign in with a second account and join it. On Stripe's
   page use card `4242 4242 4242 4242`, any future date, any three digits.
5. **It worked if** it says "You're in", the second account is on the list, and
   the address shows. In Stripe, Payments shows €5.00, and the webhook's page
   shows a delivery that succeeded.
6. Try once more with `4000 0000 0000 0002`. Stripe refuses that card, and nobody
   joins.
7. As the host, cancel the activity. The refund turns up on
   thethirdspaceapp.com/moderation: open it in Stripe, press Refund, then "I've
   refunded it" in the app.

Stripe sends no receipts in test mode. It will for real payments.

## 4. Google Cloud: restrict the key

This is what Google's warning emails were about.

1. Open [Google Cloud credentials](https://console.cloud.google.com/apis/credentials?project=thirdspace-8092b)
   and click the browser key.
2. **Application restrictions → Websites**, and add:
   - `thethirdspaceapp.com/*`
   - `*.thethirdspaceapp.com/*`
   - `thirdspace-8092b.firebaseapp.com/*` (the page behind the confirmation and
     password links)
3. **API restrictions → Restrict key**, and tick: Identity Toolkit, Token Service,
   Cloud Firestore, Cloud Storage for Firebase, Firebase Installations, Firebase
   App Check, Firebase Management.
4. Save, and wait five minutes.
5. On the live site: sign out, sign in with an email, sign in with Google, and
   open a password reset link.

If one of those fails, set the restriction back to None and say which.

After this, `npx expo start` on your own machine can't reach the real database.
Use `npm run local` or demo mode, or add `localhost:8081/*` to the list.

## 5. Firebase: App Check, first half

It keeps scripts from flooding the app.

1. Open [reCAPTCHA in Google Cloud](https://console.cloud.google.com/security/recaptcha?project=thirdspace-8092b)
   (it may be called Fraud Defense). Enable the API if it asks.
2. Create a key: type **Web**, domain `thethirdspaceapp.com`. Leave the checkbox
   challenge off, and don't add localhost.
3. Open [App Check in Firebase](https://console.firebase.google.com/project/thirdspace-8092b/appcheck)
   → Apps → the web app → reCAPTCHA Enterprise → paste the key → Save.
4. **Don't press Enforce.** It would lock everyone out until the app sends the
   proof. The key is public, so it can be shared for the code to be added.

Once that code is live and the App Check page shows verified requests, press
Enforce for Firestore, Storage and Authentication.

## 6. Resend and Vercel: emails

Confirmation and password emails already work: Firebase sends those. This is for
everything else: requests, answers, reminders, new messages, changed times.

1. Create an account at [resend.com](https://resend.com). The free plan sends 100
   emails a day and 3,000 a month.
2. Domains → Add Domain → `thethirdspaceapp.com`. Pick the European region if it
   is offered.
3. It lists a few DNS records. In Vercel, open Domains → `thethirdspaceapp.com` →
   DNS Records, and copy each one across exactly: type, name, value, and priority
   where there is one.
4. Back in Resend, start the verification. It usually takes about 15 minutes, and
   can take up to three days.
5. Create an API key there, add it in Vercel as `RESEND_API_KEY` the way you did
   in section 2, and redeploy.

**It worked if** the host gets an email when a second account asks to join one of
their activities.

## 7. Real payments

**Settle these first.** None of it is legal advice.

- **Vercel's free plan is for personal, non-commercial use** by its terms. Taking
  real payments needs the paid plan, Pro, at $20 a month.
- **You would be holding other people's ticket money.** In the EU that can need a
  licence. Ask an accountant or a lawyer, or have Stripe pay hosts directly
  (Stripe Connect), which is made for this and would have to be built.
- **The legal notice then needs a postal address and a phone number**, not only
  your name.
- **Whether you need a registered business** depends on where you live. Stripe
  tells you what it needs when you activate.

Then:

1. In the app, cancel the test activities from section 3, so nobody holds a place
   paid with pretend money.
2. In Stripe, activate the account: your country, identity, and bank account.
   Choose the country you live in. **It can't be changed afterwards.**
3. Leave test mode. Developers → API keys: copy the publishable key (`pk_live_…`)
   and the secret key (`sk_live_…`). The secret one is shown only once.
4. Developers → Webhooks → add the same address and the same two events as in
   section 3. The live one has its own signing secret (`whsec_…`).
5. In Vercel, replace the values of `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`,
   `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. All three together, or
   payments stop working. Then redeploy.
6. Pay for a €1 activity with your own card, check the list and the receipt, then
   refund it.

## 8. Fill it, then walk through it

Add 10 to 15 real activities over the next two or three weeks. Then, with a second
person and on two phones:

- [ ] They sign up and confirm their email
- [ ] They join one activity and ask to join another. You approve it
- [ ] They see the address only once they have a place
- [ ] You write to each other
- [ ] After it ends, you rate each other
- [ ] They report something, and it shows on the moderation page
