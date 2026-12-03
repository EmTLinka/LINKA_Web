/** What a new place is. Stored on the memory, and only when it is not a place already on LINKA. */
export const PROPOSAL_KINDS = ['shop', 'food', 'nature', 'lake', 'mountain', 'sea', 'onsen', 'town', 'other'] as const

export type ProposalKind = (typeof PROPOSAL_KINDS)[number]

export function proposalKindOf(value: unknown): ProposalKind | null {
  return typeof value === 'string' && (PROPOSAL_KINDS as readonly string[]).includes(value) ? (value as ProposalKind) : null
}
