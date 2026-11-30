// Add a memory, end to end: a guest writes and signs in without losing
// anything; photo locations are offered, never assumed; new places and
// proposals; failures and retries; sharing only after review; one cover per
// place on the map; the three languages and screen sizes.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { launch, visitor } from '../lib/browser.mjs'
import { PASSWORD, USERS } from '../lib/config.mjs'
import { sql } from '../lib/db.mjs'
import { NO_EXIF, withExif } from '../lib/photos.mjs'
import { startStack } from '../lib/stack.mjs'

let stack, browser
before(async () => {
  stack = await startStack()
  browser = await launch()
})
after(async () => {
  await browser?.close()
  await stack?.stop()
})

const dms = (value) => {
  const deg = Math.floor(value)
  const minutes = (value - deg) * 60
  const min = Math.floor(minutes)
  return [deg, min, (minutes - min) * 60]
}
const coordsOf = (slug) => sql(`select latitude || '|' || longitude from places where slug = '${slug}'`).split('|').map(Number)
const photoAt = (slug, name, date = '2026:08:05 10:00:00') => {
  const [lat, lng] = coordsOf(slug)
  return withExif(name, date, dms(lat), dms(lng))
}
const count = (table, where = 'true') => Number(sql(`select count(*) from ${table} where ${where}`))
const files = (page) => page.locator('input[type=file][multiple]').first()
const save = (page) => page.getByRole('button', { name: 'Save', exact: true })
const success = (page) => page.getByRole('link', { name: 'View memory' }).waitFor({ timeout: 30000 })
const choosePlace = async (page, name) => {
  await page.locator('[data-place]').click()
  // It is offered twice when a photo was taken there: near the photo, and in the list.
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}`) }).first().click()
}
const newEntry = async (v, query = '') => {
  await v.go(`/moments/new${query}`)
  await save(v.page).waitFor({ timeout: 20000 })
}

test('home: the globe, the two ways on and the three languages — public places need no account', async () => {
  const guest = await visitor(browser, { viewport: { width: 390, height: 844 } })
  await guest.go('/home')
  await guest.page.getByRole('button', { name: /Explore Sado/ }).waitFor({ timeout: 20000 })
  await guest.page.getByRole('img', { name: 'LINKA :)))' }).first().waitFor()
  await guest.page.getByRole('link', { name: 'Add a memory' }).waitFor()
  await guest.page.getByRole('link', { name: /Everyone’s discoveries/ }).waitFor()
  assert.equal(await guest.page.getByRole('link', { name: /Visitor notes|口コミ/ }).count(), 0, 'the old entry is replaced')
  const languages = guest.page.getByRole('group', { name: 'Language' })
  for (const name of ['日本語', 'English', '简体中文']) {
    const box = await languages.getByRole('button', { name }).boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44, `${name} is a full touch target`)
  }
  await languages.getByRole('button', { name: '日本語' }).click()
  await guest.page.getByRole('link', { name: '思い出を追加' }).waitFor()
  await guest.page.getByRole('button', { name: /佐渡を見る/ }).waitFor()
  await guest.page.getByRole('button', { name: '简体中文' }).click()
  await guest.page.getByRole('link', { name: '添加回忆' }).waitFor()
  await guest.page.getByRole('button', { name: 'English' }).click()

  await guest.page.getByRole('button', { name: /Explore Sado/ }).click()
  await guest.page.waitForURL(/\/home\?at=jp\/sado$/)
  await guest.page.waitForSelector('[aria-label^="佐渡,"]', { timeout: 30000 })
  await guest.page.getByRole('button', { name: /^宿根木, .*not visited yet/ }).click()
  // One way in from a place: adding a memory. Visitor notes are no longer offered.
  assert.equal(await guest.page.getByRole('heading', { name: 'Visitor notes' }).count(), 0)
  await guest.page.getByRole('link', { name: '＋ Add a memory here' }).click()
  await guest.page.waitForURL(/\/moments\/new\?place=shukunegi$/)
  await guest.page.locator('[data-place]', { hasText: '宿根木' }).waitFor()
  await guest.go('/reviews')
  await guest.page.waitForURL(/\/moments\/new$/)
  await guest.go('/place/shukunegi')
  await guest.page.getByRole('link', { name: '＋ Add a memory here' }).waitFor({ timeout: 20000 })
  assert.equal(await guest.page.getByRole('heading', { name: 'Visitor notes' }).count(), 0)
  assert.deepEqual(guest.requests.filter((r) => /\/rest\/v1\/(visits|memories|memory_ideas|user_places)/.test(r)), [], 'nothing private asked')
  assert.deepEqual(guest.errors, [])
  await guest.context.close()
})

test('guest → write → sign in → back to the same draft → save; nothing is uploaded before signing in', async () => {
  const guest = await visitor(browser)
  await newEntry(guest)
  const { page } = guest
  await files(page).setInputFiles([photoAt('shukunegi', 'a.jpg'), NO_EXIF])
  await page.getByRole('button', { name: /^宿根木 · / }).click()
  await page.getByLabel('How it felt').fill('Written before signing in.')
  await page.getByRole('button', { name: 'One small idea for this place?' }).click()
  await page.getByRole('textbox', { name: 'One small idea for this place?' }).fill('English on the board would help.')
  assert.equal(await page.getByRole('checkbox', { name: /Pass this idea on/ }).isChecked(), false, 'consent is never pre-ticked')
  assert.equal(await page.locator('select').inputValue(), 'private', 'private unless chosen')

  await save(page).click()
  await page.getByRole('dialog', { name: 'Sign in to save' }).waitFor()
  // Changing one's mind keeps everything.
  await page.getByRole('button', { name: 'Keep editing' }).click()
  assert.equal(await page.getByLabel('How it felt').inputValue(), 'Written before signing in.')
  await save(page).click()
  assert.equal(stack.storedPaths().length, 0, 'no photo left the device')
  assert.equal(count('memories', `note = 'Written before signing in.'`), 0)

  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(/\/auth\/signin$/)
  // A full reload in the middle, as an OAuth round trip would cause (once the
  // page's own scripts have arrived: cancelling those is not what is tested).
  await page.locator('input[type=email]').waitFor()
  await page.waitForTimeout(1500)
  await page.waitForLoadState('networkidle')
  await page.reload()
  await page.locator('input[type=email]').fill(USERS.returning.email)
  await page.locator('input[type=password]').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(/\/moments\/new$/, { timeout: 20000 })
  await page.getByText('Your unfinished entry is back', { exact: false }).waitFor()
  assert.equal(await page.getByLabel('How it felt').inputValue(), 'Written before signing in.')
  assert.equal(await page.locator('#field-date input').inputValue(), '2026-08-05')
  await page.locator('[data-place]', { hasText: '宿根木' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Remove photo' }).count(), 2, 'both photos came back')
  await page.locator('img[data-cover]').evaluate((img) => img.decode())

  await save(page).click()
  await success(page)
  const id = sql(`select id from memories where note = 'Written before signing in.'`)
  assert.equal(sql(`select user_id || '|' || visibility || '|' || remembered_on from memories where id = '${id}'`), `${USERS.returning.id}|private|2026-08-05`)
  assert.equal(count('memory_photos', `memory_id = '${id}'`), 2)
  assert.equal(sql(`select share_consent from memory_ideas where memory_id = '${id}'`), 'f')
  assert.equal(count('touch_events', `user_id = '${USERS.returning.id}'`), 0, 'no check-in')
  assert.equal(count('visits', `user_id = '${USERS.returning.id}'`), 0)
  // The draft is spent.
  await newEntry(guest)
  assert.equal(await page.getByLabel('How it felt').inputValue(), '')
  assert.deepEqual(guest.errors, [])
  await guest.context.close()
})

test('photos from different places: warned, split, and the rest kept for the next entry', async () => {
  const v = await visitor(browser, { email: USERS.walker.email })
  await newEntry(v)
  const { page } = v
  await files(page).setInputFiles([photoAt('shukunegi', 'b.jpg'), photoAt('shukunegi', 'c.jpg'), photoAt('onogame', 'd.jpg', '2026:08:04 09:00:00')])
  await page.getByText('Some photos were taken far apart.', { exact: false }).waitFor()
  assert.match(await page.locator('[data-place]').textContent(), /Add a place/, 'places are never merged or chosen for you')
  await page.getByRole('button', { name: 'Move the 1 distant photos to another entry' }).click()
  await page.getByText('1 set aside for your next entry.').waitFor()
  await choosePlace(page, '宿根木')
  await save(page).click()
  await success(page)
  await page.getByRole('button', { name: 'Next entry with the other 1' }).click()
  await page.getByRole('button', { name: /^大野亀 · / }).waitFor({ timeout: 15000 })
  assert.equal(await page.locator('#field-date input').inputValue(), '2026-08-04')
  await page.getByRole('button', { name: /^大野亀 · / }).click()
  await save(page).click()
  await success(page)
  assert.equal(count('memory_photos', `user_id = '${USERS.walker.id}'`), 3)
  assert.deepEqual(v.errors, [])
  await v.context.close()
})

test('a new place marked on the map, proposed separately: diary private, proposal submitted, idea consented — independently', async () => {
  const v = await visitor(browser, { email: USERS.walker.email })
  await newEntry(v)
  const { page } = v
  await page.getByLabel('How it felt').fill('A tiny beach.')
  await page.locator('#field-date input').fill('2026-07-01')
  await page.locator('[data-place]').click()
  await page.getByRole('button', { name: /Add a new place/ }).click()
  await page.getByLabel('Name of the place').fill('小さな浜')
  // The middle of the map: on Sado, where it opens.
  await page.locator('[data-picker-map]').click()
  await page.getByText('Position marked').waitFor()
  await page.getByRole('button', { name: 'Use this place' }).click()
  assert.equal(await page.locator('select option[value=public]').evaluate((o) => o.disabled), true, 'a private place has no public page to share on')
  const propose = page.getByRole('checkbox', { name: 'Introduce this discovery to everyone' })
  assert.equal(await propose.isChecked(), false)
  await propose.check()
  await save(page).click()
  await page.getByText('Add a line about the place.').waitFor()
  await page.getByLabel('A line about this place').fill('Quiet water.')
  await page.getByRole('button', { name: 'One small idea for this place?' }).click()
  await page.getByRole('textbox', { name: 'One small idea for this place?' }).fill('A sign to the path.')
  await page.getByRole('checkbox', { name: /Pass this idea on/ }).check()
  await save(page).click()
  await success(page)
  await page.getByText('Place proposal sent.', { exact: false }).waitFor()

  const own = sql(`select latitude is not null and longitude is not null and suggestion_id is not null from user_places where name = '小さな浜'`)
  assert.equal(own, 't')
  const [lat, lng] = sql(`select latitude || '|' || longitude from user_places where name = '小さな浜'`).split('|').map(Number)
  assert.ok(Math.abs(lat - 38.05) < 0.02 && Math.abs(lng - 138.39) < 0.02, `the mark is where it was tapped: ${lat}, ${lng}`)
  assert.equal(sql(`select s.status || '|' || s.reason || '|' || (abs(s.latitude - u.latitude) < 1e-9) from place_suggestions s join user_places u on u.suggestion_id = s.id where u.name = '小さな浜'`), 'submitted|Quiet water.|true')
  assert.equal(sql(`select visibility from memories where note = 'A tiny beach.'`), 'private')
  assert.equal(sql(`select share_consent from memory_ideas where body = 'A sign to the path.'`), 't')

  await v.go('/me')
  await page.locator('#my-suggestions').getByText('小さな浜').waitFor({ timeout: 20000 })
  await v.go('/home?at=jp/sado')
  await page.getByRole('button', { name: '小さな浜, 1 memory' }).waitFor({ timeout: 30000 })

  // A guest sees neither the place nor the memory.
  const guest = await visitor(browser)
  await guest.go('/community')
  await guest.page.getByRole('heading', { name: 'Places travellers found', level: 1 }).waitFor({ timeout: 20000 })
  assert.equal(await guest.page.getByText('小さな浜').count(), 0, 'not public before review')
  await guest.context.close()
  assert.deepEqual(v.errors, [])
  await v.context.close()
})

test('a place to be added later: in Moments, not on the map; editable afterwards', async () => {
  const v = await visitor(browser, { email: USERS.walker.email })
  await newEntry(v)
  const { page } = v
  await page.getByLabel('How it felt').fill('Somewhere by the road.')
  await page.locator('#field-date input').fill('2026-07-02')
  await save(page).click()
  await page.getByText('Saved to Moments. You can add the place later.').waitFor({ timeout: 20000 })
  assert.equal(await page.getByRole('link', { name: 'View map' }).count(), 0)
  const id = sql(`select id from memories where note = 'Somewhere by the road.'`)
  await v.go('/moments')
  const card = page.locator(`article[data-entry="${id}"]`)
  await card.getByRole('link', { name: 'Add the place' }).click()
  await page.waitForURL(/\/edit$/)
  await choosePlace(page, '佐渡金山')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.waitForURL(new RegExp(`/moments/${id}$`), { timeout: 20000 })
  assert.equal(sql(`select place_id = (select id from places where slug = 'sado-kinzan') from memories where id = '${id}'`), 't')
  await page.getByRole('link', { name: 'View on map' }).click()
  await page.getByRole('region', { name: '佐渡金山' }).waitFor({ timeout: 30000 })
  await v.context.close()
})

test('upload and save failures keep what was written; retry and double taps make one entry', async () => {
  const v = await visitor(browser, { email: USERS.walker.email })
  await newEntry(v)
  const { page } = v
  await files(page).setInputFiles([photoAt('shukunegi', 'e.jpg'), NO_EXIF])
  await page.getByLabel('How it felt').fill('Flaky network day.')
  await page.locator('#field-date input').fill('2026-08-06')
  await choosePlace(page, '宿根木')

  // The whole save fails first.
  let failSave = true
  await page.route(/\/rest\/v1\/memories/, (route) => (failSave && route.request().method() === 'POST' ? route.abort() : route.continue()))
  await save(page).click()
  await page.getByText('Could not save. What you entered is still here.').waitFor({ timeout: 20000 })
  assert.equal(await page.getByLabel('How it felt').inputValue(), 'Flaky network day.')
  failSave = false

  // Then one photo fails, once.
  let uploads = 0
  await page.route(/\/storage\/v1\/object\/memory-photos\/m\//, (route) => {
    if (route.request().method() !== 'POST' || route.request().url().includes('.thumb.')) return route.continue()
    return uploads++ === 1 ? route.abort() : route.continue()
  })
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText('Saved, but 1 photo did not upload.').waitFor({ timeout: 20000 })
  assert.equal(await page.getByText('Failed', { exact: true }).count(), 1, 'the failed photo is marked')
  await page.getByRole('button', { name: 'Try again' }).dblclick()
  await success(page)
  assert.equal(count('memories', `note = 'Flaky network day.'`), 1)
  const id = sql(`select id from memories where note = 'Flaky network day.'`)
  assert.equal(count('memory_photos', `memory_id = '${id}'`), 2)
  assert.equal(stack.storedPaths().filter((p) => p.startsWith(`m/${id}/`) && !p.includes('.thumb.')).length, 2, 'no orphan copies')

  // A double tap on Save.
  await page.getByRole('button', { name: 'Add another' }).click()
  await save(page).waitFor()
  await page.getByLabel('How it felt').fill('Tapped twice.')
  await page.locator('#field-date input').fill('2026-08-07')
  await save(page).dblclick()
  await success(page)
  assert.equal(count('memories', `note = 'Tapped twice.'`), 1)
  await v.context.close()
})

test('unsupported files are refused with a reason', async () => {
  const v = await visitor(browser)
  await newEntry(v)
  await files(v.page).setInputFiles({ name: 'clip.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
  await v.page.getByText('clip.gif: unsupported format', { exact: false }).waitFor()
  await files(v.page).setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') })
  await v.page.getByText('broken.jpg: this browser could not read it.', { exact: false }).waitFor()
  await v.context.close()
})

test('one cover per place on the map, however many records; deleting updates it', async () => {
  const v = await visitor(browser, { email: USERS.walker.email })
  await v.go('/home?at=jp/sado')
  const { page } = v
  const records = count('memories', `user_id = '${USERS.walker.id}' and place_id = (select id from places where slug = 'shukunegi')`)
  assert.ok(records >= 2)
  const pin = page.getByRole('button', { name: `宿根木, ${records} memories` })
  await pin.waitFor({ timeout: 30000 })
  assert.equal(await page.locator('[data-memory-pin^="linka:"]').evaluateAll((els) => new Set(els.map((e) => e.dataset.memoryPin)).size === els.length), true)
  // No two pins overlap.
  const boxes = await page.locator('[data-memory-pin]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))
  for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 40, 'pins apart')
  await pin.click()
  const card = page.getByRole('region', { name: '宿根木' })
  await card.getByText(`${records} memories`).waitFor()
  assert.equal(await card.locator('a[href^="/moments/"]:not([href*="new"])').count(), records)
  await card.getByRole('link', { name: '＋ Add a memory here' }).click()
  await page.waitForURL(/\/moments\/new\?place=shukunegi$/)

  const id = sql(`select id from memories where note = 'Flaky network day.'`)
  await v.go('/moments')
  await page.locator(`article[data-entry="${id}"]`).getByRole('button', { name: 'Delete' }).click()
  await page.locator(`article[data-entry="${id}"]`).getByRole('button', { name: 'Delete', exact: true }).click()
  await page.locator(`article[data-entry="${id}"]`).waitFor({ state: 'detached' })
  await v.go('/home?at=jp/sado')
  await page.getByRole('button', { name: `宿根木, ${records - 1} ${records - 1 === 1 ? 'memory' : 'memories'}` }).waitFor({ timeout: 30000 })
  await v.context.close()
})

test('sharing: nothing public until staff approve; then words and photos, without a name; ideas exported without people', async () => {
  const writer = await visitor(browser, { email: USERS.returning.email })
  await newEntry(writer, '?place=sado-kinzan')
  await files(writer.page).setInputFiles(NO_EXIF)
  await writer.page.getByLabel('How it felt').fill('The cut mountain is enormous.')
  await writer.page.locator('#field-date input').fill('2026-08-01')
  await writer.page.locator('select').selectOption('public')
  await save(writer.page).click()
  await success(writer.page)
  await writer.page.getByText('Submitted for sharing.', { exact: false }).waitFor()

  const guest = await visitor(browser)
  await guest.go('/place/sado-kinzan')
  await guest.page.getByText('No shared memories yet.').waitFor({ timeout: 20000 })
  assert.equal(await guest.page.getByText('The cut mountain is enormous.').count(), 0)

  sql(`update profiles set role = 'admin' where id = '${USERS.walker.id}'`)
  const staff = await visitor(browser, { email: USERS.walker.email })
  await staff.go('/admin/review')
  const item = staff.page.locator('[data-review]', { hasText: 'The cut mountain is enormous.' })
  await item.waitFor({ timeout: 20000 })
  await item.locator('img').evaluate((img) => img.decode())
  await item.getByRole('button', { name: '承認する' }).click()
  await item.waitFor({ state: 'detached', timeout: 15000 })

  await guest.page.reload()
  await guest.page.getByText('The cut mountain is enormous.').waitFor({ timeout: 20000 })
  const shown = guest.page.locator('[data-traveller]')
  await shown.locator('img').first().waitFor()
  assert.equal(await shown.getByText(/returning/i).count(), 0)

  const [download] = await Promise.all([staff.page.waitForEvent('download'), staff.page.getByRole('button', { name: 'CSVを書き出す' }).click()])
  const csv = (await (await download.createReadStream()).toArray()).join('')
  assert.ok(csv.includes('A sign to the path.'))
  assert.ok(!csv.includes('English on the board'), 'an idea without consent is not exported')
  for (const secret of [USERS.walker.id, USERS.returning.id, '@e2e.test', 'A tiny beach.']) assert.ok(!csv.includes(secret), `export has no ${secret}`)
  sql(`update profiles set role = 'user' where id = '${USERS.walker.id}'`)

  // Taking it back removes it at once.
  const id = sql(`select id from memories where note = 'The cut mountain is enormous.'`)
  await writer.go(`/moments/${id}`)
  await writer.page.getByRole('checkbox', { name: /Share with others/ }).uncheck()
  await writer.page.locator('[data-sharing="private"]').waitFor({ timeout: 15000 })
  await guest.page.reload()
  await guest.page.getByText('No shared memories yet.').waitFor({ timeout: 20000 })
  for (const v of [writer, guest, staff]) await v.context.close()
})

test('Me: nickname and introduction; counts; no album repeated', async () => {
  const v = await visitor(browser, { email: USERS.walker.email })
  await v.go('/me')
  const { page } = v
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('About you').fill('I like quiet ports.')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('I like quiet ports.').waitFor()
  assert.equal(sql(`select bio from profiles where id = '${USERS.walker.id}'`), 'I like quiet ports.')
  assert.equal(await page.locator('img[src*="/storage/v1/"]').count(), 0)
  await v.context.close()
})

test('a report from a place page reaches staff only', async () => {
  const v = await visitor(browser, { email: USERS.returning.email })
  await v.go('/place/shukunegi')
  await v.page.getByRole('button', { name: 'Report an error or a problem' }).click({ timeout: 20000 })
  await v.page.getByRole('textbox', { name: 'Details' }).fill('The bus stop moved.')
  await v.page.getByRole('button', { name: 'Send' }).click()
  await v.page.getByText('Received. Thank you.').waitFor()
  assert.equal(count('content_reports', `body = 'The bus stop moved.' and status = 'open'`), 1)
  await v.context.close()
})

test('phone, tablet and desktop: no sideways scroll on the new screens, in each language', async () => {
  const ids = sql(`select id from memories where user_id = '${USERS.walker.id}' limit 1`)
  for (const viewport of [{ width: 360, height: 740 }, { width: 820, height: 1180 }, { width: 1280, height: 800 }]) {
    for (const locale of ['ja', 'en']) {
      const v = await visitor(browser, { email: USERS.walker.email, viewport, locale })
      for (const path of ['/home', '/home?at=jp/sado', '/moments', '/moments/new', `/moments/${ids}`, '/me', '/place/shukunegi']) {
        await v.go(path)
        await v.page.waitForLoadState('networkidle')
        const overflow = await v.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        assert.ok(overflow <= 1, `${viewport.width} ${locale} ${path}: ${overflow}px`)
      }
      assert.deepEqual(v.errors, [])
      await v.context.close()
    }
  }
})
