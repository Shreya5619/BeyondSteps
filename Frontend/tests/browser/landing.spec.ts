import {test, expect} from '@playwright/test'

for (const width of [320, 390, 768, 820, 1024, 1440, 1920]) {
  test(`landing content fits at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 900})
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.getByRole('heading', {level: 1})).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    const overflow = await page.locator('.landingPage :is(h1,h2,h3,p,button,article,.heroCopy,.heroDevice,.calculatorResult,.awsBox)').evaluateAll(elements =>
      elements.filter(el => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1)
      }).map(el => `${el.tagName}.${el.className}: ${el.textContent?.slice(0, 60)}`)
    )
    expect(overflow).toEqual([])
    const copy = await page.locator('.heroCopy').boundingBox()
    const device = await page.locator('.heroDevice').boundingBox()
    expect(copy && device && (copy.x >= device.x + device.width - 1 || copy.y + copy.height <= device.y + 1)).toBeTruthy()
    await page.getByRole('link', {name: 'For restaurants'}).click()
    await expect(page.locator('#partners')).toBeInViewport()
  })
}

test('landing calculator and workflows remain usable on mobile', async ({page}) => {
  await page.setViewportSize({width: 360, height: 800})
  await page.goto('/')
  await page.getByRole('slider').fill('45')
  await expect(page.locator('.calculatorResult > strong')).toHaveText('26.3 km')
  const tabs = page.getByRole('tab')
  await tabs.last().click()
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.awsWorkflowNote b')).toHaveText(await tabs.last().innerText())
  await page.screenshot({path: 'test-results/landing-mobile.png', fullPage: true})
})
