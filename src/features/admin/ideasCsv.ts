/** One consented idea, as admin_place_ideas() returns it. No author, by design. */
export type IdeaRow = {
  place_id: string | null
  place_name: string | null
  place_slug: string | null
  latitude: number | null
  longitude: number | null
  idea: string
  consented_on: string
}

const COLUMNS = ['place_name', 'place_slug', 'latitude', 'longitude', 'consented_on', 'idea'] as const

/** A cell that starts like a formula is text: a spreadsheet must never run what a visitor typed. */
function cell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

/** The export for hand-collating: places and ideas only. The BOM lets Excel read Japanese. */
export function ideasCsv(rows: readonly IdeaRow[]): string {
  return `﻿${[COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((c) => cell(row[c])).join(','))].join('\r\n')}\r\n`
}
