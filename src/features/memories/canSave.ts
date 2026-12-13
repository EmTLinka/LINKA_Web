/**
 * Whether the visit memory form has something to write.
 *
 * A note, a mood, or an idea for the place is enough. A photo uploads on its
 * own and does not need this button. An empty form does not create a memory.
 */
export function memoryCanSave(input: { note: string; mood: string | null; idea?: string }): boolean {
  return Boolean(input.note.trim() || input.mood || input.idea?.trim())
}
