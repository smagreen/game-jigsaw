import { expect, test, type Page } from '@playwright/test'
import { choose, pickPicture } from './helpers'

interface Pt { x: number; y: number }
const j = (page: Page) => ({
  start: (layout: 'tray' | 'scatter') => page.evaluate((l) => (window as any).__jigsaw.start(50, 1, l), layout),
  slot: (i: number) => page.evaluate((k) => (window as any).__jigsaw.slotCentre(k) as Pt, i),
  visible: () => page.evaluate(() => (window as any).__jigsaw.visibleTray() as number[]),
  home: (id: number) => page.evaluate((k) => (window as any).__jigsaw.homeCentre(k) as Pt, id),
  centre: (id: number) => page.evaluate((k) => (window as any).__jigsaw.pieceCentre(k) as Pt, id),
  piece: (id: number) => page.evaluate((k) => {
    const p = (window as any).__jigsaw.state.pieces[k]
    return { placed: p.placed as boolean, tray: p.tray as boolean }
  }, id),
  view: () => page.evaluate(() => (window as any).__jigsaw.view as { scale: number; ox: number; oy: number }),
  trayScroll: () => page.evaluate(() => (window as any).__jigsaw.trayScroll as number),
})

/** A drag in small steps, so the tray can tell a swipe from a pull. */
async function drag(page: Page, path: Pt[]) {
  await page.mouse.move(path[0]!.x, path[0]!.y)
  await page.mouse.down()
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1]!, b = path[k]!
    for (let i = 1; i <= 6; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6)
  }
  await page.mouse.up()
}

/** One ◀ / ▶ press: the distance between slots 0 and k for the largest whole k on screen, minus one slot. */
async function pageSizeOf(page: Page) {
  return page.evaluate(() => {
    const w = window as any
    const a = w.__jigsaw.slotCentre(0).x, b = w.__jigsaw.slotCentre(1).x
    const stepPx = b - a
    const tray = document.getElementById('table')!.getBoundingClientRect().width - 52 - 162
    return Math.max(stepPx, Math.floor(tray / stepPx - 1) * stepPx)
  })
}

async function open(page: Page) {
  await page.goto('/')
  await choose(page)
}

test('the start layout choice is used and remembered', async ({ page }) => {
  await page.goto('/')
  await pickPicture(page)
  await expect(page.locator('#layouts [data-layout="tray"]')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#layouts [data-layout="scatter"]').click()
  await page.locator('#start-go').click()
  await expect(page.locator('#progress')).toHaveText(/^0 \/ \d+$/)
  await expect(page.locator('#tray-ui')).toBeHidden()
  await page.reload() // resumes the scattered puzzle
  await expect(page.locator('#progress')).toHaveText(/^0 \/ \d+$/)
  await page.locator('#new-btn').click()
  await pickPicture(page)
  await expect(page.locator('#layouts [data-layout="scatter"]')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#layouts [data-layout="tray"]').click()
  await page.locator('#start-go').click()
  await page.locator('#replace-go').click()
  await expect(page.locator('#tray-ui')).toBeVisible()
})

test('pull pieces out of the tray, place one, put one back', async ({ page }) => {
  await open(page)
  const h = j(page)
  await h.start('tray')
  await expect(page.locator('#tray-count')).toHaveText('54 in tray')

  // Pull the first tray piece up and onto its place in the frame.
  const first = (await h.visible())[0]!
  const s0 = await h.slot(0)
  const home = await h.home(first)
  await drag(page, [s0, { x: s0.x, y: s0.y - 60 }, home])
  expect(await h.piece(first)).toEqual({ placed: true, tray: false })
  await expect(page.locator('#tray-count')).toHaveText('53 in tray')
  await expect(page.locator('#progress')).toHaveText('1 / 54')

  // Pull another out to an empty bit of table, then drop it back on slot 2.
  const second = (await h.visible())[0]!
  const s = await h.slot(0)
  await drag(page, [s, { x: s.x, y: s.y - 60 }, { x: 80, y: 200 }])
  expect((await h.piece(second)).tray).toBe(false)
  await expect(page.locator('#tray-count')).toHaveText('52 in tray')
  const c = await h.centre(second)
  await drag(page, [c, await h.slot(2)])
  expect((await h.piece(second)).tray).toBe(true)
  expect((await h.visible())[2]).toBe(second)
  await expect(page.locator('#tray-count')).toHaveText('53 in tray')
})

test('swipe and buttons scroll the tray; Edges shows only edge pieces', async ({ page }) => {
  await open(page)
  const h = j(page)
  await h.start('tray')
  const s = await h.slot(3)
  await drag(page, [s, { x: s.x - 300, y: s.y }])
  expect(await h.trayScroll()).toBeGreaterThan(250)
  // Let any fling settle, then page back and forward.
  let settled = -1
  await expect.poll(async () => { const v = await h.trayScroll(); const same = v === settled; settled = v; return same }).toBe(true)
  await page.locator('#tray-prev').click()
  await expect.poll(() => h.trayScroll()).toBe(Math.max(0, settled - (await pageSizeOf(page))))
  const back = await h.trayScroll()
  await page.locator('#tray-next').click()
  await expect.poll(() => h.trayScroll()).toBeGreaterThan(back + 200)

  await page.locator('#edges-btn').click()
  await expect(page.locator('#tray-count')).toHaveText('26 edges')
  expect(await h.trayScroll()).toBe(0)
  await page.locator('#edges-btn').click()
  await expect(page.locator('#tray-count')).toHaveText('54 in tray')
})

test('Ctrl + wheel zooms, the wheel pans, 0 fits', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no mouse wheel on the iPad')
  await open(page)
  const h = j(page)
  await h.start('tray')
  const fit = await h.view()
  await page.mouse.move(400, 300)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -300)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await h.view()).scale).toBeGreaterThan(fit.scale * 1.5)
  const zoomed = await h.view()
  await page.mouse.wheel(0, 120)
  await expect.poll(async () => (await h.view()).oy).toBeLessThan(zoomed.oy - 50)
  expect((await h.view()).scale).toBeCloseTo(zoomed.scale)
  await page.keyboard.press('0')
  expect(await h.view()).toEqual(fit)
})

test('dragging empty table pans it', async ({ page }) => {
  await open(page)
  const h = j(page)
  await h.start('tray')
  const before = await h.view()
  await drag(page, [{ x: 300, y: 250 }, { x: 360, y: 290 }])
  const after = await h.view()
  expect(after.ox - before.ox).toBeCloseTo(60, 0)
  expect(after.oy - before.oy).toBeCloseTo(40, 0)
})

test('the reference picture shows, hides and can add a faint copy', async ({ page }) => {
  await open(page)
  await expect(page.locator('#ref')).toBeHidden()
  await page.locator('#ref-btn').click()
  await expect(page.locator('#ref')).toBeVisible()
  await expect(page.locator('#ref-btn')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#ghost-box').check()
  await page.locator('#ref-close').click()
  await expect(page.locator('#ref')).toBeHidden()
  await page.reload() // resumes the puzzle
  await page.locator('#ref-btn').click()
  await expect(page.locator('#ghost-box')).toBeChecked()
})

test('Fit fills the screen with the frame; the background choice is remembered', async ({ page }) => {
  await open(page)
  const h = j(page)
  await h.start('tray')
  // With the tray layout and an empty table, the frame should fill most of the space.
  const tl = await h.home(0), br = await h.home(53)
  const box = await page.locator('#table').boundingBox()
  const cell = (await h.home(1)).x - tl.x
  const frameW = br.x - tl.x + cell
  const frameH = br.y - tl.y + cell
  const areaH = box!.height - (box!.height >= 600 ? 116 : 92)
  expect(Math.max(frameW / box!.width, frameH / areaH)).toBeGreaterThan(0.85)

  await page.locator('#settings-btn').click()
  await expect(page.locator('#swatches button')).toHaveCount(5)
  await expect(page.locator('#swatches [data-theme="linen"]')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#swatches [data-theme="slate"]').click()
  await page.locator('#settings-done').click()
  const bg = () => page.evaluate(() => getComputedStyle(document.getElementById('bar')!).backgroundColor)
  expect(await bg()).toBe('rgb(31, 39, 34)')
  await page.reload()
  expect(await bg()).toBe('rgb(31, 39, 34)')
})
