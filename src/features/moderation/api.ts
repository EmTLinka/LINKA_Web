import { getSupabase } from '@/lib/supabase'

/** Chosen on the report form. The queue handles personal information first, then abuse, spam, and a wrong place. */
export const REPORT_REASONS = ['spam', 'abuse', 'personal_info', 'wrong_place'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export type ReportTarget = 'suggestion' | 'review'

export async function reportContent(kind: ReportTarget, id: string, reason: ReportReason): Promise<void> {
  const { error } = await (await getSupabase()).rpc('report_content', { p_kind: kind, p_id: id, p_reason: reason })
  if (error) throw error
}

export type AdminReport = {
  target_kind: ReportTarget
  target_id: string
  user_id: string
  label: string
  top_reason: ReportReason
  priority: number
  report_count: number
  latest_at: string
}

export async function fetchAdminReports(): Promise<AdminReport[]> {
  const { data, error } = await (await getSupabase()).rpc('admin_reports')
  if (error) throw error
  return (data ?? []) as AdminReport[]
}

/** Hide this account's suggestions, reviews and photographs, and stop it posting. */
export async function hideAndBanUser(userId: string): Promise<void> {
  const { error } = await (await getSupabase()).rpc('hide_and_ban_user', { p_user_id: userId })
  if (error) throw error
}

/** Put this account's hidden suggestions, reviews and photographs back. The freeze stays. */
export async function restoreHiddenUser(userId: string): Promise<void> {
  const { error } = await (await getSupabase()).rpc('restore_hidden_user', { p_user_id: userId })
  if (error) throw error
}

/** Let this account post again. Hidden rows stay hidden. */
export async function liftUserBan(userId: string): Promise<void> {
  const { error } = await (await getSupabase()).rpc('lift_user_ban', { p_user_id: userId })
  if (error) throw error
}
