import {test,expect} from '@playwright/test'

for(const width of [360,1280]){
  test('shared theme and page width at '+width, async({page})=>{
    await page.setViewportSize({width,height:850})
    for(const path of ['/explore','/leaderboard','/venue/ember','/wallet','/profile','/merchant/dashboard','/merchant/signup','/merchant/redeem','/merchant/campaigns','/merchant/orders','/merchant/settings']){
      await page.goto(path)
      if(path==='/leaderboard'){
        await expect(page.locator('.standings li')).toHaveCount(10)
        await expect(page.locator('.weekly article')).toHaveCount(3)
      }
      await expect(page.locator('h1').first()).toBeVisible()
      await page.evaluate(()=>document.fonts.ready)
      await expect(page.locator('body')).toHaveCSS('background-color','rgb(255, 249, 236)')
      expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth),path).toBeLessThanOrEqual(width)
    }
    await page.getByLabel('Use dark theme').click()
    await page.goto('/wallet')
    await expect(page.locator('body')).toHaveCSS('background-color','rgb(11, 36, 30)')
  })
}
