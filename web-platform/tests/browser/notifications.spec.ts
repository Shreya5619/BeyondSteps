import {test,expect} from '@playwright/test'

test('live notifications require an explicit opt-in and can be disabled',async({page})=>{
 let subscriptions=0,unsubscriptions=0
 await page.addInitScript(()=>{
  const config={api:'https://api.test',issuer:'https://auth.test',client:'test-client',domain:'https://auth.test'}
  Object.defineProperty(window,'FROST',{value:config,writable:false})
  sessionStorage.setItem('mode','live')
  sessionStorage.setItem('oidc.user:https://auth.test:test-client',JSON.stringify({access_token:'test-token',token_type:'Bearer',expires_at:Math.floor(Date.now()/1000)+3600,profile:{sub:'walker'}}))
  const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}}},unsubscribe:async()=>true}
  let current:any=null
  const registration={pushManager:{getSubscription:async()=>current,subscribe:async()=>{current=subscription;return subscription}},getNotifications:async()=>[]}
  Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>registration,ready:Promise.resolve(registration),getRegistration:async()=>registration}})
  Object.defineProperty(window,'PushManager',{value:function(){}})
  Object.defineProperty(window,'Notification',{value:{permission:'default',requestPermission:async()=>{(window as any).permissionRequests++;return 'granted'}}})
  ;(window as any).permissionRequests=0
 })
 await page.route('https://api.test/**',async route=>{
  const path=new URL(route.request().url()).pathname
  if(path.endsWith('/notifications/subscribe'))subscriptions++
  if(path.endsWith('/notifications/unsubscribe'))unsubscriptions++
  await route.fulfill({json:path.endsWith('/notifications/config')?{enabled:true,publicKey:'B'.repeat(87)}:path.endsWith('/wallet')?[]:{ok:true}})
 })
 await page.goto('/profile')
 const enable=page.getByRole('button',{name:'Enable notifications'})
 await expect(enable).toBeEnabled()
 expect(await page.evaluate(()=>(window as any).permissionRequests)).toBe(0)
 await enable.click()
 await expect(page.getByRole('button',{name:'Disable notifications'})).toBeVisible()
 expect(subscriptions).toBe(1)
 expect(await page.evaluate(()=>(window as any).permissionRequests)).toBe(1)
 await page.getByRole('button',{name:'Disable notifications'}).click()
 await expect(enable).toBeVisible()
 expect(unsubscriptions).toBe(1)
})

test('demo explains notification availability without requesting permission',async({page})=>{
 await page.goto('/profile')
 await expect(page.getByText('Sign in to enable notifications. Demo journeys do not send push messages.')).toBeVisible()
 await expect(page.getByRole('button',{name:'Enable notifications'})).toHaveCount(0)
})
