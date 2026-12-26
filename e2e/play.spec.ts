import { expect, test, type Page } from '@playwright/test'

interface Pt { x: number; y: number }
interface PieceInfo { id: number; col: number; row: number; placed: boolean; group: number }

const hook = (page: Page) => ({
  piece: (id: number) => page.evaluate((i) => {
    const p = (window as any).__jigsaw.state.pieces[i]
    return { id: p.id, col: p.col, row: p.row, placed: p.placed, group: p.group } as PieceInfo
  }, id),
  /** Centre of a piece on screen, after bringing it to the top so a press grabs it. */
  centre: (id: number) => page.evaluate((i) => {
    const j = (window as any).__jigsaw
    j.toTop(i)
    return j.pieceCentre(i) as Pt
  }, id),
  home: (id: number) => page.evaluate((i) => (window as any).__jigsaw.homeCentre(i) as Pt, id),
})

/** Drag from one point to another: by touch on the iPad, by mouse elsewhere. */
async function dragPiece(page: Page, from: Pt, to: Pt) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8)
  }
  await page.mouse.up()
}

test('start a 50-piece puzzle, place pieces by dragging, then finish', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#start')).toBeVisible()
  await expect(page.locator('#counts button')).toHaveCount(6)
  await expect(page.locator('#counts button').first()).toContainText('54 pieces')
  await page.locator('#counts button', { hasText: '54 pieces' }).click()
  await page.locator('#start-go').click()
  await expect(page.locator('#start')).toBeHidden()
  await expect(page.locator('#progress')).toHaveText('0 / 54')
  // Restart with a fixed seed so piece positions are the same every run.
  await page.evaluate(() => (window as any).__jigsaw.start(50, 1, 'scatter'))

  const h = hook(page)
  // Drag piece 0 (top-left corner) onto its place, a little off: it should snap in.
  const home = await h.home(0)
  await dragPiece(page, await h.centre(0), { x: home.x + 4, y: home.y - 3 })
  expect((await h.piece(0)).placed).toBe(true)
  await expect(page.locator('#progress')).toHaveText('1 / 54')

  // Drag piece 10 (col 1, row 1) next to piece 11 on the table: they join.
  const c11 = await h.centre(11)
  const c10 = await h.centre(10)
  const cell = (await h.home(1)).x - home.x
  await dragPiece(page, c10, { x: c11.x - cell + 3, y: c11.y + 2 })
  const [p10, p11] = [await h.piece(10), await h.piece(11)]
  expect(p10.group).toBe(p11.group)

  // Dragging one of them now moves both.
  const before11 = await h.centre(11)
  const from = await h.centre(10)
  await dragPiece(page, from, { x: from.x + 30, y: from.y + 20 })
  const after11 = await h.centre(11)
  expect(after11.x - before11.x).toBeCloseTo(30, 0)
  expect(after11.y - before11.y).toBeCloseTo(20, 0)

  await page.evaluate(() => (window as any).__jigsaw.solveAll())
  await expect(page.locator('#done')).toBeVisible()
  await expect(page.locator('#progress')).toHaveText('54 / 54')
  await page.locator('#done-admire').click()
  await expect(page.locator('#done')).toBeHidden()
})

test('a drag on empty table moves no pieces', async ({ page }) => {
  await page.goto('/')
  await page.locator('#start-go').click()
  await page.evaluate(() => (window as any).__jigsaw.start(50, 1, 'scatter'))
  const positions = () => page.evaluate(() =>
    (window as any).__jigsaw.state.pieces.map((p: any) => [p.x, p.y]) as number[][])
  const before = await positions()
  const frameCentre = await hook(page).home(4 + 3 * 9) // inside the empty frame
  await dragPiece(page, frameCentre, { x: frameCentre.x + 100, y: frameCentre.y })
  expect(await positions()).toEqual(before)
})
