import { useEffect, useState } from 'react';

import { dataService } from '../Backend/firebase';
import type { Trends } from './trends';

/** They change once a day. */
const FRESH_FOR = 60 * 60_000;
let cached: { at: number; value: Promise<Trends | null>; known?: Trends | null } | null = null;

/** What is popular. Undefined until the answer is in, null when there is none. */
export function useTrends(): Trends | null | undefined {
  const [trends, setTrends] = useState<Trends | null | undefined>(() => cached?.known);

  useEffect(() => {
    if (!cached || Date.now() - cached.at > FRESH_FOR) {
      // The feed does without them; the next screen asks again.
      const fresh: NonNullable<typeof cached> = {
        at: Date.now(),
        value: dataService.getTrends().catch(() => ((cached = null), null)),
      };
      fresh.value.then((value) => (fresh.known = value));
      cached = fresh;
    }
    let active = true;
    cached.value.then((value) => active && setTrends(value));
    return () => {
      active = false;
    };
  }, []);

  return trends;
}
