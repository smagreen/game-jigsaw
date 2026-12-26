import { expect, test } from '@playwright/test'
import { choose, pickPicture } from './helpers'

test('the picker shows six categories of pictures and remembers the one you were in', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#picker')).toBeVisible()
  await expect(page.locator('#cats button')).toHaveText(['Landscapes', 'Nature', 'Animals', 'Cityscapes', 'Art', 'Space'])
  await expect(page.locator('#grid button')).toHaveCount(10)
  await page.locator('#cats button', { hasText: 'Space' }).click()
  await expect(page.locator('#cats button', { hasText: 'Space' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('#grid button').first()).toContainText('Crab Nebula')
  // Every thumbnail in view loads.
  const broken = await page.locator('#grid img').evaluateAll(async (imgs) => {
    await Promise.all((imgs as HTMLImageElement[]).map((i) => (i.loading = 'eager', i.decode().catch(() => {}))))
    return (imgs as HTMLImageElement[]).filter((i) => !i.naturalWidth).length
  })
  expect(broken).toBe(0)
  await page.reload()
  await expect(page.locator('#cats button', { hasText: 'Space' })).toHaveAttribute('aria-selected', 'true')
})

test('a real picture is cut into pieces, and comes back after a reload', async ({ page }) => {
  await page.goto('/')
  await page.locator('#cats button', { hasText: 'Animals' }).click()
  await pickPicture(page, 4)
  await expect(page.locator('#start-image')).toHaveText('Lynx')
  await expect(page.locator('#start-credit')).toContainText('David Castor')
  await page.locator('#counts button', { hasText: '54 pieces' }).click()
  await page.locator('#start-go').click()
  await expect(page.locator('#title')).toHaveText('Lynx')
  await expect(page.locator('#progress')).toHaveText('0 / 54')
  expect(await page.evaluate(() => (window as any).__jigsaw.picture)).toBe('lynx')

  await page.evaluate(() => (window as any).__jigsaw.saveNow())
  await page.reload()
  await expect(page.locator('#title')).toHaveText('Lynx')
  await expect(page.locator('#picker')).toBeHidden()

  // New puzzle offers to carry on with this one.
  await page.locator('#new-btn').click()
  await expect(page.locator('#continue')).toBeVisible()
  await expect(page.locator('#continue-title')).toHaveText('Lynx')
  await page.locator('#continue-btn').click()
  await expect(page.locator('#picker')).toBeHidden()
})

test('Back on the start card returns to the picker', async ({ page }) => {
  await page.goto('/')
  await pickPicture(page)
  await page.locator('#start-cancel').click()
  await expect(page.locator('#picker')).toBeVisible()
  await expect(page.locator('#start')).toBeHidden()
})

test('the credits list every picture with its creator, licence and source', async ({ page }) => {
  await page.goto('/')
  await page.locator('#picker-credits').click()
  await expect(page.locator('#credits')).toBeVisible()
  await expect(page.locator('#credits-list li')).toHaveCount(60)
  await expect(page.locator('#credits-list li', { hasText: 'View of Delft' })).toContainText('Johannes Vermeer')
  const sources = await page.locator('#credits-list a', { hasText: 'source' }).evaluateAll((as) =>
    (as as HTMLAnchorElement[]).every((a) => a.href.startsWith('https://')))
  expect(sources).toBe(true)
  await page.locator('#credits-close').click()
  await expect(page.locator('#credits')).toBeHidden()
  // Also reachable from Settings.
  await choose(page)
  await page.locator('#settings-btn').click()
  await page.locator('#settings-credits').click()
  await expect(page.locator('#credits')).toBeVisible()
})

// Safari's tab and address bars take ~100-150 px of an iPad's height in landscape.
for (const size of [{ width: 1180, height: 680 }, { width: 1024, height: 620 }, { width: 1366, height: 860 }, { width: 820, height: 1050 }]) {
  test(`the start card's buttons are on screen at ${size.width} x ${size.height}`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/')
    await pickPicture(page)
    for (const id of ['#start-go', '#start-cancel']) {
      const box = (await page.locator(id).boundingBox())!
      expect(box.y + box.height, id).toBeLessThanOrEqual(size.height)
      expect(box.y, id).toBeGreaterThanOrEqual(0)
    }
  })
}
