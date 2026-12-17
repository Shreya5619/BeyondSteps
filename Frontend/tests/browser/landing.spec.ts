import {test,expect} from '@playwright/test'
test('mobile welcome and restaurant sign-in',async({page})=>{
  await page.setViewportSize({width:360,height:800})
  await page.goto('/')
  await expect(page.locator('.welcome>img')).toHaveJSProperty('complete',true)
  expect(await page.locator('.welcome>img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.getByText('For restaurants').click()
  await expect(page.locator('#partners')).toBeInViewport()
  await page.locator('#partners').getByText('Sign in').click()
  await expect(page).toHaveURL(/merchant\/dashboard$/)
})
