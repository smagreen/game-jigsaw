import { expect, test, type Page } from '@playwright/test'
import { choose } from './helpers'

const j = (page: Page) => ({
  start: () => page.evaluate(() => (window as any).__jigsaw.start(50, 1, 'scatter')),
  solve: () => page.evaluate(() => (window as any).__jigsaw.solveAll()),
  sounds: () => page.evaluate(() => (window as any).__jigsaw.sounds as string[]),
  played: () => page.evaluate(() => (window as any).__jigsaw.playedMs as number),
})

async function openSettings(page: Page) {
  await page.locator('#settings-btn').click()
  await expect(page.locator('#settings')).toBeVisible()
}

test('sounds are on by default, play on place and finish, and can be turned off', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  await j(page).start()
  await j(page).solve()
  const heard = await j(page).sounds()
  expect(heard).toContain('place')
  expect(heard.at(-1)).toBe('chime')

  await page.locator('#done-admire').click()
  await openSettings(page)
  await expect(page.locator('#sound-box')).toBeChecked()
  await page.locator('#sound-box').uncheck()
  await page.locator('#settings-done').click()
  const n = (await j(page).sounds()).length
  await j(page).start()
  await j(page).solve()
  expect((await j(page).sounds()).length).toBe(n)
  await page.reload()
  await expect(page.locator('#sound-box')).not.toBeChecked()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('jigsaw.settings')!).sound)).toBe(false)
})

test('the timer is off by default; when on it counts, pauses, and shows on the finish card', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  await j(page).start()
  await expect(page.locator('#timer')).toBeHidden()
  await openSettings(page)
  await expect(page.locator('#timer-box')).not.toBeChecked()
  await page.locator('#timer-box').check()
  await page.locator('#settings-done').click()
  await expect(page.locator('#timer')).toBeVisible()
  await expect(page.locator('#timer-text')).toHaveText(/^\d+:\d\d$/)

  await page.locator('#pause-btn').click()
  await expect(page.locator('#paused')).toBeVisible()
  const t0 = await j(page).played()
  await page.waitForTimeout(1200)
  expect(await j(page).played()).toBeCloseTo(t0, -1) // stopped while paused
  await page.locator('#resume-btn').click()
  await expect(page.locator('#paused')).toBeHidden()
  await page.waitForTimeout(600)
  expect(await j(page).played()).toBeGreaterThan(t0 + 400)

  await j(page).solve()
  await expect(page.locator('#done-text')).toHaveText(/pieces · \d+:\d\d$/)
})

test('with the timer off the finish card shows no time', async ({ page }) => {
  await page.goto('/')
  await choose(page)
  await j(page).start()
  await j(page).solve()
  await expect(page.locator('#done-text')).toHaveText(/pieces$/)
  await expect(page.locator('#done-credit')).not.toBeEmpty()
})
