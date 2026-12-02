import type { Locale } from '@/lib/i18n/locale'

/**
 * Local businesses and experiences around a place, shown as a section on that
 * place's page ("湖のまわりで / Around the lake" for 加茂湖).
 *
 * DISPLAY ONLY, for now. This is static data in the app; it moves to the
 * database later so staff can add and update entries without a release.
 * Every entry already carries what that table will need: `source`,
 * `updatedAt` and `verified`.
 *
 * Nothing here may be invented. A name, address, opening hours, price,
 * contact or link is filled in only once it is confirmed, with its source,
 * and the entry is then marked `verified: true`. Until then the page says
 * "準備中 / Coming soon" for everything but the category itself.
 */

/** Map markers for verified businesses. Off: they are listed on the place page only. */
export const SHOW_AREA_BUSINESS_MARKERS = false

type Text = Partial<Record<Locale, string>> & { ja: string; en: string }

export type HighlightCategory = 'oysters' | 'sake' | 'farms' | 'food'

export type PlaceHighlight = {
  id: string
  category: HighlightCategory
  name: Text
  /** One line. Only what is confirmed; null until it is. */
  summary: Text | null
  /** The business's name. Null, or a placeholder marked as needing confirmation. */
  operator: string | null
  /** https only. Null until confirmed. */
  url: string | null
  /** A licensed photograph with its credit. Null until one exists. */
  photo: HighlightPhoto | null
  /** Where the entry's facts come from. Null until confirmed. */
  source: string | null
  /** `YYYY-MM-DD`: when this entry was last edited. */
  updatedAt: string
  /** Only verified entries may show their details (and, later, a map marker). */
  verified: boolean
  /** Coordinates, once confirmed — needed only for a future map marker. */
  point: { lat: number; lng: number } | null
}

/**
 * A photograph the app ships (public/places/around/<id>-800.jpg, -1600.jpg),
 * re-encoded without metadata, with the credit its licence asks for. It
 * shows what is written in `alt` — never more than the photograph proves.
 */
export type HighlightPhoto = {
  /** App asset base: `<base>-800.jpg` and `<base>-1600.jpg`. */
  base: string
  alt: Text
  /** Shown under the photograph. */
  credit: string
  sourceUrl: string
  license: string
  licenseUrl: string | null
  /**
   * 'licensed': a free licence allows it (credit as above).
   * 'pending': the owner's photograph, used in this prototype with credit
   * only — written permission is still needed before anything is public.
   */
  permission: 'licensed' | 'pending'
}

export type PlaceHighlights = {
  title: Text
  items: readonly PlaceHighlight[]
}

/** The slug of 加茂湖 Kamo Lake (see supabase/migrations_pending/…_kamo_lake.sql). */
export const KAMO_LAKE_SLUG = 'kamo-ko'

const UPDATED = '2026-12-03'

const HIGHLIGHTS: Readonly<Record<string, PlaceHighlights>> = {
  [KAMO_LAKE_SLUG]: {
    title: { ja: '湖のまわりで', en: 'Around the lake', 'zh-Hans': '湖的周边' },
    items: [
      {
        id: 'kamo-oysters',
        category: 'oysters',
        name: { ja: '牡蠣の養殖', en: 'Oyster farming', 'zh-Hans': '牡蛎养殖' },
        summary: { ja: '加茂湖では牡蠣の養殖が行われています。', en: 'Oysters are farmed on Kamo Lake.', 'zh-Hans': '加茂湖有牡蛎养殖。' },
        // TODO: operator, link and source (to be provided).
        operator: null,
        url: null,
        // TODO(permission): ask 新潟県 (佐渡地域振興局) before release; its reuse terms were not found.
        photo: {
          base: '/places/around/kamo-oysters',
          alt: { ja: '加茂湖での牡蠣の養殖風景。', en: 'Oyster farming rafts on Kamo Lake.', 'zh-Hans': '加茂湖上的牡蛎养殖架。' },
          credit: '写真：新潟県「佐渡のお魚情報通信（カキ）」',
          sourceUrl: 'https://www.pref.niigata.lg.jp/sec/sado_nourinsuisan/1198018591532.html',
          license: '© 新潟県（利用条件 未確認）',
          licenseUrl: null,
          permission: 'pending',
        },
        source: null,
        updatedAt: UPDATED,
        verified: false,
        point: null,
      },
      {
        id: 'kamo-sake',
        category: 'sake',
        name: { ja: '水中で熟成させる酒', en: 'Sake aged underwater', 'zh-Hans': '水中熟成的酒' },
        // As the company states it: aged on the seabed off Sado — not in the lake.
        // The company's office is in 加茂歌代, by the lake.
        summary: {
          ja: '佐渡の海底約20mで約半年熟成させた「佐渡海底熟成酒」を手がけています。',
          en: 'Ages sake and wine for about six months on the seabed off Sado, at around 20 m.',
          'zh-Hans': '在佐渡外海约20米深的海底熟成约半年的「佐渡海底熟成酒」。',
        },
        operator: '佐渡潜水株式会社',
        url: 'https://sadosensui.co.jp/kaiteijyukuseisyu/',
        // TODO(permission): the company's photograph ("All Right Reserved") — ask 佐渡潜水 before release.
        photo: {
          base: '/places/around/kamo-sake',
          alt: {
            ja: '佐渡の海底で、海底熟成酒の棚を扱うダイバー。',
            en: 'A diver tending the racks of sea-aged sake on the seabed off Sado.',
            'zh-Hans': '在佐渡海底整理熟成酒架的潜水员。',
          },
          credit: '写真：佐渡潜水株式会社',
          sourceUrl: 'https://sadosensui.co.jp/kaiteijyukuseisyu/',
          license: '© 佐渡潜水株式会社',
          licenseUrl: null,
          permission: 'pending',
        },
        source: 'https://sadosensui.co.jp/kaiteijyukuseisyu/ ; https://sadosensui.co.jp/statement/company/ (checked 2026-12-03)',
        updatedAt: UPDATED,
        verified: true,
        point: null,
      },
      {
        id: 'kamo-farms',
        category: 'farms',
        name: { ja: '湖のまわりの農業', en: 'Farms around the lake', 'zh-Hans': '湖边的农业' },
        // TODO: which farms, one-line description, links and source (to be provided).
        summary: null,
        operator: null,
        url: null,
        photo: {
          base: '/places/around/kamo-farms',
          alt: {
            ja: '国中平野を流れる国府川と、田畑の向こうに連なる大佐渡山地。',
            en: 'The Kokufu River crossing the Kuninaka plain, with fields and the Ōsado mountains beyond.',
            'zh-Hans': '流经国中平原的国府川，田野远处是大佐渡山地。',
          },
          credit: 'Photo: Wakuwaku99, Public domain (Wikimedia Commons)',
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:Kokufu_river_and_%C5%8Csado_Mountains.JPG',
          license: 'Public domain',
          licenseUrl: null,
          permission: 'licensed',
        },
        source: null,
        updatedAt: UPDATED,
        verified: false,
        point: null,
      },
      {
        id: 'kamo-food',
        category: 'food',
        name: { ja: '地元の飲食店と体験', en: 'Local restaurants & experiences', 'zh-Hans': '当地餐饮与体验' },
        // TODO: which restaurants and experiences, links and source (to be provided).
        // TODO(permission): the newspaper's photograph (無断転載禁止) — ask 新潟日報社 before release.
        summary: null,
        operator: null,
        url: null,
        photo: {
          base: '/places/around/kamo-food',
          alt: {
            ja: '加茂湖のカキを使ったカキご飯と付け合わせ。',
            en: 'Oyster rice made with Kamo Lake oysters, with side dishes.',
            'zh-Hans': '用加茂湖牡蛎做的牡蛎饭和配菜。',
          },
          credit: '写真：新潟日報「冬の新潟、さどごはん」',
          sourceUrl: 'https://www.niigata-nippo.co.jp/articles/-/562556',
          license: '© 新潟日報社 — 無断転載禁止',
          licenseUrl: null,
          permission: 'pending',
        },
        source: null,
        updatedAt: UPDATED,
        verified: false,
        point: null,
      },
    ],
  },
}

/** Places whose photograph is not yet chosen: the page shows a placeholder instead. */
const PHOTO_PENDING: ReadonlySet<string> = new Set([])

export function highlightsFor(slug: string): PlaceHighlights | null {
  return HIGHLIGHTS[slug] ?? null
}

export function photoPending(slug: string): boolean {
  return PHOTO_PENDING.has(slug)
}

export function textIn(text: Text, locale: Locale): string {
  return text[locale] ?? text.en
}

/**
 * What a card may show. An unverified entry never shows a link. A photograph
 * is shown when it is licensed and credited — it illustrates the category,
 * and its caption says only what it shows.
 */
export function visibleDetails(item: PlaceHighlight) {
  const photo = item.photo && item.photo.credit && item.photo.sourceUrl.startsWith('https://') ? item.photo : null
  if (!item.verified) return { summary: item.summary, operator: item.operator, url: null, photo }
  return { summary: item.summary, operator: item.operator, url: item.url?.startsWith('https://') ? item.url : null, photo }
}
