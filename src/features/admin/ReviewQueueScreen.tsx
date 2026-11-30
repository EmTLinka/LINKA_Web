import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'

import LoadingScreen from '@/components/ui/LoadingScreen'
import { ideasCsv, type IdeaRow } from '@/features/admin/ideasCsv'
import { pendingReturn } from '@/features/auth/pendingReturn'
import { useAuth } from '@/features/auth/useAuth'
import { signedPhotoUrls } from '@/features/memories/api'
import { useProfileContext } from '@/features/onboarding/useProfileContext'
import { getSupabase } from '@/lib/supabase'
import type { Database } from '@/types/database.types'

type Queue = Database['public']['Functions']['admin_review_queue']['Returns']
type Reports = Database['public']['Functions']['admin_reports']['Returns']

/**
 * /admin/review — staff only, opened by its URL. Three lists, each read through
 * a function that refuses anyone whose role is not admin:
 *
 *   shared memories waiting for review
 *   ideas their authors agreed to pass on, by place (CSV for hand-collating)
 *   corrections and reports
 *
 * No author's name, id or contact appears anywhere here, and nothing is ever
 * sent to anyone automatically.
 */
export default function ReviewQueueScreen() {
  const { session, loading } = useAuth()
  const { profile, loading: profileLoading } = useProfileContext()

  if (loading || (session && profileLoading)) return <LoadingScreen label="Opening the review page" tone="paper" />
  if (!session) {
    pendingReturn.write('/admin/review')
    return <Navigate to="/auth/signin" replace />
  }
  if (profile?.role !== 'admin') {
    return <main className="h-dvh bg-paper-lit px-7 pt-20 text-graphite">このアカウントでは開けません。</main>
  }
  return <Review />
}

async function load() {
  const supabase = await getSupabase()
  const [queue, ideas, reports] = await Promise.all([supabase.rpc('admin_review_queue'), supabase.rpc('admin_place_ideas'), supabase.rpc('admin_reports')])
  const error = queue.error ?? ideas.error ?? reports.error
  if (error) throw error
  const paths = (queue.data ?? []).flatMap((m) => (m.photos as { storage_path: string }[]).map((p) => p.storage_path))
  const urls = paths.length ? await signedPhotoUrls(paths) : {}
  return { queue: (queue.data ?? []) as Queue, ideas: (ideas.data ?? []) as IdeaRow[], reports: (reports.data ?? []) as Reports, urls }
}

function Review() {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let active = true
    load().then(
      (next) => active && setData(next),
      (cause: { message?: string }) => active && setError(cause.message ?? 'load_failed'),
    )
    return () => {
      active = false
    }
  }, [round])

  async function act(run: () => PromiseLike<{ error: { message: string } | null }>) {
    setError(null)
    const { error: failed } = await run()
    if (failed) setError(failed.message === 'not_reviewable' ? '内容が変わったか、対象ではなくなりました。読み直しました。' : failed.message)
    setRound((n) => n + 1)
  }

  function download() {
    if (!data) return
    const url = URL.createObjectURL(new Blob([ideasCsv(data.ideas)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'linka-place-ideas.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const card = 'rounded-xl bg-white/85 p-4 ring-1 ring-graphite/10'
  const button = 'min-h-11 rounded-full px-4 text-[0.8rem] ring-1 ring-graphite/20 disabled:opacity-40'

  return (
    <main className="h-dvh overflow-y-auto bg-paper-lit text-graphite">
      <div className="mx-auto max-w-2xl px-5 py-8">
        <h1 className="text-[1.4rem] font-light">確認ページ</h1>
        {error && <p role="alert" className="mt-3 text-[0.8rem] text-[#a0442c]">{error}</p>}
        {!data && !error && <p className="mt-6 text-[0.8rem] text-graphite-soft">読み込み中…</p>}
        {data && (
          <>
            <section className="mt-8">
              <h2 className="text-[1rem]">公開の確認待ち（{data.queue.length}）</h2>
              <p className="mt-1 text-[0.72rem] text-graphite-soft">自分の投稿は自分で承認できません。</p>
              <ul className="mt-3 space-y-3">
                {data.queue.map((m) => (
                  <li key={m.memory_id} className={card} data-review={m.memory_id}>
                    <p lang="ja">{m.place_name}</p>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {(m.photos as { storage_path: string }[]).map((p) => (
                        <a key={p.storage_path} href={data.urls[p.storage_path]} target="_blank" rel="noreferrer">
                          <img src={data.urls[p.storage_path]} alt="" className="aspect-square w-full rounded-lg object-cover" />
                        </a>
                      ))}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-[0.84rem]">{m.note ?? '（文章は公開対象ではありません）'}</p>
                    <div className="mt-3 flex gap-2">
                      {[true, false].map((approve) => (
                        <button
                          key={String(approve)}
                          type="button"
                          disabled={m.own}
                          onClick={() => void act(async () => (await getSupabase()).rpc('admin_review_memory', { p_memory_id: m.memory_id, p_approve: approve, p_seen: m.submitted_at }))}
                          className={button}
                        >
                          {approve ? '承認する' : '公開しない'}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-10">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[1rem]">地域に届けてよい提案（{data.ideas.length}）</h2>
                <button type="button" disabled={data.ideas.length === 0} onClick={download} className={button}>CSVを書き出す</button>
              </div>
              <ul className="mt-3 space-y-2">
                {data.ideas.map((idea, i) => (
                  <li key={i} className={card}>
                    <p className="text-[0.72rem] text-graphite-soft">{idea.place_name ?? '場所未確定'} · {idea.consented_on}</p>
                    <p className="mt-1 whitespace-pre-wrap text-[0.84rem]">{idea.idea}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-10">
              <h2 className="text-[1rem]">訂正・通報（{data.reports.length}）</h2>
              <ul className="mt-3 space-y-2">
                {data.reports.map((r) => (
                  <li key={r.id} className={card}>
                    <p className="text-[0.72rem] text-graphite-soft">{r.kind} · {r.place_name ?? '—'}{r.memory_id ? ' · 投稿あり' : ''}</p>
                    <p className="mt-1 whitespace-pre-wrap text-[0.84rem]">{r.body}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => void act(async () => (await getSupabase()).rpc('admin_resolve_report', { p_id: r.id }))} className={button}>対応済みにする</button>
                      {r.memory_id && (
                        <button type="button" onClick={() => void act(async () => (await getSupabase()).rpc('admin_resolve_report', { p_id: r.id, p_hide: true }))} className={button}>
                          投稿を非公開にして完了
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
