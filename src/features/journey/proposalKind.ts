/**
 * What a new place is. Stored on the memory, and only when it is not a place
 * already on LINKA. Lakes, mountains and the sea are all nature: they were
 * once separate choices, and a memory saved with one reads as nature.
 */
export const PROPOSAL_KINDS = ['shop', 'food', 'nature', 'onsen', 'town', 'other'] as const

export type ProposalKind = (typeof PROPOSAL_KINDS)[number]

const FOLDED_INTO_NATURE = new Set(['lake', 'mountain', 'sea'])

export function proposalKindOf(value: unknown): ProposalKind | null {
  if (typeof value !== 'string') return null
  if (FOLDED_INTO_NATURE.has(value)) return 'nature'
  return (PROPOSAL_KINDS as readonly string[]).includes(value) ? (value as ProposalKind) : null
}
