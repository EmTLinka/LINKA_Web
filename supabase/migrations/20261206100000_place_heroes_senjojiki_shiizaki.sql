-- Photographs for 千畳敷 (Aikawa) and 椎崎温泉, the two places still showing
-- the grey placeholder. Both from Wikimedia Commons, by Indiana jo, credited
-- like every other hero (path = app asset base under public/places).
--
--   千畳敷（佐渡相川） 04.jpg          CC0 1.0         (2024-07-26)
--   椎崎温泉 ホテルニュー桂露天風呂.jpg  CC BY-SA 4.0    (2021-09-10)
--     The only free photograph of 椎崎温泉 found: a hotel's open-air bath
--     looking out over Kamo Lake. Replace it when a better one is found.
--
-- Only where no photograph is set yet, so a later choice is never overwritten.

update public.places p
set hero_image_path = v.path,
    hero_image_credit = v.credit,
    hero_image_source_url = v.source,
    hero_image_license = v.license,
    hero_image_license_url = v.license_url
from (values
  ('senjo-jiki', '/places/senjo-jiki', 'Photo: Indiana jo, CC0 (Wikimedia Commons)',
   'https://commons.wikimedia.org/wiki/File:%E5%8D%83%E7%95%B3%E6%95%B7%EF%BC%88%E4%BD%90%E6%B8%A1%E7%9B%B8%E5%B7%9D%EF%BC%89_04.jpg',
   'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'),
  ('shiizaki-onsen', '/places/shiizaki-onsen', 'Photo: Indiana jo, CC BY-SA 4.0 (Wikimedia Commons)',
   'https://commons.wikimedia.org/wiki/File:%E6%A4%8E%E5%B4%8E%E6%B8%A9%E6%B3%89_%E3%83%9B%E3%83%86%E3%83%AB%E3%83%8B%E3%83%A5%E3%83%BC%E6%A1%82%E9%9C%B2%E5%A4%A9%E9%A2%A8%E5%91%82.jpg',
   'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0')
) as v(slug, path, credit, source, license, license_url)
where p.slug = v.slug and p.hero_image_path is null;

update public.place_translations t
set hero_image_alt = v.alt
from public.places p,
  (values
    ('senjo-jiki', 'ja', '佐渡・相川の千畳敷。ごつごつした岩場に囲まれた、底まで透き通る浅い海。'),
    ('senjo-jiki', 'en', 'Senjōjiki at Aikawa, Sado: clear shallow sea among dark, rugged rocks along the coast.'),
    ('senjo-jiki', 'zh-Hans', '佐渡相川的千叠敷：嶙峋的黑色礁岩之间，清澈见底的浅海。'),
    ('shiizaki-onsen', 'ja', '椎崎温泉の宿の露天風呂。石灯籠のある庭の向こうに、緑と加茂湖が見える。'),
    ('shiizaki-onsen', 'en', 'An open-air bath at a Shiizaki Onsen inn, looking past a stone-lantern garden to greenery and Kamo Lake.'),
    ('shiizaki-onsen', 'zh-Hans', '椎崎温泉旅馆的露天浴池，越过带石灯笼的庭院可望见绿树与加茂湖。')
  ) as v(slug, locale, alt)
where p.slug = v.slug and t.place_id = p.id and t.locale = v.locale;
