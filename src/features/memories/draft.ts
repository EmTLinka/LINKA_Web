import { MOODS, type Mood } from '../../lib/i18n/journeyMessages.ts'
import { proposalKindOf, type ProposalKind } from '../journey/proposalKind.ts'

/**
 * An unfinished journal entry, kept on this device only.
 *
 * It is not a memory yet: nothing is written to the account until the person
 * saves. It lasts 30 days from the last change, then the home notice and the
 * form both let it go. Photos stay beside the words, in this browser's
 * database, because a file cannot live in the small text store. Signing out,
 * or a different person signing in, drops every draft on this device.
 */
export const MEMORY_DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000

const TEXT_KEY = 'linka.memory-draft.v1.'
const DB_NAME = 'linka-memory-draft'
const STORE = 'photos'

export type MemoryDraftFields = {
  placeId: string | null
  label: string
  /** Kind of a new place. Empty until they choose one. */
  proposalKind: ProposalKind | null
  precision: 'day' | 'month' | 'year'
  date: string
  mood: Mood | null
  note: string
  idea: string
  sendAnon: boolean
  /** Photographs offered to the LINKA place. Only kept when a place is chosen. */
  shared: boolean
}

export type MemoryDraftText = MemoryDraftFields & {
  updatedAt: number
  photoCount: number
}

type StoredPhoto = { name: string; type: string; blob: Blob }

const listeners = new Set<() => void>()
const cache = new Map<string, { raw: string | null; value: MemoryDraftText | null }>()

export function memoryDraftHasContent(input: MemoryDraftFields & { photoCount: number }): boolean {
  return Boolean(
    input.placeId ||
      input.label.trim() ||
      input.proposalKind ||
      input.date.trim() ||
      input.mood ||
      input.note.trim() ||
      input.idea.trim() ||
      input.sendAnon ||
      input.photoCount > 0,
  )
}

/** True once `now` is 30 days or more after the last change. */
export function memoryDraftExpired(updatedAt: number, now: number): boolean {
  return now - updatedAt >= MEMORY_DRAFT_TTL_MS
}

export function parseMemoryDraft(raw: string | null, now = Date.now()): MemoryDraftText | null {
  if (!raw) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  const updatedAt = typeof row.updatedAt === 'number' ? row.updatedAt : Number.NaN
  if (!Number.isFinite(updatedAt) || memoryDraftExpired(updatedAt, now)) return null
  const precision = row.precision === 'month' || row.precision === 'year' ? row.precision : 'day'
  const mood = typeof row.mood === 'string' && (MOODS as readonly string[]).includes(row.mood) ? (row.mood as Mood) : null
  const photoCount = typeof row.photoCount === 'number' && row.photoCount > 0 ? Math.min(10, Math.floor(row.photoCount)) : 0
  const draft: MemoryDraftText = {
    placeId: typeof row.placeId === 'string' && row.placeId ? row.placeId : null,
    label: typeof row.label === 'string' ? row.label.slice(0, 120) : '',
    proposalKind: proposalKindOf(row.proposalKind),
    precision,
    date: typeof row.date === 'string' ? row.date.slice(0, 10) : '',
    mood,
    note: typeof row.note === 'string' ? row.note.slice(0, 4000) : '',
    idea: typeof row.idea === 'string' ? row.idea.slice(0, 200) : '',
    sendAnon: row.sendAnon === true,
    shared: row.shared === true,
    updatedAt,
    photoCount,
  }
  return memoryDraftHasContent(draft) ? draft : null
}

export function subscribeMemoryDraft(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function emit() {
  for (const listener of listeners) listener()
}

function textKey(userId: string) {
  return `${TEXT_KEY}${userId}`
}

/** The signed-in person's draft, or null. The same stored text returns the same object. */
export function memoryDraftSnapshot(userId: string | null, now = Date.now()): MemoryDraftText | null {
  if (!userId || typeof localStorage === 'undefined') return null
  let raw: string | null
  try {
    raw = localStorage.getItem(textKey(userId))
  } catch {
    return null
  }
  const hit = cache.get(userId)
  if (hit && hit.raw === raw) return hit.value && memoryDraftExpired(hit.value.updatedAt, now) ? null : hit.value
  const value = parseMemoryDraft(raw, now)
  cache.set(userId, { raw, value })
  return value
}

export function writeMemoryDraftText(userId: string, fields: MemoryDraftFields, photoCount: number): void {
  if (!memoryDraftHasContent({ ...fields, photoCount })) {
    discardMemoryDraft(userId)
    return
  }
  const value: MemoryDraftText = { ...fields, photoCount, updatedAt: Date.now() }
  const raw = JSON.stringify(value)
  try {
    localStorage.setItem(textKey(userId), raw)
  } catch {
    return
  }
  cache.set(userId, { raw, value })
  emit()
}

export function discardMemoryDraft(userId: string): void {
  try {
    localStorage.removeItem(textKey(userId))
  } catch {
    // A private window that refuses storage still has nothing to show.
  }
  cache.delete(userId)
  emit()
  void deleteDraftPhotos(userId).catch(() => {})
}

/**
 * Drops every account's unfinished entry on this device: the text keys and
 * the photograph database. A shared device must not keep them after sign-out.
 */
export function discardAllMemoryDrafts(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const keys: string[] = []
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i)
        if (key?.startsWith(TEXT_KEY)) keys.push(key)
      }
      for (const key of keys) localStorage.removeItem(key)
    }
  } catch {
    // A private window that refuses storage still has nothing to show.
  }
  cache.clear()
  emit()
  void deleteDraftDatabase().catch(() => {})
}

/** Drops a stored draft once its 30 days are over, including its photos. */
export function purgeExpiredMemoryDraft(userId: string, now = Date.now()): void {
  if (typeof localStorage === 'undefined') return
  let raw: string | null
  try {
    raw = localStorage.getItem(textKey(userId))
  } catch {
    return
  }
  if (raw && !parseMemoryDraft(raw, now)) discardMemoryDraft(userId)
}

export async function loadDraftPhotos(userId: string): Promise<File[]> {
  try {
    const rows = await withStore('readonly', (store) => requestOf<StoredPhoto[] | undefined>(store.get(userId)))
    if (!rows) return []
    return rows.slice(0, 10).map((row) => new File([row.blob], row.name || 'photo.jpg', { type: row.type || 'image/jpeg' }))
  } catch {
    return []
  }
}

export async function writeMemoryDraftPhotos(userId: string, files: File[]): Promise<void> {
  const rows: StoredPhoto[] = files.slice(0, 10).map((file) => ({ name: file.name, type: file.type, blob: file }))
  await withStore('readwrite', (store) => transactionOf(rows.length > 0 ? store.put(rows, userId) : store.delete(userId)))
}

function deleteDraftPhotos(userId: string): Promise<void> {
  return withStore('readwrite', (store) => transactionOf(store.delete(userId)))
}

function deleteDraftDatabase(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve()
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    // Another tab still has the database open. The delete finishes when it closes.
    request.onblocked = () => resolve()
  })
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await openDb()
  try {
    return await run(db.transaction(STORE, mode).objectStore(STORE))
  } finally {
    db.close()
  }
}

function requestOf<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function transactionOf(request: IDBRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = request.transaction
    if (!tx) {
      reject(new Error('Missing draft transaction'))
      return
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}
