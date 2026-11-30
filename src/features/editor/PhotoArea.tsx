import { useRef } from 'react'

import type { EditorPhoto, UploadState } from '@/features/editor/saveMemory'
import { ACCEPT_PHOTOS, MAX_PHOTOS } from '@/features/memories/limits'
import { cn } from '@/lib/cn'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/**
 * The cover large, the others beneath it with the way to add more. Tapping a
 * small photo makes it the cover; each one can be taken out.
 */
export default function PhotoArea({
  photos,
  urls,
  coverKey,
  uploads,
  preparing,
  disabled,
  onAdd,
  onCover,
  onRemove,
}: {
  photos: readonly EditorPhoto[]
  /** A URL to show for each photo's key. */
  urls: Record<string, string>
  coverKey: string | null
  uploads: Record<string, UploadState>
  preparing: boolean
  disabled: boolean
  onAdd: (files: File[]) => void
  onCover: (key: string) => void
  onRemove: (key: string) => void
}) {
  const t = useMemoryMessages().editor
  const library = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const cover = photos.find((p) => p.key === coverKey) ?? photos[0] ?? null
  const others = photos.filter((p) => p.key !== cover?.key)
  const full = photos.length >= MAX_PHOTOS

  const pick = (input: HTMLInputElement | null) => {
    const files = Array.from(input?.files ?? [])
    if (input) input.value = ''
    if (files.length) onAdd(files)
  }

  const inputs = (
    <>
      <input ref={library} type="file" accept={ACCEPT_PHOTOS} multiple className="sr-only" tabIndex={-1} onChange={() => pick(library.current)} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} data-camera onChange={() => pick(camera.current)} />
    </>
  )

  if (!cover) {
    return (
      <div>
        <button
          type="button"
          disabled={disabled || preparing}
          onClick={() => library.current?.click()}
          className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-graphite/30 bg-white/60 text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
        >
          <span aria-hidden className="text-[1.8rem] font-extralight leading-none">＋</span>
          <span className="text-[0.84rem]">{preparing ? t.preparing : t.addPhotos}</span>
        </button>
        <div className="mt-1.5 flex items-center justify-between gap-3">
          <p className="text-[0.68rem] text-graphite-faint">{t.noPhotoHint}</p>
          <button type="button" disabled={disabled} onClick={() => camera.current?.click()} className="min-h-10 shrink-0 text-[0.72rem] text-graphite-soft underline underline-offset-4">
            {t.takePhoto}
          </button>
        </div>
        {inputs}
      </div>
    )
  }

  const remove = (key: string, small: boolean) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onRemove(key)}
      aria-label={t.removePhoto}
      className={cn(
        'absolute flex items-center justify-center rounded-full bg-black/50 text-white outline-none focus-visible:ring-2 focus-visible:ring-white',
        small ? 'right-1 top-1 size-7' : 'right-2 top-2 size-9',
      )}
    >
      <svg aria-hidden viewBox="0 0 10 10" className="size-2.5">
        <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </button>
  )

  const status = (key: string) => {
    const state = uploads[key]
    if (!state) return null
    return (
      <span
        className={cn(
          'absolute bottom-1 left-1 rounded-full px-2 py-0.5 text-[0.6rem] text-white',
          state === 'failed' ? 'bg-[#a0442c]' : 'bg-black/55',
        )}
      >
        {t.photoState[state]}
      </span>
    )
  }

  return (
    <div>
      <figure className="relative overflow-hidden rounded-2xl bg-paper-shade">
        <img src={urls[cover.key]} alt="" data-cover className="block aspect-[4/3] w-full object-cover" />
        <figcaption className="absolute left-2 top-2 rounded-full bg-paper-lit/90 px-2.5 py-1 text-[0.62rem] tracking-[0.1em] text-graphite">{t.cover}</figcaption>
        {remove(cover.key, false)}
        {status(cover.key)}
      </figure>
      <ul className="mt-2 grid grid-cols-3 gap-2">
        {others.map((photo, i) => (
          <li key={photo.key} className="relative overflow-hidden rounded-xl bg-paper-shade">
            <button type="button" disabled={disabled} onClick={() => onCover(photo.key)} aria-label={`${t.makeCover} (${i + 2})`} className="block w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-graphite">
              <img src={urls[photo.key]} alt="" className="block aspect-[4/3] w-full object-cover" />
            </button>
            {remove(photo.key, true)}
            {status(photo.key)}
          </li>
        ))}
        {!full && (
          <li>
            <button
              type="button"
              disabled={disabled || preparing}
              onClick={() => library.current?.click()}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-graphite/30 bg-white/60 text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
            >
              <span aria-hidden className="text-[1.3rem] font-extralight leading-none">＋</span>
              <span className="px-1 text-[0.68rem] leading-tight">{preparing ? t.preparing : t.addPhotos}</span>
            </button>
          </li>
        )}
      </ul>
      {inputs}
    </div>
  )
}
