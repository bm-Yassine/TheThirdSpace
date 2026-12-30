/**
 * The whole site on this machine, on a throwaway database with a few people and
 * activities already in it. `npm run local` builds it and starts this.
 */
import { join } from 'node:path';

import { PASSWORD, as, auth, dataService, emailOf, getAdminDb, inHours, plan, signUp, wipe } from './client';
import { startServer } from './server';
import { startStripe } from './stripe';

const PORT = 5055;
const API = 5056;

const cover = (id: string) => `https://images.unsplash.com/${id}?w=1000&h=1500&fit=crop&auto=format&q=80`;
const area = (location: string, address: string, part: string, latitude: number, longitude: number) => ({
  location, address: `${address}, ${part}`, area: part, latitude, longitude,
});

const seed = async () => {
  await wipe();
  // Sam is for signing in as; the others are there to meet.
  for (const name of ['Sam', 'Nora', 'Theo']) await signUp(name);

  await as('Nora');
  const by = { uid: auth.currentUser!.uid, name: 'Nora', photoURL: null };
  await dataService.createEvent(plan('Picnic by the canal', {
    organizer: by, outdoors: true, maxAttendees: 8, startsAt: inHours(26), type: 'Outdoor',
    description: 'Bread, cheese, and whoever turns up.', tags: ['Picnic', 'Outdoor'],
    imageUrl: cover('photo-1504674900247-0877df9cc836'),
    place: area('Quai de Valmy', '132 Quai de Valmy', 'Quartier de l’Hôpital-Saint-Louis, 75010 Paris', 48.8721, 2.3654),
  }));
  await dataService.createEvent(plan('Six people, one lasagne', {
    organizer: by, requiresApproval: true, maxAttendees: 6, startsAt: inHours(50),
    description: 'At my place. I cook, you talk.', imageUrl: cover('photo-1551183053-bf91a1d81141'),
    place: area('Nora’s flat', '8 Rue Oberkampf', 'Quartier Saint-Ambroise, 75011 Paris', 48.8648, 2.3786),
  }));
  await dataService.createEvent(plan('Natural wine, five glasses', {
    organizer: by, cost: 12, maxAttendees: 2, startsAt: inHours(74), tags: ['Wine', 'Tasting'],
    description: 'Five bottles, one table. The price covers the wine.', imageUrl: cover('photo-1510812431401-41d2bd2722f3'),
    place: area('La Cave', '20 Rue de la Roquette', 'Quartier de la Roquette, 75011 Paris', 48.8541, 2.3722),
  }));
  const walk = await dataService.createEvent(plan('Photography walk', {
    organizer: by, outdoors: true, startsAt: inHours(30), type: 'Arts & Culture', tags: ['Photography', 'Walking'],
    description: 'Phones welcome.', imageUrl: cover('photo-1452587925148-ce544e77e70d'),
    place: area('Place des Vosges', '1 Place des Vosges', 'Quartier de l’Arsenal, 75004 Paris', 48.8555, 2.3656),
  }));
  for (const name of ['Sam', 'Theo']) {
    await as(name);
    await dataService.joinEvent(walk);
  }
  // Over since this morning, so there is something to rate.
  await getAdminDb().doc(`events/${walk}`).update({ startsAt: inHours(-6), endsAt: inHours(-4) });
  await as(null);
};

(async () => {
  // Seeding goes through the functions, on the port the tests use too.
  const api = await startServer(API);
  await seed();
  api.close();
  await startServer(PORT, join(__dirname, '..', '.local', 'site'));
  await startStripe(`http://127.0.0.1:${PORT}/api/stripe-webhook`);
  console.log(`\nReady: http://localhost:${PORT}\nSign in as ${emailOf('Sam')} (or nora, theo) with the password in local/client.ts: ${PASSWORD}`);
  console.log('Links from confirmation emails are printed here. Stop with Ctrl-C.\n');

  // No email is really sent, so the links are shown instead.
  const seen = new Set<string>();
  const codes = `http://127.0.0.1:9099/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/oobCodes`;
  const show = async (say: boolean) => {
    const { oobCodes = [] } = await (await fetch(codes)).json();
    for (const { oobLink, email, requestType } of oobCodes) {
      if (!seen.has(oobLink) && say) console.log(`${requestType} for ${email}\n  ${oobLink}`);
      seen.add(oobLink);
    }
  };
  await show(false);
  setInterval(() => show(true).catch(() => undefined), 1500);
})();
