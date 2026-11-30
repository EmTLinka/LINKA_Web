import { useState, type FormEvent } from 'react'

import { useAuth } from '@/features/auth/useAuth'
import { DISPLAY_NAME_MAX, saveProfileText } from '@/features/onboarding/api'
import { COUNTRIES, flagOf } from '@/features/onboarding/data/nationalities'
import { useProfileContext } from '@/features/onboarding/useProfileContext'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/** Nickname and a line about oneself, edited in place. */
export default function ProfileCard() {
  const t = useMemoryMessages().me
  const { user } = useAuth()
  const { profile, apply } = useProfileContext()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')
  const nationality = COUNTRIES.find((c) => c.code === profile?.nationality)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || !name.trim()) return
    setState('saving')
    try {
      apply(await saveProfileText(user.id, { displayName: name, bio }))
      setState('idle')
      setEditing(false)
    } catch {
      setState('failed')
    }
  }

  const field = 'mt-1.5 block w-full rounded-xl bg-white/85 px-3.5 py-3 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/12 focus:ring-graphite/35'

  if (editing) {
    return (
      <form onSubmit={(e) => void save(e)} className="mt-4 space-y-3">
        <label className="block text-[0.7rem] text-graphite-soft">
          {t.nickname}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME_MAX} required className={field} />
        </label>
        <label className="block text-[0.7rem] text-graphite-soft">
          {t.bio}
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} placeholder={t.bioPlaceholder} className={field} />
        </label>
        {state === 'failed' && <p role="alert" className="text-[0.74rem] text-[#a0442c]">{t.saveFailed}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={state === 'saving' || !name.trim()} className="min-h-11 rounded-full bg-graphite px-5 text-[0.8rem] text-paper-lit disabled:opacity-50">{t.save}</button>
          <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-full px-5 text-[0.8rem] text-graphite ring-1 ring-graphite/20">{t.cancel}</button>
        </div>
      </form>
    )
  }

  return (
    <div className="mt-3">
      <p className="text-[1.55rem] font-extralight tracking-[0.06em] text-graphite">
        {profile?.display_name}
        {nationality && <span className="ml-2 text-[1.1rem]">{flagOf(nationality.code)}</span>}
      </p>
      {profile?.bio && <p className="mt-1 whitespace-pre-wrap text-[0.82rem] font-light leading-relaxed text-graphite-soft">{profile.bio}</p>}
      <button
        type="button"
        onClick={() => {
          setName(profile?.display_name ?? '')
          setBio(profile?.bio ?? '')
          setState('idle')
          setEditing(true)
        }}
        className="min-h-11 text-[0.74rem] text-graphite underline decoration-graphite/25 underline-offset-4"
      >
        {t.edit}
      </button>
    </div>
  )
}
