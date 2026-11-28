import { createReview, deleteReview, fetchReviews, updateReview, type PlaceReview } from '@/features/reviews/api'

/** A visitor note, as the board shows it. The words live in `place_reviews`. */
export type BoardComment = {
  id: string
  place_id: string | null
  body: string
  author_name: string
  created_at: string
  mine: boolean
}

/** The newest notes. The feed is capped at 300. */
export async function fetchComments(): Promise<BoardComment[]> {
  const rows = await fetchReviews({ limit: 300 })
  return rows.map(asComment)
}

export async function createComment(placeId: string, body: string): Promise<string> {
  return createReview(placeId, body, true)
}

/** The body only. A note's place is chosen when it is written. */
export async function updateComment(id: string, body: string): Promise<void> {
  await updateReview(id, body)
}

export async function deleteComment(id: string): Promise<void> {
  await deleteReview(id)
}

function asComment(row: PlaceReview): BoardComment {
  return {
    id: row.id,
    place_id: row.place_id,
    body: row.body,
    author_name: row.author_name ?? '',
    created_at: row.created_at,
    mine: row.mine,
  }
}
