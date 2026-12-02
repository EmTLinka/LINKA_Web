-- ============================================================================
-- 加茂湖 Kamo Lake — a new published destination in 佐渡. PENDING REVIEW.
-- Not in supabase/migrations/, so `db push` cannot apply it. On approval: move
-- it into supabase/migrations/ (after every migration already applied there).
--
-- Adds, and changes nothing else:
--   1. places              kamo-ko, under the 佐渡 region, discoverable
--   2. place_translations  ja / en / zh-Hans names; a one-line introduction
--                          in ja and en with only confirmed facts
--   3. touchpoints         one Touch Point, so the place has a /t/:public_id
--                          for its NFC tag (the same rule as every place)
--   4. hero photograph     public/places/kamo-ko-800.jpg / -1600.jpg, cropped
--                          to 16:9 and re-encoded without metadata, credited
--                          as 20260929100100_place_heroes.sql does. Licence
--                          checked through the Wikimedia Commons API on
--                          2026-12-03. The Commons title says 羽茂湖 — a slip:
--                          the photograph shows 加茂湖 behind Ryōtsu. The crop
--                          is shared under the same CC BY-SA 4.0.
--
-- Effect elsewhere: 佐渡's "places explored" total grows by one for everyone.
--
-- The page's "湖のまわりで / Around the lake" cards are NOT here yet: they
-- are static data in src/features/places/highlights.ts until they move to
-- the database.
--
-- TODO before release (nothing below is invented; these are left empty):
--   - official_url, source_url and place_sources rows for the introduction
--   - practical_info (hours, fees, access) — only if a source states them
--   - locality beyond 佐渡市 / Sado
--   - coordinates: the lake's centre from ja.wikipedia 加茂湖 (38.06889,
--     138.43000). Move them to where the NFC tag will actually stand.
-- ============================================================================

insert into public.places
  (slug, parent_id, kind, native_name, native_locale, romanized_name, latitude, longitude,
   timezone, official_url, status, discovery_enabled, label_side)
select 'kamo-ko', r.id, 'destination', '加茂湖', 'ja', 'Kamo-ko', 38.06889, 138.43000,
       'Asia/Tokyo', null, 'published', true, 'left'
from public.places r
where r.slug = 'sado'
on conflict (slug) do nothing;

insert into public.place_translations
  (place_id, locale, name, official_name, locality, short_description, practical_info,
   practical_info_as_of, source_url, content_checked_at)
select p.id, v.locale, v.name, null, v.locality, v.short_description, null, null, null, null
from public.places p,
  (values
    ('ja', '加茂湖', '佐渡市', '佐渡の汽水湖。牡蠣の養殖が行われています。'),
    ('en', 'Kamo Lake', 'Sado', 'A brackish lake on Sado, where oysters are farmed.'),
    ('zh-Hans', '加茂湖', null, null)
  ) as v(locale, name, locality, short_description)
where p.slug = 'kamo-ko'
on conflict (place_id, locale) do nothing;

-- One real Touch Point, as 20261116140000_place_touchpoints.sql gives every
-- published destination: an unreadable public_id is the URL on its tag.
insert into public.touchpoints
  (place_id, name, code, touchpoint_type, access_mode, is_active, is_test, public_id, latitude, longitude)
select p.id, 'Main / General', p.slug || '-main', 'place', 'account_first', true, false,
       public.generate_public_id(), p.latitude, p.longitude
from public.places p
where p.slug = 'kamo-ko'
  and not exists (select 1 from public.touchpoints t where t.place_id = p.id);

update public.places
set hero_image_path = '/places/kamo-ko',
    hero_image_credit = 'Photo: Koda6029, CC BY-SA 4.0 (Wikimedia Commons)',
    hero_image_source_url = 'https://commons.wikimedia.org/wiki/File:%E9%87%91%E5%8C%97%E5%B1%B1%E3%81%8B%E3%82%89%E4%B8%A1%E6%B4%A5%E6%B9%BE%E3%81%A8%E7%BE%BD%E8%8C%82%E6%B9%96%E3%82%92%E7%9C%BA%E3%82%81%E3%82%8B%EF%BC%92.jpg',
    hero_image_license = 'CC BY-SA 4.0',
    hero_image_license_url = 'https://creativecommons.org/licenses/by-sa/4.0'
where slug = 'kamo-ko' and hero_image_path is null;

update public.place_translations t
set hero_image_alt = v.alt
from public.places p,
  (values
    ('ja', '金北山の緑の斜面から見下ろす両津湾と、両津の町並みの奥に広がる加茂湖。'),
    ('en', 'Ryōtsu Bay seen from the green slopes of Mt. Kinpoku, with Kamo Lake spreading behind the town of Ryōtsu.'),
    ('zh-Hans', '从金北山的绿色山坡俯瞰两津湾，两津街区后方是加茂湖。')
  ) as v(locale, alt)
where p.slug = 'kamo-ko' and t.place_id = p.id and t.locale = v.locale;
