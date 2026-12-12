// What each documentation page shows: one flow per page, each screenshot named after its use.

const main = (page) => page.locator('main')
/** A page of the rail, by its name. */
async function go(page, name) {
  await page.locator('nav').getByRole('button', { name, exact: true }).click()
  // Away from the rail, so that its label does not stay on the screenshot.
  await page.mouse.move(700, 12)
}
/** Address of the pretend 3DS (ftpd), already typed in. */
const STORAGE = { 'gen3-to-bw.3ds-address': '192.168.1.12:5000' }

export default {
  async docs({ newPage, shot }) {
    const page = await newPage(STORAGE)
    await go(page, 'Documentation')
    await main(page).getByRole('button', { name: 'Gen 3 → Black/White', exact: true }).click()
    await shot(page, 'docs', 800)
    await main(page).getByRole('searchbox').fill('national dex')
    await shot(page, 'docs-search', 500)
    await page.close()
  },

  async home({ newPage, shot }) {
    // The app's default window size: the three cards fit whole, buttons included.
    const page = await newPage(STORAGE, { width: 1440, height: 900 })
    await shot(page, 'home')
    await page.locator('nav button').nth(3).hover()
    await shot(page, 'rail', 300)
    await page.close()
  },

  async gen3({ newPage, shot, pick }) {
    const page = await newPage(STORAGE)
    await main(page).locator('button').nth(0).click()
    await shot(page, 'gen3-saves-empty')
    pick(['Emerald.sav', 'FireRed.sav'])
    await main(page).getByRole('button', { name: 'Pick saves' }).click()
    await page.waitForTimeout(1500)
    pick('Black.sav')
    await main(page).getByRole('button', { name: 'Pick the save' }).click()
    await shot(page, 'gen3-saves-ready', 1500)
    await main(page).getByRole('button', { name: 'See the Pokémon' }).click()
    await shot(page, 'gen3-pokemon', 2500)
    const grid = main(page).locator('.grid-cols-6 div[role=button]')
    await grid.nth(0).click()
    await shot(page, 'gen3-pokemon-detail', 1200)
    await grid.nth(8).click()
    await shot(page, 'gen3-pokemon-fixable', 1200)
    await main(page)
      .getByRole('button', { name: /^Fix 1 Pokémon/ })
      .click()
    await shot(page, 'gen3-fix', 800)
    await page.getByRole('button', { name: 'Fix the 1 Pokémon' }).click()
    await page.waitForTimeout(2500)
    await grid.nth(8).click()
    await shot(page, 'gen3-pokemon-fixed', 1200)
    await main(page).getByRole('button', { name: 'Black/White preview' }).click()
    await shot(page, 'gen3-bw', 2500)
    await main(page).getByRole('button', { name: 'Transfer', exact: true }).click()
    await shot(page, 'gen3-transfer', 3000)
    await main(page).getByRole('button', { name: 'Write the Black/White save…' }).click()
    await shot(page, 'gen3-confirm', 1000)
    await page.getByRole('button', { name: /^Write \d+ Pokémon/ }).click()
    await page.waitForTimeout(1200)
    await shot(page, 'gen3-arrived', 6000)
    await page.locator('button').last().click()
    await shot(page, 'gen3-done', 1500)
    await go(page, 'Report')
    await shot(page, 'report', 1200)
    await page.close()
  },

  async console({ newPage, shot }) {
    const page = await newPage(STORAGE)
    await go(page, 'Gen 3 → Black/White')
    await main(page).getByRole('button', { name: 'From the 3DS' }).click()
    await shot(page, 'console-connect', 600)
    await page.getByRole('button', { name: 'Connect' }).click()
    await shot(page, 'console-get', 1000)
    await page.getByRole('button', { name: 'Use this backup' }).last().click()
    await shot(page, 'console-got', 1800)
    await page.close()
  },

  async vc({ newPage, shot, pick }) {
    const page = await newPage(STORAGE)
    await go(page, 'Gen 1/2 → Virtual Console')
    await shot(page, 'vc-empty')
    pick('Crystal.sav')
    await main(page).getByRole('button', { name: 'Pick the save' }).click()
    await shot(page, 'vc-checked', 2500)
    await main(page).getByRole('button', { name: 'Send to the 3DS' }).click()
    await page.getByRole('button', { name: 'Connect' }).click()
    await shot(page, 'vc-send', 1000)
    await page.getByRole('button', { name: 'Send to this game' }).last().click()
    await shot(page, 'vc-sent', 7000)
    await page.close()
  },

  async adv({ newPage, shot, pick }) {
    const page = await newPage(STORAGE)
    await go(page, 'Advanced transfer')
    await shot(page, 'adv-setup')
    pick('Emerald.sav', 'X.sav')
    await main(page).getByRole('button', { name: 'Choose the starting save' }).click()
    await page.waitForTimeout(600)
    await main(page).getByRole('button', { name: 'Choose the arrival save' }).click()
    await shot(page, 'adv-board', 2500)
    // Back to the first step: the cards of the two saves, and their route lit up in the table.
    await page.getByRole('button', { name: /Your saves/ }).click()
    await main(page).getByRole('button', { name: 'Details' }).first().click()
    await shot(page, 'adv-saves', 800)
    await main(page).getByRole('button', { name: 'Hide' }).click()
    await main(page).locator('section:has(table)').evaluate((el) => el.scrollIntoView({ block: 'end' }))
    await shot(page, 'adv-route', 800)
    await main(page).getByRole('button', { name: 'See the Pokémon' }).click()
    await page.waitForTimeout(500)
    const grid = main(page).locator('[data-box-grid] button')
    await grid.nth(1).click()
    await shot(page, 'adv-detail', 1000)
    await grid.nth(8).click()
    await shot(page, 'adv-refused', 1000)
    await page.keyboard.press('Escape')
    await main(page)
      .getByRole('button', { name: /^Write to / })
      .click()
    await page.waitForTimeout(1200)
    await shot(page, 'adv-arrived', 6000)
    await page.locator('button').last().click()
    await shot(page, 'adv-done', 1500)
    await page.close()
  },

  async advGb({ newPage, shot, pick }) {
    const page = await newPage(STORAGE)
    await go(page, 'Advanced transfer')
    pick('Crystal.sav', 'UltraSun.sav')
    await main(page).getByRole('button', { name: 'Choose the starting save' }).click()
    await main(page).getByRole('button', { name: 'Choose the arrival save' }).click()
    await shot(page, 'adv-gb-board', 2500)
    await main(page)
      .getByRole('button', { name: /^Write to / })
      .click()
    await page.waitForTimeout(7500)
    await page.locator('button').last().click()
    await page.waitForTimeout(1500)
    await main(page).getByRole('button', { name: 'Send to the 3DS' }).click()
    await page.getByRole('button', { name: 'Connect' }).click()
    await shot(page, 'adv-gb-send', 1000)
    await page.getByRole('button', { name: 'Send into this game' }).last().click()
    await shot(page, 'adv-gb-sent', 2500)
    await page.close()
  },

  async plugins({ newPage, shot }) {
    const page = await newPage(STORAGE)
    await go(page, 'Plugins')
    await shot(page, 'plugins')
    await go(page, 'Home')
    await go(page, 'Settings')
    await shot(page, 'settings', 800)
    await page.close()
  },
}
