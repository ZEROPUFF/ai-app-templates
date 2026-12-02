import Dexie, { type EntityTable } from 'dexie'

import type { KeyValueRecord } from '@/types'

/**
 * Data-access layer (spec 5.5 / 11.2).
 *
 * ALL business data goes through this module (Dexie over IndexedDB).
 * Page components and stores must never touch Dexie / IndexedDB directly.
 * Simple configuration belongs in src/utils/storage.ts (Preferences),
 * never here.
 */
class AppDatabase extends Dexie {
  records!: EntityTable<KeyValueRecord, 'id'>

  constructor() {
    super('apkfactory-app')
    this.version(1).stores({
      records: '++id, &key, updatedAt',
    })
  }
}

export const db = new AppDatabase()

/** Repository stub — generated apps add one repository per entity here. */
export const recordsRepository = {
  async get(key: string): Promise<KeyValueRecord | undefined> {
    return db.records.where('key').equals(key).first()
  },

  async put(key: string, value: string): Promise<void> {
    const existing = await db.records.where('key').equals(key).first()
    if (existing?.id !== undefined) {
      await db.records.update(existing.id, { value, updatedAt: Date.now() })
    } else {
      await db.records.add({ key, value, updatedAt: Date.now() })
    }
  },

  async remove(key: string): Promise<void> {
    await db.records.where('key').equals(key).delete()
  },

  async list(): Promise<KeyValueRecord[]> {
    return db.records.toArray()
  },
}
