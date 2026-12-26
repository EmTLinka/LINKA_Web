import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'

import ConfirmDialog from '@/components/ui/ConfirmDialog'
import LoadingScreen from '@/components/ui/LoadingScreen'
import { communityChanged } from '@/data/community'
import {
  fetchAdminSuggestions,
  privatePhotoUrls,
  reviewSuggestion,
  reviewSuggestionPhoto,
  REVIEW_STATUSES,
  type AdminSuggestion,
  type AdminSuggestionPhoto,
  type ReviewStatus,
} from '@/features/admin/suggestionsApi'
import { pendingReturn } from '@/features/auth/pendingReturn'
import { useAuth } from '@/features/auth/useAuth'
import SadoSketch from '@/features/community/components/SadoSketch'
import { communityMediaUrl } from '@/features/community/api'
import { isHttpsReferenceUrl } from '@/features/community/urlPolicy'
import { fetchAdminReports, hideAndBanUser, liftUserBan, restoreHiddenUser, type AdminReport, type ReportReason } from '@/features/moderation/api'
import { useProfileContext } from '@/features/onboarding/useProfileContext'
import { cn } from '@/lib/cn'
import { useGoBack } from '@/hooks/useGoBack'

const RETURN_PATH = '/admin/suggestions_management'

const STATUS_JA: Record<string, string> = {
  submitted: '審査待ち',
  open: '公開中',
  under_review: '検討中',
  contacting_partner: '現地と相談中',
  approved: '準備中',
  published: 'LINKAになった',
  declined: '見送り',
  duplicate: '重複',
  withdrawn: '取り下げ',
  hidden: '非公開',
}

const PENDING_COPY = {
  ban: {
    message: 'この利用者の提案・口コミ・画像をすべて非公開にし、新しい投稿もできなくします。',
    confirm: '非公開にして凍結',
  },
  restore: {
    message: 'この利用者の提案・口コミ・画像を、非公開にする前の段階に戻します。凍結はそのままです。',
    confirm: '非公開を元に戻す',
  },
  lift: {
    message: 'この利用者の凍結を解除し、非公開にした提案・口コミ・画像を元に戻します。公開用の写真が残っていれば、また表示されます。',
    confirm: '凍結を解除',
  },
} as const

const REASON_JA: Record<ReportReason, string> = {
  personal_info: '個人情報',
  abuse: '不適切な表現・誹謗中傷',
  spam: 'スパム・宣伝',
  wrong_place: '場所の誤り・存在しない場所',
}

/**
 * /admin/suggestions_management — LINKA reviews suggestions, from the Suggest form and
 * from journal memories alike. Opening one puts it in Community with the
 * area, reason and approximate point written here; the proposer's own
 * address, coordinates and words stay private. Photos are approved one by
 * one: only an approved copy is ever public. Admins only (checked again on
 * the server), and never their own suggestion.
 */
export default function AdminSuggestionsScreen() {
  const { session, loading } = useAuth()
  const { profile, loading: profileLoading } = useProfileContext()

  if (loading || (session && profileLoading)) return <LoadingScreen label="提案を読み込んでいます" />
  if (!session) {
    pendingReturn.write(RETURN_PATH)
    return <Navigate to="/auth" replace />
  }
  if (profile?.role !== 'admin') {
    return (
      <main className="flex min-h-dvh items-center bg-paper-lit px-7">
        <p className="mx-auto max-w-sm text-[0.95rem] text-graphite">このアカウントでは開けません。</p>
      </main>
    )
  }
  return <Review userId={session.user.id} />
}

function Review({ userId }: { userId: string }) {
  const goBack = useGoBack('/community')
  const [rows, setRows] = useState<AdminSuggestion[] | null>(null)
  const [reports, setReports] = useState<AdminReport[]>([])
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'waiting' | 'open' | 'closed' | 'withdrawn' | 'hidden'>('waiting')
  const [pending, setPending] = useState<null | { kind: 'ban' | 'restore' | 'lift'; userId: string }>(null)
  const [acting, setActing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reportError, setReportError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const list = await fetchAdminSuggestions()
      setRows(list)
      setPhotoUrls(await privatePhotoUrls(list.flatMap((row) => row.photos.map((photo) => photo.storage_path))))
      try {
        setReports(await fetchAdminReports())
        setReportError(null)
      } catch {
        setReports([])
        setReportError('通報を読み込めませんでした。ページを開き直してください。')
      }
      setError(null)
    } catch {
      setError('読み込めませんでした。もう一度開いてください。')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const reportBySuggestion = new Map(
    reports.filter((report) => report.target_kind === 'suggestion').map((report) => [report.target_id, report]),
  )
  const reported = [...reportBySuggestion.keys()]
    .flatMap((id) => {
      const row = rows?.find((item) => item.id === id)
      return row ? [row] : []
    })
    .sort((a, b) => {
      const left = reportBySuggestion.get(a.id)
      const right = reportBySuggestion.get(b.id)
      if (!left || !right) return 0
      return left.priority - right.priority || right.report_count - left.report_count || right.latest_at.localeCompare(left.latest_at)
    })
  const reportedIds = new Set(reported.map((row) => row.id))
  const looseReports = reports.filter((report) => report.target_kind !== 'suggestion' || !reportedIds.has(report.target_id))
  const groups = {
    waiting: [...reported, ...(rows?.filter((row) => row.status === 'submitted' && !reportedIds.has(row.id)) ?? [])],
    open: rows?.filter((row) => ['open', 'under_review', 'contacting_partner', 'approved'].includes(row.status)) ?? [],
    closed: rows?.filter((row) => ['published', 'declined', 'duplicate'].includes(row.status)) ?? [],
    // Taken back by their proposers: kept apart, nothing to do.
    withdrawn: rows?.filter((row) => row.status === 'withdrawn') ?? [],
    hidden: rows?.filter((row) => row.status === 'hidden') ?? [],
  }
  const tabs = [
    ['waiting', '審査待ち'],
    ['open', '公開中'],
    ['closed', '終了'],
    ['withdrawn', '取り下げ'],
    ['hidden', '非公開'],
  ] as const

  async function confirmPending() {
    if (!pending) return
    setActing(true)
    setActionError(null)
    try {
      if (pending.kind === 'ban') await hideAndBanUser(pending.userId)
      else if (pending.kind === 'restore') await restoreHiddenUser(pending.userId)
      else await liftUserBan(pending.userId)
      setPending(null)
      communityChanged()
      await load()
    } catch (error) {
      setActionError(messageOf(error))
    } finally {
      setActing(false)
    }
  }

  return (
    <main className="min-h-dvh bg-paper-lit px-5 pb-24 pt-8 text-graphite">
      <div className="mx-auto max-w-2xl">
        <Link to="/community" onClick={goBack} className="text-[0.72rem] tracking-[0.16em] text-graphite-soft">‹ コミュニティ</Link>
        <h1 className="mt-3 text-[1.6rem] font-extralight tracking-[0.1em]">提案の審査</h1>
        <p className="mt-2 text-[0.78rem] leading-relaxed text-graphite-soft">
          公開を選んだ提案は、送られた時点でコミュニティに載っています（公開中）。ここでは段階を進めたり、紹介文を直したりします。公開の提案の写真もすぐに載ります。問題のある写真は「非公開」で取り下げてください。審査待ちには、LINKAだけに送られた提案と、通報のあった提案が出ます。自分の提案は審査できません。
        </p>

        {looseReports.length > 0 && (
          <section className="mt-6">
            <h2 className="text-[0.66rem] tracking-[0.16em] text-graphite-soft">通報（優先度順）</h2>
            <ul className="mt-2 space-y-2">
              {looseReports.map((report) => (
                <li key={`${report.target_kind}-${report.target_id}`} className="flex items-start justify-between gap-3 rounded-xl bg-white/80 px-4 py-3 ring-1 ring-graphite/10">
                  <div className="min-w-0">
                    <p className="text-[0.72rem] text-[#8a3a26]">{REASON_JA[report.top_reason] ?? report.top_reason} · {report.report_count}件</p>
                    <p className="mt-0.5 truncate text-[0.84rem]">{report.label}</p>
                  </div>
                  <button type="button" onClick={() => { setActionError(null); setPending({ kind: 'ban', userId: report.user_id }) }} className="shrink-0 min-h-10 text-[0.72rem] text-[#a0442c] underline underline-offset-4">
                    凍結
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div role="tablist" className="mt-6 flex flex-wrap gap-2">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn('min-h-10 rounded-full px-4 text-[0.8rem] ring-1 ring-graphite/15', tab === key ? 'bg-graphite text-paper-lit' : 'bg-white/70')}
            >
              {label} <span className="tabular-nums opacity-70">{groups[key].length}</span>
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mt-6 text-[0.8rem] text-[#a0442c]">{error}</p>}
        {reportError && <p role="alert" className="mt-6 text-[0.8rem] text-[#a0442c]">{reportError}</p>}
        {!rows && !error && <p className="mt-8 text-[0.8rem] text-graphite-soft">読み込み中…</p>}
        {rows && groups[tab].length === 0 && <p className="mt-8 text-[0.8rem] text-graphite-soft">ありません。</p>}

        <ul className="mt-6 space-y-5">
          {groups[tab].map((row) => (
            <SuggestionCard
              key={row.id}
              row={row}
              own={row.user_id === userId}
              photoUrls={photoUrls}
              onChanged={() => void load()}
              onBan={() => { setActionError(null); setPending({ kind: 'ban', userId: row.user_id }) }}
              onRestore={() => { setActionError(null); setPending({ kind: 'restore', userId: row.user_id }) }}
              onLift={() => { setActionError(null); setPending({ kind: 'lift', userId: row.user_id }) }}
              report={reportBySuggestion.get(row.id)}
            />
          ))}
        </ul>
        {actionError && <p role="alert" className="mt-4 text-[0.78rem] text-[#a0442c]">{actionError}</p>}
      </div>
      {pending && (
        <ConfirmDialog
          message={PENDING_COPY[pending.kind].message}
          confirmLabel={PENDING_COPY[pending.kind].confirm}
          busyLabel="処理中…"
          cancelLabel="やめる"
          busy={acting}
          onConfirm={() => void confirmPending()}
          onCancel={() => { if (!acting) setPending(null) }}
        />
      )}
    </main>
  )
}

/**
 * The proposer's address down to its town: everything from the first digit
 * (a house or block number) is left out, so a home address is never
 * offered for publishing as it stands. The admin still checks it.
 */
function townOf(address: string | null): string {
  return (address ?? '').split(/[0-9０-９]/)[0].replace(/[\s、,・-]+$/, '').trim().slice(0, 120)
}

/** About a kilometre: the public point is never the proposer's exact mark. */
function approximate(value: number) {
  return Math.round(value * 100) / 100
}

function SuggestionCard({ row, own, photoUrls, onChanged, onBan, onRestore, onLift, report }: { row: AdminSuggestion; own: boolean; photoUrls: Map<string, string>; onChanged: () => void; onBan: () => void; onRestore: () => void; onLift: () => void; report?: AdminReport }) {
  const exact = row.latitude !== null && row.longitude !== null ? { lat: row.latitude, lng: row.longitude } : null
  const publicPoint = row.public_latitude !== null && row.public_longitude !== null ? { lat: row.public_latitude, lng: row.public_longitude } : null
  const [area, setArea] = useState(row.public_area ?? townOf(row.address))
  const [reason, setReason] = useState(row.public_reason ?? row.reason)
  const [showPoint, setShowPoint] = useState(Boolean(publicPoint ?? exact))
  const [status, setStatus] = useState<ReviewStatus>(row.status === 'submitted' || !REVIEW_STATUSES.includes(row.status as ReviewStatus) ? 'open' : (row.status as ReviewStatus))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const point = publicPoint ?? (exact ? { lat: approximate(exact.lat), lng: approximate(exact.lng) } : null)

  async function save(next: ReviewStatus) {
    if (next === 'open' && !area.trim()) {
      setProblem('公開するエリアを書いてください。')
      return
    }
    setBusy(true)
    setProblem(null)
    try {
      await reviewSuggestion({ id: row.id, status: next, publicArea: area, publicReason: reason, publicPoint: showPoint ? point : null })
      communityChanged()
      onChanged()
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  async function photo(item: AdminSuggestionPhoto, approve: boolean) {
    setBusy(true)
    setProblem(null)
    try {
      await reviewSuggestionPhoto(row.id, item, approve)
      communityChanged()
      onChanged()
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  const closed = ['published', 'declined', 'duplicate', 'withdrawn'].includes(row.status)

  return (
    <li className="rounded-2xl bg-white/80 p-4 ring-1 ring-graphite/10">
      {report && (
        <p className="mb-2 text-[0.72rem] text-[#8a3a26]">{REASON_JA[report.top_reason] ?? report.top_reason} · {report.report_count}件の通報</p>
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p lang="ja" className="text-[1.1rem] font-light tracking-[0.04em]">{row.name}</p>
          <p className="mt-0.5 text-[0.68rem] text-graphite-soft">
            {row.proposer_name ?? '名前なし'}（{row.attribution === 'nickname' ? 'ニックネーム表示' : '匿名表示'}）· {new Date(row.created_at).toLocaleDateString('ja-JP')}
            {row.locale ? ` · ${row.locale}` : ''}
            {row.banned_at ? ' · 凍結中' : ''}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-graphite/[0.06] px-2.5 py-1 text-[0.66rem]">{STATUS_JA[row.status] ?? row.status}</span>
      </div>

      <dl className="mt-3 space-y-2 text-[0.78rem] leading-relaxed">
        <div>
          <dt className="text-[0.62rem] tracking-[0.14em] text-graphite-faint">提案者が書いた場所（非公開）</dt>
          <dd>{row.address ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-[0.62rem] tracking-[0.14em] text-graphite-faint">提案者が書いた理由（非公開）</dt>
          <dd className="whitespace-pre-wrap">{row.reason}</dd>
        </div>
        {row.reference_url && (
          <div>
            <dt className="text-[0.62rem] tracking-[0.14em] text-graphite-faint">リンク</dt>
            <dd className="break-all">
              {isHttpsReferenceUrl(row.reference_url) ? (
                <a href={row.reference_url.trim()} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">{row.reference_url.trim()}</a>
              ) : (
                row.reference_url
              )}
            </dd>
          </div>
        )}
      </dl>

      {exact && (
        <div className="mt-3 max-w-[200px]">
          <SadoSketch label={row.name} pins={[{ id: row.id, kind: 'suggested', lat: exact.lat, lng: exact.lng }]} />
          <p className="text-[0.62rem] text-graphite-faint">提案者の印（非公開）</p>
        </div>
      )}

      {row.photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-3 gap-2">
          {row.photos.map((item) => {
            const src = item.public_path ? communityMediaUrl(item.public_path) : photoUrls.get(item.storage_path)
            return (
            <li key={item.id} className="text-[0.62rem]">
              {src ? (
                <a href={src} target="_blank" rel="noreferrer noopener">
                  <img src={src} alt="" className="aspect-square w-full rounded-md object-cover" />
                </a>
              ) : (
                <div className="aspect-square w-full rounded-md bg-graphite/10" />
              )}
              <p className="mt-1 text-graphite-soft">{item.review_status === 'approved' && item.public_path ? '公開' : item.review_status === 'approved' ? '要再公開' : item.review_status === 'rejected' ? '非公開' : '未確認'}</p>
              {!own && (
                <div className="mt-0.5 flex gap-2">
                  {(item.review_status !== 'approved' || !item.public_path) && (
                    <button type="button" disabled={busy} onClick={() => void photo(item, true)} className="min-h-8 underline underline-offset-4">承認</button>
                  )}
                  {item.review_status !== 'rejected' && (
                    <button type="button" disabled={busy} onClick={() => void photo(item, false)} className="min-h-8 text-[#a0442c] underline underline-offset-4">非公開</button>
                  )}
                </div>
              )}
            </li>
            )
          })}
        </ul>
      )}

      {own ? (
        <p className="mt-4 text-[0.72rem] text-graphite-soft">自分の提案なので、ほかの管理者が審査します。</p>
      ) : (
        !closed && (
          <div className="mt-5 space-y-3 border-t border-graphite/10 pt-4">
            <label className="block">
              <span className="text-[0.62rem] tracking-[0.14em] text-graphite-soft">公開するエリア（例：佐渡・相川）</span>
              <input value={area} onChange={(e) => setArea(e.target.value)} maxLength={120} className={FIELD} />
            </label>
            <label className="block">
              <span className="text-[0.62rem] tracking-[0.14em] text-graphite-soft">公開する紹介文（個人情報があれば消してください）</span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} rows={4} className={cn(FIELD, 'resize-y leading-relaxed')} />
            </label>
            {point && (
              <label className="flex items-center gap-2 text-[0.76rem]">
                <input type="checkbox" checked={showPoint} onChange={(e) => setShowPoint(e.target.checked)} className="accent-graphite" />
                コミュニティの地図に、おおよその位置（約1km）を出す
              </label>
            )}

            {row.status === 'submitted' ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <p className="w-full text-[0.7rem] leading-relaxed text-[#8a3a26]">提案者は「LINKAだけ」を選んでいます。公開するのは、提案者の了承がある場合だけにしてください。</p>
                <button type="button" disabled={busy} onClick={() => void save('open')} className="min-h-11 rounded-full bg-graphite px-5 text-[0.84rem] text-paper-lit disabled:opacity-50">
                  公開する
                </button>
                <button type="button" disabled={busy} onClick={() => void save('declined')} className="min-h-11 rounded-full px-5 text-[0.84rem] ring-1 ring-graphite/20 disabled:opacity-50">
                  見送る
                </button>
                <button type="button" disabled={busy} onClick={() => void save('duplicate')} className="min-h-11 rounded-full px-5 text-[0.84rem] text-graphite-soft disabled:opacity-50">
                  重複
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <select value={status} onChange={(e) => setStatus(e.target.value as ReviewStatus)} className="min-h-11 rounded-full bg-white px-4 text-[0.84rem] ring-1 ring-graphite/20">
                  {REVIEW_STATUSES.map((s) => (
                    <option key={s} value={s}>{STATUS_JA[s]}</option>
                  ))}
                </select>
                <button type="button" disabled={busy} onClick={() => void save(status)} className="min-h-11 rounded-full bg-graphite px-5 text-[0.84rem] text-paper-lit disabled:opacity-50">
                  保存
                </button>
                <Link to={`/community/suggestions/${row.id}`} className="ml-auto text-[0.72rem] text-graphite-soft underline underline-offset-4">コミュニティで見る</Link>
              </div>
            )}
          </div>
        )
      )}

      {!own && (
        <div className="mt-4 flex flex-wrap gap-x-4">
          {(row.status === 'hidden' || row.banned_at) && (
            <button type="button" onClick={onRestore} className="min-h-10 text-[0.72rem] text-graphite-soft underline underline-offset-4">
              非公開を元に戻す
            </button>
          )}
          {row.banned_at && (
            <button type="button" onClick={onLift} className="min-h-10 text-[0.72rem] text-graphite-soft underline underline-offset-4">
              凍結を解除
            </button>
          )}
          <button type="button" onClick={onBan} className="min-h-10 text-[0.72rem] text-[#a0442c] underline underline-offset-4">
            この利用者を非公開にして凍結
          </button>
        </div>
      )}

      {problem && <p role="alert" className="mt-3 text-[0.74rem] text-[#a0442c]">{problem}</p>}
    </li>
  )
}

const FIELD = 'mt-1 block w-full rounded-xl bg-white px-3 py-2.5 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/15 focus:ring-graphite/35'

function messageOf(error: unknown): string {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (message.includes('own_suggestion')) return '自分の提案は審査できません。'
  if (message.includes('not_admin')) return '管理者アカウントではありません。'
  if (message.includes('cannot_ban_self')) return '自分のアカウントは凍結できません。'
  if (message.includes('cannot_ban_admin')) return '管理者アカウントは凍結できません。'
  if (message.includes('Object not found')) return '元の写真ファイルが見つかりません。'
  if (message.includes('not_found')) return 'その利用者は見つかりません。'
  return '保存できませんでした。もう一度お試しください。'
}
