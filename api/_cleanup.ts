import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';

/**
 * Takes distances out of feed records made before 30 December 2026.
 *
 * They kept how near each activity was, and a few of those give away where someone
 * is. Everything else in them stays: people's feeds learn from it. Runs with the
 * daily job until a week has passed and nothing is left, for tabs still open on the
 * old version, and then never again. This file can go once `upkeep/distances` says
 * finished.
 */
const WEEK = 7 * 86_400_000;
const PAGE = 300;
/** What a distance weighed in the total, in every version that stored one. */
const WEIGHT = 2.2;

export const withoutDistance = (row: any) => {
  const { score, features, ...rest } = row;
  if (typeof score !== 'number' && features?.proximity === undefined) return row;
  const { proximity, ...others } = features ?? {};
  return {
    ...rest,
    ...(features ? { features: others } : {}),
    // The total had it mixed in. Without the parts it can't be taken out again.
    ...(typeof score === 'number' && typeof proximity === 'number' ? { total: score - WEIGHT * proximity } : {}),
  };
};

export const forgetDistances = async (db: Firestore, now: Date): Promise<number | 'finished'> => {
  const marker = db.collection('upkeep').doc('distances');
  const state = (await marker.get()).data();
  if (state?.finished) return 'finished';

  let cleaned = 0;
  let last: QueryDocumentSnapshot | undefined;
  do {
    const records = db.collectionGroup('signals').limit(PAGE);
    const { docs } = await (last ? records.startAfter(last) : records).get();
    await Promise.all(
      docs.map(async (doc) => {
        const rows: any[] = doc.data().events ?? [];
        const kept = rows.map(withoutDistance);
        if (kept.every((row, index) => row === rows[index])) return;
        // Not put back if its owner has just deleted their account.
        await doc.ref.update({ events: kept }).catch((error) => {
          if (error?.code !== 5) throw error;
        });
        cleaned += 1;
      })
    );
    last = docs.length === PAGE ? docs[PAGE - 1] : undefined;
  } while (last);

  const since = state?.since ?? now.getTime();
  await marker.set({ since, finished: cleaned === 0 && now.getTime() - since >= WEEK });
  return cleaned;
};
