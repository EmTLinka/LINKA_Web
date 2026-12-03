-- Simplified Chinese for the Sado places that already have a Japanese and an
-- English introduction: the introduction, the locality and the practical
-- information. Translated from those two texts, adding nothing; the date the
-- practical information was checked stays the Japanese row's.
--
-- 千畳敷 and 椎崎温泉 have no introduction yet in any language, so the
-- Chinese reader keeps seeing the Japanese rows there (with the note saying so).

update public.place_translations t
set short_description = v.description,
    locality = v.locality,
    practical_info = v.practical::jsonb,
    practical_info_as_of = ja.practical_info_as_of
from public.places p,
  (values
    ('donden-kogen',
     '佐渡市',
     '正式名称为多多良峰（タダラ峰）。由三座海拔约900米的山组成的高原一带，高山植物和山野草丰富，从春季到初夏有许多人前来徒步。',
     '{"access": "冬季钝岭山道路（ドンデン線）封闭"}'),
    ('kamo-ko',
     '佐渡市',
     '佐渡的咸淡水湖，湖中养殖牡蛎。',
     null),
    ('onogame',
     '佐渡市 愿',
     '突出于外海府海岸、海拔167米的整块巨岩。周围是飞岛萱草（トビシマカンゾウ）的群生地，最佳观赏期为5月下旬至6月上旬。',
     null),
    ('sado-kinzan',
     '佐渡市 下相川',
     '管理和保护相川金银山的观光设施，相川金银山是世界遗产「佐渡岛金山」的主要矿山。「佐渡金山路线」会走访江户时代的采矿坑道「宗太夫坑」和明治32年（1899年）开凿的机械挖掘坑道「道游坑」，还能近距离看到「道游之割户」。',
     '{"admission": "佐渡金山路线：成人（初中生及以上）1,500日元，小学生750日元", "closed": "全年无休（可能因天气或设备检修临时闭馆）", "hours": "4月至10月 8:00–16:00（17:30闭馆）；11月至3月 8:30–15:30（17:00闭馆）"}'),
    ('shukunegi',
     '佐渡市 宿根木',
     '自中世纪起就有港口的村落，江户后期至明治初期因北前船贸易而繁荣。以船板为墙的民居密集在小小的海湾里，被选为日本国家重要传统建筑群保存地区。',
     null),
    ('toki-no-mori',
     '佐渡市 新穗',
     '位于国中平原东侧新穗的公园，园内有朱鹮资料展示馆，以及可以近距离观看人工饲养朱鹮的朱鹮交流广场。',
     '{"admission": "保护协力费：成人500日元，中小学生200日元", "closed": "12月至2月的星期一及年末年初（3月至11月无休）", "hours": "8:30–17:00（最晚入馆16:30）"}')
  ) as v(slug, locality, description, practical)
join public.place_translations ja on ja.locale = 'ja'
where p.slug = v.slug
  and t.place_id = p.id
  and t.locale = 'zh-Hans'
  and ja.place_id = p.id;
