import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Stamp, Tape } from '@/components/notebook/Notebook'
import { communityChanged } from '@/data/community'
import { suggestionsChanged } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import { addSuggestionPhoto, problemOf, submitSuggestion } from '@/features/community/api'
import { isHttpsReferenceUrl, reasonContainsUrl, SuggestionUrlRejected } from '@/features/community/urlPolicy'
import { problemText } from '@/features/community/problems'
import CommunityFrame from '@/features/community/components/CommunityFrame'
import SadoSketch from '@/features/community/components/SadoSketch'
import { pointOnSketch } from '@/features/community/components/sketchProjection'
import PhotoTray, { type TrayPhoto } from '@/features/journal/components/PhotoTray'
import { readPhotoMetadata } from '@/features/journal/photoMetadata'
import { proposalAnchor } from '@/features/journey/proposalPin'
import SignInGate from '@/features/journey/SignInGate'
import { useProfileContext } from '@/features/onboarding/useProfileContext'
import { addressOf } from '@/features/places/addressOf'
import { straightLineMeters } from '@/features/places/nearby'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'

type Errors = Partial<Record<'name' | 'area' | 'reason' | 'link', string>>
type Picked = TrayPhoto & { file: File }
/** What the photos told us, said once under the map. */
type PhotoNote = { kind: 'pin' | 'offIsland' | 'nothing'; area: string | null; near: string | null }

/** A LINKA place this close to the photo is probably the same place. */
const SAME_PLACE_METRES = 300
/** Within this, a LINKA place's locality is a fair guess at the area. */
const AREA_METRES = 3000

/**
 * /community/suggest — tell LINKA about a place, on one light page.
 *
 * A suggestion starts `submitted`: private to its proposer until LINKA opens
 * it (RLS; the insert cannot choose its status). The area and an optional
 * mark on Sado are for LINKA only — the public ever sees LINKA's own public
 * area and approximate point. Photos are re-encoded on this device (no EXIF,
 * no location) and uploaded privately for review after the suggestion is
 * saved, so a failed photo never loses the words.
 *
 * Photos come first and are read ON THIS DEVICE, as on the memory form: a
 * photo taken on Sado drops the mark (unless the person placed their own),
 * fills an empty area from the nearest LINKA place's locality, and says when
 * a LINKA place already stands right there. Only the form's values are sent.
 *
 * The server limits how often one account can suggest; that refusal is
 * said kindly, never as the database's message.
 */
export default function SuggestPlaceScreen() {
  const cc = useCommunityMessages()
  const t = cc.suggest
  const { locale } = useLocale()
  const { session, user } = useAuth()
  const { profile } = useProfileContext()
  const [name, setName] = useState('')
  const [area, setArea] = useState('')
  const [reason, setReason] = useState('')
  const [link, setLink] = useState('')
  const [point, setPoint] = useState<{ lng: number; lat: number } | null>(null)
  const [attribution, setAttribution] = useState<'nickname' | 'anonymous'>('anonymous')
  // Public by default: it goes straight to Community (20261204110000).
  const [shareNow, setShareNow] = useState(true)
  const [sentOpen, setSentOpen] = useState(false)
  const [photos, setPhotos] = useState<Picked[]>([])
  const [errors, setErrors] = useState<Errors>({})
  const [state, setState] = useState<'idle' | 'sending' | 'uploading' | 'done'>('idle')
  const [problem, setProblem] = useState<string | null>(null)
  const [sentId, setSentId] = useState<string | null>(null)
  const [uploaded, setUploaded] = useState(0)
  const [failedPhotos, setFailedPhotos] = useState<Picked[]>([])
  const [photoNote, setPhotoNote] = useState<PhotoNote | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const { index } = usePlaces()
  // Read after a photo's metadata arrives, so a mark or area typed meanwhile is kept.
  const latest = useRef({ area, point, markedByHand: false })
  useEffect(() => {
    latest.current = { ...latest.current, area, point }
  }, [area, point])

  // Object URLs for the previews are released when the page closes.
  const previews = useRef(photos)
  useEffect(() => {
    previews.current = photos
  }, [photos])
  useEffect(() => () => previews.current.forEach((p) => URL.revokeObjectURL(p.src)), [])

  async function sendPhotos(id: string, list: Picked[], offset: number, publish: boolean) {
    if (!user || list.length === 0) return []
    setState('uploading')
    setUploaded(0)
    const failed: Picked[] = []
    for (const [i, photo] of list.entries()) {
      try {
        await addSuggestionPhoto(id, user.id, photo.file, offset + i, { publish })
      } catch {
        failed.push(photo)
      }
      setUploaded(i + 1)
    }
    return failed
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const next: Errors = {}
    if (!name.trim()) next.name = t.required
    if (!area.trim()) next.area = t.required
    if (!reason.trim()) next.reason = t.required
    else if (reasonContainsUrl(reason)) next.reason = t.urlInReason
    const url = link.trim()
    if (url && !isHttpsReferenceUrl(url)) next.link = t.invalidLink
    setErrors(next)
    if (Object.keys(next).length > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }

    setState('sending')
    setProblem(null)
    try {
      const id = await submitSuggestion({ name, area, reason, referenceUrl: url || null, point, attribution, locale, shareNow })
      setSentId(id)
      setSentOpen(shareNow)
      const failed = await sendPhotos(id, photos, 0, shareNow)
      setFailedPhotos(failed)
      if (user) suggestionsChanged(user.id)
      communityChanged(user?.id)
      setState('done')
      document.getElementById('community-scroll')?.scrollTo({ top: 0 })
    } catch (error) {
      if (error instanceof SuggestionUrlRejected) {
        setErrors(error.field === 'reason' ? { reason: t.urlInReason } : { link: t.invalidLink })
        setState('idle')
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
        return
      }
      const message = (error as { message?: string }).message
      if (message === 'reason_contains_url' || message === 'reference_url_https_only') {
        setErrors(message === 'reason_contains_url' ? { reason: t.urlInReason } : { link: t.invalidLink })
        setState('idle')
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
        return
      }
      setProblem(problemText(cc, problemOf(error)))
      setState('idle')
    }
  }

  async function retryPhotos() {
    if (!sentId) return
    const failed = await sendPhotos(sentId, failedPhotos, photos.length - failedPhotos.length, sentOpen)
    setFailedPhotos(failed)
    setState('done')
  }

  function mark(event: MouseEvent<HTMLDivElement>) {
    const point = pointOnSketch(event)
    if (!point) return
    latest.current.markedByHand = true
    setPoint(point)
    setPhotoNote((note) => (note?.kind === 'pin' ? null : note))
  }

  async function addPhotos(files: File[]) {
    const picked = files.map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, src: URL.createObjectURL(file), file }))
    setPhotos((list) => [...list, ...picked])
    const fixes = []
    for (const { file } of picked) fixes.push({ coords: (await readPhotoMetadata(file)).coords })
    const anchor = proposalAnchor(fixes)
    if (!anchor) {
      // Say nothing new when an earlier photo already placed the mark.
      if (!photoNote || photoNote.kind !== 'pin') setPhotoNote({ kind: fixes.some((fix) => fix.coords) ? 'offIsland' : 'nothing', area: null, near: null })
      return
    }
    const now = latest.current
    if (now.markedByHand && now.point) return
    setPoint(anchor)
    const nearest = (index?.all ?? [])
      .filter((place) => place.kind === 'destination')
      .map((place) => ({ place, metres: straightLineMeters(anchor, place) }))
      .sort((a, b) => a.metres - b.metres)
    const locality = nearest.find((c) => c.metres <= AREA_METRES && c.place.locality)?.place.locality ?? null
    // The town the photo was taken in, else the nearest LINKA place's locality.
    const found = !now.area.trim() ? ((await addressOf(anchor)) ?? locality) : null
    const filledArea = found && !latest.current.area.trim() ? found : null
    if (filledArea) setArea(filledArea)
    const same = nearest[0] && nearest[0].metres <= SAME_PLACE_METRES ? nearest[0].place.name : null
    setPhotoNote({ kind: 'pin', area: filledArea, near: same })
  }

  if (!session) {
    return (
      <CommunityFrame back="/community" backLabel={cc.hub.back}>
        <div className="px-5">
          <SignInGate title={t.signInTitle} body={t.signInBody} />
        </div>
      </CommunityFrame>
    )
  }

  if (state === 'done' && sentId) {
    return (
      <CommunityFrame back="/community" backLabel={cc.hub.back}>
        <div className="px-5 pt-4" role="status">
          <div className="relative mx-auto max-w-xs rounded-sm bg-white px-6 pb-7 pt-8 shadow-[0_1px_2px_rgba(51,48,43,0.12),0_16px_32px_-18px_rgba(51,48,43,0.45)]" style={{ transform: 'rotate(-1.2deg)' }}>
            <Tape tone="sun" className="-top-2 left-1/2 -translate-x-1/2" />
            <Stamp top="RECEIVED" bottom="LINKA" size={70} className="absolute -right-4 -top-5" angle={-12} />
            <p className="text-[0.56rem] uppercase tracking-[0.24em] text-graphite-soft">{t.title}</p>
            <p lang="ja" className="mt-2 text-[1.3rem] font-light tracking-[0.08em] text-graphite">{name}</p>
            <p className="mt-1 text-[0.68rem] text-graphite-soft">{area}</p>
          </div>
          <h1 className="mt-10 text-[1.25rem] font-light leading-snug tracking-[0.06em] text-graphite">{t.doneTitle}</h1>
          <p className="mt-2 text-[0.8rem] font-light leading-relaxed text-graphite-soft">{sentOpen ? t.doneBodyOpen : t.doneBody}</p>
          <ol className="mt-6 space-y-2.5">
            {(sentOpen ? t.doneStepsOpen : t.doneSteps).map((step, i) => (
              <li key={step} className="flex items-center gap-3 text-[0.78rem] text-graphite">
                <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-[0.56rem] tabular-nums', i === 0 ? 'bg-graphite text-paper-lit' : 'ring-1 ring-graphite/25 text-graphite-soft')}>{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
          {failedPhotos.length > 0 && (
            <div role="alert" className="mt-6 rounded-xl bg-[#a0442c]/[0.06] px-4 py-3 text-[0.74rem] text-[#8a3a26]">
              {t.photoFailed}
              <button type="button" onClick={() => void retryPhotos()} className="ml-2 min-h-9 underline underline-offset-4">
                {t.retryPhotos}
              </button>
            </div>
          )}
          <div className="mt-9 space-y-2.5">
            <Link to={`/community/suggestions/${sentId}`} className="flex min-h-12 items-center justify-center rounded-full bg-graphite text-[0.84rem] text-paper-lit">
              {t.seeMine}
            </Link>
            <Link to="/community" className="flex min-h-12 items-center justify-center rounded-full text-[0.84rem] text-graphite ring-1 ring-graphite/20">
              {t.backToCommunity}
            </Link>
            <button
              type="button"
              onClick={() => {
                setName('')
                setArea('')
                setReason('')
                setLink('')
                setPoint(null)
                setPhotos([])
                setPhotoNote(null)
                setShareNow(true)
                latest.current.markedByHand = false
                setSentId(null)
                setFailedPhotos([])
                setState('idle')
              }}
              className="flex min-h-11 w-full items-center justify-center text-[0.76rem] text-graphite-soft underline decoration-graphite/25 underline-offset-4"
            >
              {t.another}
            </button>
          </div>
        </div>
      </CommunityFrame>
    )
  }

  const busy = state === 'sending' || state === 'uploading'

  return (
    <CommunityFrame back="/community" backLabel={cc.hub.back}>
      <form ref={formRef} onSubmit={(e) => void submit(e)} noValidate className="px-5">
        <h1 className="mt-2 text-[1.7rem] font-extralight tracking-[0.1em] text-graphite">{t.title}</h1>
        <p className="mt-2 text-[0.82rem] font-light leading-relaxed text-graphite-soft">{t.lead}</p>
        <ul className="mt-5 space-y-2">
          {t.points.map((point, i) => (
            <li key={point} className="flex gap-3 text-[0.76rem] leading-snug text-graphite">
              <span aria-hidden className="mt-px flex size-4.5 shrink-0 items-center justify-center rounded-full text-[0.54rem] tabular-nums text-graphite-soft ring-1 ring-graphite/25">{i + 1}</span>
              {point}
            </li>
          ))}
        </ul>
        <p className="mt-5 rounded-xl bg-[#fbf3de] px-4 py-3 text-[0.72rem] leading-relaxed text-graphite ring-1 ring-[#e8d49a]">{t.privacy}</p>

        <div className="mt-6">
          <p className="text-[0.66rem] uppercase tracking-[0.16em] text-graphite-soft">
            {t.photosLabel} <span className="normal-case tracking-normal text-graphite-faint">· {cc.suggestFlow.optional}</span>
          </p>
          <p className="mb-3 mt-1 text-[0.66rem] leading-snug text-graphite-faint">{t.photosFirstHelp}</p>
          <PhotoTray
            photos={photos}
            max={6}
            onChange={(next) => {
              const keep = new Set(next.map((p) => p.key))
              photos.filter((p) => !keep.has(p.key)).forEach((p) => URL.revokeObjectURL(p.src))
              setPhotos(next.map((p) => photos.find((q) => q.key === p.key)!))
            }}
            onAdd={(files) => void addPhotos(files)}
          />
        </div>

        <Field label={t.nameLabel} error={errors.name}>
          {(props) => <input {...props} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder={t.namePlaceholder} autoComplete="off" />}
        </Field>
        <Field label={t.areaLabel} error={errors.area}>
          {(props) => <input {...props} value={area} onChange={(e) => setArea(e.target.value)} maxLength={500} placeholder={t.areaPlaceholder} autoComplete="off" />}
        </Field>

        <div className="mt-6">
          <p className="text-[0.66rem] uppercase tracking-[0.16em] text-graphite-soft">
            {t.pinLabel} <span className="normal-case tracking-normal text-graphite-faint">· {cc.suggestFlow.optional}</span>
          </p>
          <p className="mt-1 text-[0.66rem] text-graphite-faint">{t.pinHint}</p>
          <div role="button" tabIndex={-1} aria-label={t.pinLabel} className="mt-2 cursor-crosshair rounded-xl bg-white/60 p-2 ring-1 ring-graphite/10" onClick={mark}>
            <SadoSketch className="mx-auto max-w-[220px]" label={t.pinLabel} pins={point ? [{ id: 'new', kind: 'suggested', ...point }] : []} />
          </div>
          {photoNote && (
            <div role="status" className="mt-2 space-y-1 text-[0.7rem] leading-relaxed text-graphite-soft">
              <p>{photoNote.kind === 'pin' ? t.fromPhotoPin : photoNote.kind === 'offIsland' ? t.fromPhotoOffIsland : t.fromPhotoNothing}</p>
              {photoNote.area && <p>{t.fromPhotoArea(photoNote.area)}</p>}
              {photoNote.near && <p className="text-graphite">{t.fromPhotoNear(photoNote.near)}</p>}
            </div>
          )}
          {point && (
            <button
              type="button"
              onClick={() => {
                setPoint(null)
                setPhotoNote((note) => (note?.kind === 'pin' ? null : note))
              }}
              className="mt-1 min-h-9 text-[0.68rem] text-graphite-soft underline underline-offset-4"
            >
              {t.pinClear}
            </button>
          )}
        </div>

        <Field label={t.reasonLabel} hint={t.reasonHelp} error={errors.reason}>
          {(props) => (
            <textarea {...props} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} rows={5} placeholder={t.reasonPlaceholder} className={cn(props.className, 'resize-none leading-relaxed')} />
          )}
        </Field>
        <ul className="mt-2 flex flex-wrap gap-2">
          {cc.suggestFlow.prompts.map((prompt) => (
            <li key={prompt}>
              <button
                type="button"
                onClick={() => setReason((text) => (text ? `${text}\n${prompt} ` : `${prompt} `))}
                className="min-h-9 rounded-full bg-white/80 px-3 text-left text-[0.68rem] leading-snug text-graphite-soft ring-1 ring-graphite/12"
              >
                {prompt}
              </button>
            </li>
          ))}
        </ul>

        <Field label={t.linkLabel} hint={cc.suggestFlow.optional} error={errors.link}>
          {(props) => <input {...props} value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" autoCapitalize="none" placeholder="https://" />}
        </Field>


        <fieldset className="mt-8">
          <legend className="text-[0.66rem] uppercase tracking-[0.16em] text-graphite-soft">{t.shareLabel}</legend>
          {([true, false] as const).map((option) => (
            <label key={String(option)} className="mt-2.5 flex min-h-12 items-start gap-3 rounded-xl bg-white/70 px-4 py-3 ring-1 ring-graphite/10">
              <input type="radio" name="share" checked={shareNow === option} onChange={() => setShareNow(option)} className="mt-1 accent-graphite" />
              <span>
                <span className="block text-[0.84rem] text-graphite">{option ? t.sharePublic : t.sharePrivate}</span>
                <span className="mt-0.5 block text-[0.68rem] leading-snug text-graphite-soft">{option ? t.sharePublicHint : t.sharePrivateHint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <fieldset className="mt-8">
          <legend className="text-[0.66rem] uppercase tracking-[0.16em] text-graphite-soft">{t.attributionLabel}</legend>
          {(['anonymous', 'nickname'] as const).map((option) => (
            <label key={option} className="mt-2.5 flex min-h-12 items-center gap-3 rounded-xl bg-white/70 px-4 ring-1 ring-graphite/10">
              <input type="radio" name="attribution" checked={attribution === option} onChange={() => setAttribution(option)} className="accent-graphite" />
              <span className="text-[0.84rem] text-graphite">{option === 'nickname' ? t.nickname(profile?.display_name ?? '') : t.anonymous}</span>
            </label>
          ))}
        </fieldset>

        {problem && (
          <p role="alert" className="mt-6 rounded-xl bg-[#a0442c]/[0.06] px-4 py-3 text-[0.76rem] leading-snug text-[#8a3a26]">
            {problem}
          </p>
        )}

        <button type="submit" disabled={busy} className="mt-8 min-h-13 w-full rounded-full bg-graphite text-[0.9rem] tracking-[0.06em] text-paper-lit disabled:opacity-50">
          {state === 'uploading' ? t.uploading(uploaded, photos.length) : state === 'sending' ? t.submitting : t.submit}
        </button>
        {state === 'uploading' && (
          <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-graphite/10">
            <div className="h-full bg-graphite/60 transition-[width] duration-500" style={{ width: `${(uploaded / Math.max(1, photos.length)) * 100}%` }} />
          </div>
        )}
      </form>
    </CommunityFrame>
  )
}

// 16px text: iOS Safari zooms into any smaller input on focus.
const inputClass =
  'mt-2 block w-full rounded-xl bg-white/85 px-3.5 py-3 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/12 placeholder:text-graphite-faint focus:ring-graphite/35 aria-[invalid=true]:ring-[#a0442c]/60'

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: (props: { id: string; className: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  return (
    <div className="mt-6">
      <label htmlFor={id} className="text-[0.66rem] uppercase tracking-[0.16em] text-graphite-soft">
        {label}
        {hint && <span className="ml-2 normal-case tracking-normal text-graphite-faint">· {hint}</span>}
      </label>
      {children({ id, className: inputClass, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : undefined })}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-[0.7rem] text-[#a0442c]">
          {error}
        </p>
      )}
    </div>
  )
}
