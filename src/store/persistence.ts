import { type IDBPDatabase, openDB } from 'idb';
import type { Settings } from '@/types/models';
import { accounts, rules, settings, statements, txns } from './index';

const DB_NAME = 'kharcha_local_db';
const DB_VERSION = 1;

export const DEFAULT_PERSISTED_SETTINGS: Settings = {
  persistence: 'session',
  theme: 'system',
  hideIgnoredRows: false,
  unusualMultiplier: 3,
};

interface KharchaSchema {
  accounts: { key: string; value: any };
  statements: { key: string; value: any };
  txns: { key: string; value: any };
  rules: { key: string; value: any };
  settings: { key: string; value: any };
}

let dbPromise: Promise<IDBPDatabase<KharchaSchema>> | null = null;
// Serialized write queue prevents concurrent IndexedDB clear/put race conditions
let writeQueue: Promise<void> = Promise.resolve();

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<KharchaSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('accounts'))
          db.createObjectStore('accounts', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('statements'))
          db.createObjectStore('statements', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('txns')) db.createObjectStore('txns', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('rules'))
          db.createObjectStore('rules', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      },
    });
  }
  return dbPromise;
}

export function hydrateSettings(raw: Partial<Settings> | undefined | null): Settings {
  const merged: Settings = {
    ...DEFAULT_PERSISTED_SETTINGS,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };

  if (merged.persistence !== 'device' && merged.persistence !== 'session') {
    merged.persistence = 'session';
  }
  if (merged.theme !== 'light' && merged.theme !== 'dark' && merged.theme !== 'system') {
    merged.theme = 'system';
  }
  merged.hideIgnoredRows = Boolean(merged.hideIgnoredRows);
  if (
    typeof merged.unusualMultiplier !== 'number' ||
    !Number.isFinite(merged.unusualMultiplier) ||
    merged.unusualMultiplier < 1 ||
    merged.unusualMultiplier > 20
  ) {
    merged.unusualMultiplier = 3;
  }

  return merged;
}

export function saveToDB(): Promise<void> {
  if (settings.value.persistence !== 'device') return Promise.resolve();
  if (typeof indexedDB === 'undefined') return Promise.resolve();

  const snapshot = {
    accounts: [...accounts.value],
    statements: [...statements.value],
    txns: [...txns.value],
    rules: [...rules.value],
    settings: { ...settings.value },
  };

  writeQueue = writeQueue
    .then(async () => {
      // Re-check persistence right before writing in case user switched back to session-only
      if (settings.value.persistence !== 'device') return;
      const db = await getDB();
      const tx = db.transaction(
        ['accounts', 'statements', 'txns', 'rules', 'settings'],
        'readwrite',
      );

      await tx.objectStore('accounts').clear();
      for (const a of snapshot.accounts) await tx.objectStore('accounts').put(a);

      await tx.objectStore('statements').clear();
      for (const s of snapshot.statements) await tx.objectStore('statements').put(s);

      await tx.objectStore('txns').clear();
      for (const t of snapshot.txns) await tx.objectStore('txns').put(t);

      await tx.objectStore('rules').clear();
      for (const r of snapshot.rules) await tx.objectStore('rules').put(r);

      await tx.objectStore('settings').put(snapshot.settings, 'app_settings');
      await tx.done;
    })
    .catch((err) => {
      console.error('Failed to persist to IndexedDB:', err);
    });

  return writeQueue;
}

export async function loadFromDB(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await getDB();
    const loadedSettings = await db.get('settings', 'app_settings');
    if (loadedSettings?.persistence !== 'device') {
      return false;
    }

    settings.value = hydrateSettings(loadedSettings);
    accounts.value = await db.getAll('accounts');
    statements.value = await db.getAll('statements');
    txns.value = await db.getAll('txns');
    rules.value = await db.getAll('rules');
    return statements.value.length > 0;
  } catch (err) {
    console.error('Failed to load from IndexedDB:', err);
    return false;
  }
}

export function clearDB(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();

  writeQueue = writeQueue
    .then(async () => {
      const db = await getDB();
      const tx = db.transaction(
        ['accounts', 'statements', 'txns', 'rules', 'settings'],
        'readwrite',
      );
      await tx.objectStore('accounts').clear();
      await tx.objectStore('statements').clear();
      await tx.objectStore('txns').clear();
      await tx.objectStore('rules').clear();
      await tx.objectStore('settings').clear();
      await tx.done;
    })
    .catch((err) => {
      console.error('Failed to clear IndexedDB:', err);
    });

  return writeQueue;
}
