import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'

test('owner manages promotions and sees customer activity',async({page,request})=>{
  const room=randomUUID()
  const headers={'x-demo-room':room,'x-demo-role':'merchant'}
  const signup=await request.post('/api/demo/merchant/signup',{headers,data:{
    name:'Campaign Café',area:'Indiranagar',address:'11 Test Road',hours:'24h',
    lat:12.9717,lon:77.6412,stepFree:true,menuItems:[{name:'Toast',price:75,diet:[]}]
  }})
  expect(signup.ok()).toBeTruthy()
  await page.goto('/merchant/campaigns#room='+room)
  await page.getByLabel('Offer title').fill('Lunch special')
  await page.getByLabel('Discount').fill('18% off')
  await page.getByLabel('Offer terms').fill('Lunch only')
  const distance=page.getByLabel('Walking distance target')
  await distance.fill('3')
  const save=async()=>{
    await page.getByText('Preview campaign').click()
    await page.getByText('Save campaign').click()
  }
  await save()
  const row=page.locator('.row').filter({hasText:'Lunch special'})
  await expect(row).toContainText('3 km')
  await row.getByText('Edit campaign').click()
  await distance.fill('2')
  await save()
  await expect(row).toContainText('2 km')
  const visibleOffer=async()=>{
    const response=await request.get('/api/demo/offers',{headers})
    return (await response.json()).find((o:{title:string,venue:string})=>o.title==='Lunch special'&&o.venue===venue)
  }
  const venue=(await signup.json()).id
  await row.getByText('Pause').click()
  await expect(row.getByText('Resume')).toBeVisible()
  expect(await visibleOffer()).toBeUndefined()
  await row.getByText('Resume').click()
  await expect(row.getByText('Pause')).toBeVisible()
  const offer=await visibleOffer()
  const reservation=await request.post('/api/demo/journeys',{headers:{...headers,'x-demo-role':'customer','idempotency-key':randomUUID()},data:{offer:offer.id,mode:'walk'}})
  expect(reservation.ok()).toBeTruthy()
  await page.getByText('Overview',{exact:true}).click()
  const results=page.locator('.couponResults article').filter({hasText:'Lunch special'})
  await expect(results).toContainText('0 redeemed / 1 reserved')
  await expect(results).toContainText('19 of 20 left today')
  const {id}=await reservation.json()
  const journey=async(action:string,data:object={})=>{
    const response=await request.post('/api/demo/journeys/'+id+'/'+action,{headers:{...headers,'x-demo-role':'customer'},data})
    expect(response.ok()).toBeTruthy()
    return response.json()
  }
  await journey('start')
  await journey('sharing',{share:true})
  await page.reload()
  await expect(page.getByText(/Waiting for a precise GPS/)).toBeVisible()
  await page.getByRole('link',{name:'Preorders'}).click()
  await expect(page.getByText('Preorders and incoming walkers')).toBeVisible()
  await expect(page.locator('.atlas')).toBeVisible()
  await journey('samples',{samples:[{lat:12.968,lon:77.637,time:Date.now(),accuracy:8}]})
  await expect(page.locator('.atlas canvas')).toBeVisible({timeout:18000})
  await journey('sharing',{share:false})
  await page.getByRole('link',{name:'Overview'}).click()
  await expect(page.getByText('No active walkers sharing location.')).toBeVisible({timeout:15000})
  await expect(page.locator('.atlas')).toHaveCount(0)
  await journey('simulate')
  await journey('complete')
  const {token}=await journey('token')
  const redemption=await request.post('/api/demo/merchant/redeem/confirm',{headers,data:{venue,token}})
  expect(redemption.ok()).toBeTruthy()
  await page.getByText('Refresh analytics').click()
  await expect(results).toContainText('1 redeemed / 1 reserved · 100% conversion')
  await page.getByText('Manage promotional coupons').click()
  await row.getByText('Edit campaign').click()
  page.once('dialog',dialog=>dialog.accept())
  await page.getByText('End campaign',{exact:true}).click()
  await expect(row).toContainText('Ended')
  expect(await visibleOffer()).toBeUndefined()
})
