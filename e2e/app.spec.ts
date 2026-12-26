import { expect, test } from '@playwright/test'
import { choose, pickPicture } from './helpers'

test('the page links a valid web-app manifest whose icons all load', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const res = await request.get(href!)
  expect(res.ok()).toBe(true)
  const m = await res.json()
  expect(m).toMatchObject({ name: 'Jigsaw', display: 'standalone', start_url: '/' })
  for (const icon of m.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true)
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  expect((await request.get(touch!)).ok()).toBe(true)
})

test('the full-screen button enters and leaves full screen', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'headless full screen is only dependable in Chromium')
  await page.goto('/')
  await choose(page)
  const btn = page.locator('#fs-btn')
  await expect(btn).toBeVisible()
  await btn.click()
  await expect(btn).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('body')).toHaveClass(/fullscreen/)
  await btn.click()
  await expect(btn).toHaveAttribute('aria-pressed', 'false')
})
