import {test,expect} from '@playwright/test'

test('active walk resumes GPS and routing after reload',async({page,context})=>{
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({latitude:12.9674,longitude:77.6372,accuracy:5})
  let starts=0
  await page.route('**/journeys/test*',async route=>{
    await route.fulfill({json:{id:'test',venue:'ember',mode:'walk',state:starts?'active':'reserved',
      targetKm:1,distance:0,created:Date.now(),expires:Date.now()+7200000}})
  })
  await page.route('**/journeys/test/*',async route=>{
    if(route.request().url().endsWith('/start'))starts++
    await route.fulfill({json:{id:'test',venue:'ember',mode:'walk',state:'active',
      targetKm:1,distance:0,created:Date.now(),expires:Date.now()+7200000}})
  })
  await page.goto('/journey/test')
  const start=page.getByRole('button',{name:'Start journey'})
  await expect(page.getByText('Walking route preview')).toBeVisible()
  await expect(page.getByText(/Planned walk/)).toBeVisible()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  expect(starts).toBe(0)
  for(const resume of [false,true]){
    const gps=page.waitForResponse('**/journeys/test/samples')
    if(resume)await page.reload()
    else await start.click()
    await gps
    await expect(page.locator('.navigation-banner')).toBeVisible()
    await expect(page.locator('.maplibregl-canvas')).toBeVisible()
    await expect(start).toHaveCount(0)
    await expect(page.getByText('GPS tracking active')).toHaveCount(0)
    expect(starts).toBe(1)
  }
})
