import { expect, type Page } from '@playwright/test'

/** In the picker, choose a picture (the first in the open category by default). */
export async function pickPicture(page: Page, n = 0) {
  await expect(page.locator('#picker')).toBeVisible()
  await page.locator('#grid button').nth(n).click()
  await expect(page.locator('#start')).toBeVisible()
}

/** From the picker: choose the first picture and start it, with the card's settings. */
export async function choose(page: Page) {
  await pickPicture(page)
  await page.locator('#start-go').click()
  await expect(page.locator('#start')).toBeHidden()
  await expect(page.locator('#progress')).not.toBeEmpty()
}
