import { textIn, visibleDetails, type PlaceHighlights as Highlights } from '@/features/places/highlights'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { HTML_LANG } from '@/lib/i18n/locale'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * "湖のまわりで / Around the lake": local businesses and experiences, one card
 * each. An unconfirmed detail is never guessed — it reads "準備中 / Coming soon".
 */
export default function PlaceHighlights({ highlights, tabIndex = 0 }: { highlights: Highlights; tabIndex?: number }) {
  const copy = useMessages()
  const { locale } = useLocale()

  return (
    <section className="mt-5" aria-labelledby="place-highlights">
      <h3 id="place-highlights" className="mb-1.5 text-[0.58rem] uppercase tracking-[0.22em] text-graphite-soft">
        {textIn(highlights.title, locale)}
      </h3>
      <ul className="grid grid-cols-2 gap-2">
        {highlights.items.map((item) => {
          const shown = visibleDetails(item)
          return (
            <li key={item.id} data-verified={item.verified} className="overflow-hidden rounded-xl bg-white/60 ring-1 ring-graphite/[0.07]">
              {shown.photo ? (
                <figure>
                  <img
                    src={`${shown.photo.base}-800.jpg`}
                    srcSet={`${shown.photo.base}-800.jpg 800w, ${shown.photo.base}-1600.jpg 1600w`}
                    sizes="(max-width: 448px) 50vw, 220px"
                    alt={textIn(shown.photo.alt, locale)}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <figcaption className="px-3 pt-1 text-[0.5rem] leading-tight text-graphite-faint">
                    <a href={shown.photo.sourceUrl} target="_blank" rel="noreferrer" tabIndex={tabIndex} className="underline decoration-graphite/20 underline-offset-2">
                      {shown.photo.credit}
                    </a>
                    {shown.photo.licenseUrl && (
                      <>
                        {' · '}
                        <a href={shown.photo.licenseUrl} target="_blank" rel="noreferrer" tabIndex={tabIndex} className="underline decoration-graphite/20 underline-offset-2">
                          {shown.photo.license}
                        </a>
                      </>
                    )}
                  </figcaption>
                </figure>
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#ebe3d6]/60">
                  <span className="text-[0.56rem] tracking-[0.12em] text-graphite-faint">{copy.place.photoComingSoon}</span>
                </div>
              )}
              <div className="px-3 pb-3 pt-2">
                <p className="text-[0.54rem] uppercase tracking-[0.18em] text-[#8a4a4a]/80">{copy.place.highlightCategory[item.category]}</p>
                <p lang={HTML_LANG[locale]} className="mt-0.5 text-[0.78rem] leading-snug tracking-[0.02em] text-graphite">
                  {textIn(item.name, locale)}
                </p>
                {shown.operator && <p className="mt-0.5 text-[0.62rem] text-graphite-soft">{shown.operator}</p>}
                <p className="mt-1 text-[0.66rem] font-light leading-snug text-graphite-soft">
                  {shown.summary ? textIn(shown.summary, locale) : copy.place.comingSoon}
                </p>
                {shown.url ? (
                  <a
                    href={shown.url}
                    target="_blank"
                    rel="noreferrer"
                    tabIndex={tabIndex}
                    className="mt-1.5 inline-flex min-h-9 items-center text-[0.64rem] text-graphite underline decoration-graphite/30 underline-offset-2"
                  >
                    {copy.place.official}
                  </a>
                ) : (
                  // One "Coming soon" is enough when the description already says it.
                  shown.summary && <p className="mt-1.5 text-[0.6rem] tracking-[0.08em] text-graphite-faint">{copy.place.comingSoon}</p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
