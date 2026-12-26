import { expect, test, type Page } from '@playwright/test'
import { choose, pickPicture } from './helpers'

interface Pt { x: number; y: number }
const hook = (page: Page) => ({
  start: (n: number, layout: 'tray' | 'scatter') =>
    page.evaluate(([k, l]) => (window as any).__jigsaw.start(k, 1, l), [n, layout] as const),
  snapshot: () => page.evaluate(() => {
    const st = (window as any).__jigsaw.state
    return {
      pieces: st.pieces.map((p: any) => [p.group, p.placed, p.tray]),
      xy: st.pieces.map((p: any) => [p.x, p.y]) as number[][],
      order: st.order, trayOrder: st.trayOrder,
    }
  }),
  slot: (i: number) => page.evaluate((k) => (window as any).__jigsaw.slotCentre(k) as Pt, i),
  home: (id: number) => page.evaluate((k) => (window as any).__jigsaw.homeCentre(k) as Pt, id),
  visible: () => page.evaluate(() => (window as any).__jigsaw.visibleTray() as number[]),
  view: () => page.evaluate(() => (window as any).__jigsaw.view as { scale: number; ox: number; oy: number }),
})

async function drag(page: Page, path: Pt[]) {
  await page.mouse.move(path[0]!.x, path[0]!.y)
  await page.mouse.down()
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1]!, b = path[k]!
    for (let i = 1; i <= 6; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6)
  }
  await page.mouse.up()
}

test('a puzzle in progress comes back after a reload, exactly as it was', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  const h = hook(page)
  await h.start(50, 'tray')
  // Place one piece and leave another on the table.
  const first = (await h.visible())[0]!
  const s0 = await h.slot(0)
  await drag(page, [s0, { x: s0.x, y: s0.y - 60 }, await h.home(first)])
  const s1 = await h.slot(0)
  await drag(page, [s1, { x: s1.x, y: s1.y - 60 }, { x: 60, y: 300 }])
  // Zoom in a bit, so the view has something to restore.
  await page.keyboard.press('+')
  const before = await h.snapshot()
  const viewBefore = await h.view()
  await page.evaluate(() => (window as any).__jigsaw.saveNow())

  await page.reload()
  await expect(page.locator('#start')).toBeHidden()
  await expect(page.locator('#progress')).toHaveText('1 / 54')
  await expect(page.locator('#tray-count')).toHaveText('52 in tray')
  const after = await h.snapshot()
  expect({ ...after, xy: [] }).toEqual({ ...before, xy: [] })
  // Positions are saved to 0.1 px.
  after.xy.forEach(([x, y], i) => {
    expect(Math.abs(x! - before.xy[i]![0]!)).toBeLessThanOrEqual(0.051)
    expect(Math.abs(y! - before.xy[i]![1]!)).toBeLessThanOrEqual(0.051)
  })
  const viewAfter = await h.view()
  expect(viewAfter.scale).toBeCloseTo(viewBefore.scale)
  expect(viewAfter.ox).toBeCloseTo(viewBefore.ox, 0)
  expect(viewAfter.oy).toBeCloseTo(viewBefore.oy, 0)
})

test('it saves by itself within a second of a move', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  const h = hook(page)
  await h.start(50, 'tray')
  const s0 = await h.slot(0)
  await drag(page, [s0, { x: s0.x, y: s0.y - 60 }, { x: 60, y: 300 }])
  await page.waitForTimeout(1300)
  await page.reload()
  await expect(page.locator('#tray-count')).toHaveText('53 in tray')
})

test('New puzzle asks before replacing one in progress', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  const h = hook(page)
  await h.start(50, 'scatter')
  const before = await h.snapshot()
  await page.locator('#new-btn').click()
  await pickPicture(page)
  await page.locator('#start-go').click()
  await expect(page.locator('#replace')).toBeVisible()
  await page.locator('#replace-keep').click()
  await expect(page.locator('#replace')).toBeHidden()
  await expect(page.locator('#start')).toBeHidden()
  expect(await h.snapshot()).toEqual(before)

  await page.locator('#new-btn').click()
  await pickPicture(page)
  await page.locator('#counts button', { hasText: '96 pieces' }).click()
  await page.locator('#start-go').click()
  await page.locator('#replace-go').click()
  await expect(page.locator('#progress')).toHaveText('0 / 96')
})

test('a finished puzzle is not resumed; the picker opens instead', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  await hook(page).start(50, 'tray')
  await page.evaluate(() => (window as any).__jigsaw.solveAll())
  await expect(page.locator('#done')).toBeVisible()
  await page.reload()
  await expect(page.locator('#picker')).toBeVisible()
  await expect(page.locator('#continue')).toBeHidden()
  // And starting again doesn't ask: nothing is in progress.
  await page.reload()
  await pickPicture(page)
  await page.locator('#start-go').click()
  await expect(page.locator('#replace')).toBeHidden()
  await expect(page.locator('#start')).toBeHidden()
})

test('a damaged save is put aside and the picker opens', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('jigsaw.save.v1', '{"v":1,"imageId":"test-pattern","pieces":[1,2'))
  await page.reload()
  await expect(page.locator('#picker')).toBeVisible()
  await expect(page.locator('#toast')).toContainText("couldn't be opened")
  const kept = await page.evaluate(() => [localStorage.getItem('jigsaw.save.v1'), localStorage.getItem('jigsaw.save.broken')])
  expect(kept[0]).toBeNull()
  expect(kept[1]).toContain('"pieces":[1,2')
})
