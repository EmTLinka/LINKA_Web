/**
 * Whether the visit memory form has something to write.
 *
 * A note or a mood is enough. A photo uploads on its own and does not need
 * this button. An empty form does not create a memory.
 */
export function memoryCanSave(input: { note: string; mood: string | null }): boolean {
  return Boolean(input.note.trim() || input.mood)
}
