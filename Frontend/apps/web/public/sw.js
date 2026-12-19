self.addEventListener('install',event=>{event.waitUntil(caches.open('frost-offline-1').then(c=>c.add('/offline.html')));self.skipWaiting()})
self.addEventListener('fetch',event=>{if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')))})
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let message
  try{message=event.data?.json()}catch{}
  message=message&&typeof message==='object'?message:{}
  const tag=typeof message.tag==='string'?message.tag:'beyondsteps'
  const timestamp=Number.isFinite(message.timestamp)?message.timestamp:Date.now()
  const existing=await self.registration.getNotifications({tag})
  if(existing.some(n=>n.data?.timestamp>timestamp))return
  let url='/wallet'
  try{const target=new URL(message.url,self.location.origin);if(target.origin===self.location.origin&&/^\/(journey\/|reward\/|wallet$|explore$)/.test(target.pathname))url=target.pathname}catch{}
  await self.registration.showNotification(message.title||'BeyondSteps',{
   body:message.body||'You have a new walking update.',icon:'/icon.svg',
   tag,renotify:false,silent:!!message.silent,timestamp,
   data:{url,timestamp},requireInteraction:tag.startsWith('journey-')
  })
 })())
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const target=new URL(event.notification.data?.url||'/wallet',self.location.origin)
  if(target.origin!==self.location.origin)return
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const existing=windows.find(client=>client.url===target.href)
  if(existing)return existing.focus()
  // Preserve any active journey page and its GPS watcher.
  return self.clients.openWindow(target.href)
 })())
})

