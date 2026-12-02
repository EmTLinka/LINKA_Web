/**
 * An entry being written, kept on THIS device so it survives signing in (even
 * a full redirect to Google or Apple and back), a reload or a closed tab.
 *
 * IndexedDB, not localStorage: photographs are kept as bytes. They are the
 * re-encoded copies (no EXIF), and nothing is uploaded until the person saves
 * while signed in. A draft is removed when saved, when discarded, or after
 * DRAFT_DAYS.
 */
export const DRAFT_DAYS = 7
const TTL_MS = DRAFT_DAYS * 24 * 60 * 60 * 1000

const DB = 'linka.drafts'
const STORE = 'drafts'
const KEY = 'new-memory'

export type DraftPhoto = {
  /** Random; also the file's name once uploaded, so a retried upload is the same object. */
  key: string
  data: ArrayBuffer
  thumb: ArrayBuffer | null
  width: number
  height: number
  takenOn: string | null
  coords: { lat: number; lng: number } | null
}

export type PlaceChoice =
  | { kind: 'linka'; id: string }
  | { kind: 'mine'; id: string }
  /** A place of one's own not yet saved. `id` is chosen now so a retry reuses it. */
  | { kind: 'new'; id: string; name: string; lat: number | null; lng: number | null }
  /** Kept as written on an older entry: a name with no point. */
  | { kind: 'label'; name: string }
  | { kind: 'pending' }

export type MemoryDraft = {
  /** The new memory's id, chosen before it exists. */
  memoryId: string
  /** Who was signed in when it was written; null for a guest. */
  owner: string | null
  savedAt: number
  photos: DraftPhoto[]
  coverKey: string | null
  place: PlaceChoice
  date: string
  precision: 'day' | 'month' | 'year'
  mood: string | null
  note: string
  idea: string
  ideaConsent: boolean
  share: boolean
  propose: boolean
  proposeReason: string
  /** Photos set aside to become a separate entry after this one. */
  later: DraftPhoto[]
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = work(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

/** Whether a stored draft may be shown to whoever is here now. */
export function draftVisibleTo(draft: { owner: string | null; savedAt: number }, userId: string | null, now = Date.now()): boolean {
  if (now - draft.savedAt > TTL_MS) return false
  return draft.owner === null || draft.owner === userId
}

/** The draft for this person, if one is kept. An expired one is deleted on the way. */
export async function readDraft(userId: string | null): Promise<MemoryDraft | null> {
  try {
    const draft = await run<MemoryDraft | undefined>('readonly', (store) => store.get(KEY))
    if (!draft) return null
    if (Date.now() - draft.savedAt > TTL_MS) {
      await clearDraft()
      return null
    }
    return draftVisibleTo(draft, userId) ? draft : null
  } catch {
    return null // No IndexedDB (some private modes): the entry lives only on screen.
  }
}

/** False when this device cannot keep it — the page says so before sending anyone to sign in. */
export async function writeDraft(draft: MemoryDraft): Promise<boolean> {
  try {
    await run('readwrite', (store) => store.put(draft, KEY))
    return true
  } catch {
    return false
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await run('readwrite', (store) => store.delete(KEY))
  } catch {
    // Nothing kept, nothing to clear.
  }
}

/** On start-up and on sign-out: drop an expired draft, or one that belongs to an account leaving this device. */
export async function sweepDrafts(leavingUserId: string | null = null): Promise<void> {
  try {
    const draft = await run<MemoryDraft | undefined>('readonly', (store) => store.get(KEY))
    if (draft && (Date.now() - draft.savedAt > TTL_MS || (leavingUserId && draft.owner === leavingUserId))) await clearDraft()
  } catch {
    // Nothing to sweep.
  }
}
