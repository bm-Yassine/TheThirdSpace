import { FieldValue } from 'firebase-admin/firestore';

/**
 * Enough of the Admin SDK to run the server's transactions against memory.
 *
 * It keeps the two rules of Firestore transactions that code most easily gets
 * wrong: every read must come before the first write, and nothing is written
 * if the function throws.
 */
type Data = Record<string, any>;

const incrementOf = (value: any): number | null => {
  if (!(value instanceof FieldValue)) return null;
  return (value as any).operand ?? null;
};

const merged = (current: Data | undefined, changes: Data): Data => {
  const next = { ...(current || {}) };
  for (const [key, value] of Object.entries(changes)) {
    const by = incrementOf(value);
    if (key.includes('.')) {
      const [field, inner] = key.split('.');
      next[field] = { ...next[field], [inner]: value };
      continue;
    }
    next[key] = by === null ? value : Number(next[key] || 0) + by;
  }
  return next;
};

export const fakeFirestore = (seed: Record<string, Data> = {}) => {
  const store = new Map<string, Data>(Object.entries(seed).map(([path, data]) => [path, { ...data }]));
  let nextId = 1;

  const snapshot = (ref: any) => ({
    ref,
    id: ref.id,
    exists: store.has(ref.path),
    data: () => (store.has(ref.path) ? { ...store.get(ref.path)! } : undefined),
    get: (field: string) => store.get(ref.path)?.[field],
  });

  const doc = (path: string): any => ({
    path,
    id: path.split('/').pop(),
    collection: (name: string) => collection(`${path}/${name}`),
    get parent() {
      const above = path.split('/').slice(0, -2);
      return { parent: above.length ? doc(above.join('/')) : null };
    },
    get: async () => snapshot(doc(path)),
    set: async (data: Data, options?: { merge?: boolean }) => {
      store.set(path, options?.merge ? merged(store.get(path), data) : merged(undefined, data));
    },
    update: async (data: Data) => {
      if (!store.has(path)) throw new Error(`No document to update: ${path}`);
      store.set(path, merged(store.get(path), data));
    },
    delete: async () => void store.delete(path),
  });

  const collection = (path: string, filters: [string, string, any][] = []): any => ({
    doc: (id?: string) => doc(`${path}/${id ?? `auto${nextId++}`}`),
    where: (field: string, operator: string, value: any) =>
      collection(path, [...filters, [field, operator, value]]),
    limit: () => collection(path, filters),
    get: async () => {
      const depth = path.split('/').length + 1;
      const docs = [...store.keys()]
        .filter((key) => key.startsWith(`${path}/`) && key.split('/').length === depth)
        .filter((key) =>
          filters.every(([field, operator, value]) => {
            const actual = field.split('.').reduce((from: any, part) => from?.[part], store.get(key)!);
            if (operator === '==') return actual === value;
            if (operator === 'array-contains') return Array.isArray(actual) && actual.includes(value);
            if (operator === '>=') return actual >= value;
            if (operator === '<') return actual < value;
            throw new Error(`Unsupported operator ${operator}`);
          })
        )
        .map((key) => snapshot(doc(key)));
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  });

  return {
    collection,
    collectionGroup: (name: string) => ({
      where: (field: string, _: string, value: any) => ({
        get: async () => ({
          docs: [...store.keys()]
            .filter((key) => key.split('/').at(-2) === name)
            .filter((key) => field.split('.').reduce((from: any, part) => from?.[part], store.get(key)!) === value)
            .map((key) => snapshot(doc(key))),
        }),
      }),
    }),
    runTransaction: async (run: (transaction: any) => Promise<any>) => {
      const writes: (() => Promise<void>)[] = [];
      const result = await run({
        get: async (target: any) => {
          if (writes.length) throw new Error('Transaction reads must come before writes');
          return target.get();
        },
        set: (ref: any, data: Data, options?: any) => void writes.push(() => ref.set(data, options)),
        update: (ref: any, data: Data) => void writes.push(() => ref.update(data)),
        delete: (ref: any) => void writes.push(() => ref.delete()),
      });
      for (const write of writes) await write();
      return result;
    },
    read: (path: string) => store.get(path),
    list: (prefix: string) =>
      [...store.entries()].filter(([path]) => path.startsWith(prefix)).map(([, data]) => data),
  };
};
