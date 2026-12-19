import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {Engine,hash} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
import {dispatch} from '../services/api/http'
import {deliverPush,journeyMessage,managePush,validEndpoint,type PushMessage} from '../services/api/push'

const subscription=(id='one')=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+id,keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}})
const message:PushMessage={title:'Test',body:'Walking',tag:'journey-one',url:'/journey/one',timestamp:1000}
async function seed(db:LocalStore,user:string,id:string){const sub=subscription(id),sk=hash(sub.endpoint);await db.commit([
 {pk:'push#subscriptions',sk,before:0,data:{user,subscription:sub}},
 {pk:'push#user#'+user,sk,before:0,data:{endpoint:sub.endpoint}}
]);return sk}
test('push endpoints reject arbitrary servers and misleading push hostnames',()=>{
 for(const url of ['http://fcm.googleapis.com/x','https://localhost/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.test/x','https://user@fcm.googleapis.com/x','https://fcm.googleapis.com:8080/x'])assert.equal(validEndpoint(url),false,url)
 for(const url of ['https://fcm.googleapis.com/x','https://updates.push.services.mozilla.com/wpush/v2/x','https://web.push.apple.com/x'])assert.equal(validEndpoint(url),true,url)
})
test('subscriptions require authentication; demo config is disabled',async()=>{
 const db=new LocalStore()
 assert.equal((await dispatch(db,{path:'/live/notifications/subscribe',method:'POST',headers:{},body:JSON.stringify(subscription())})).statusCode,401)
 await assert.rejects(managePush(new Engine(db,'demo:test','guest'),'subscribe',subscription()),/Sign in/)
})
test('subscribing binds a browser to the current account and removes its previous owner',async t=>{
 const original={VAPID_PUBLIC_KEY:process.env.VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY:process.env.VAPID_PRIVATE_KEY,VAPID_SUBJECT:process.env.VAPID_SUBJECT}
 t.after(()=>{for(const [key,value] of Object.entries(original)){if(value===undefined)delete process.env[key];else process.env[key]=value}})
 Object.assign(process.env,{VAPID_PUBLIC_KEY:'configured',VAPID_PRIVATE_KEY:'configured',VAPID_SUBJECT:'mailto:test@example.com'})
 const db=new LocalStore(),alice=new Engine(db,'live','alice'),bob=new Engine(db,'live','bob')
 await managePush(alice,'subscribe',subscription())
 assert.deepEqual(await managePush(alice,'status',subscription()),{subscribed:true})
 await managePush(bob,'subscribe',subscription())
 assert.deepEqual(await managePush(alice,'status',subscription()),{subscribed:false})
 assert.equal((await db.list('push#user#alice')).length,0)
 assert.deepEqual(await managePush(bob,'status',subscription()),{subscribed:true})
 await assert.rejects(managePush(bob,'subscribe',{...subscription(),endpoint:'https://localhost/push'}))
})
test('unsubscribe cannot remove another account; delivery targets only the owner',async()=>{
 const db=new LocalStore(),id=await seed(db,'alice','a');await seed(db,'bob','b')
 await managePush(new Engine(db,'live','bob'),'unsubscribe',{endpoint:subscription('a').endpoint})
 assert.ok(await db.get('push#subscriptions',id))
 const received:string[]=[]
 assert.equal(await deliverPush(db,'alice',message,'one',1000,async s=>{received.push(s.endpoint)}),1)
 assert.deepEqual(received,[subscription('a').endpoint])
 assert.equal(await deliverPush(db,'alice',message,'one',1100,async()=>{throw Error('Duplicate')}),0)
 await managePush(new Engine(db,'live','alice'),'unsubscribe',{endpoint:subscription('a').endpoint})
 assert.equal(await deliverPush(db,'alice',message,'two',1200,async()=>{throw Error('Unsubscribed')}),0)
})
test('transient failures retry; dead browser subscriptions are removed',async()=>{
 const db=new LocalStore(),id=await seed(db,'alice','a')
 await assert.rejects(deliverPush(db,'alice',message,'one',1000,async()=>{throw {statusCode:503}}),/retry/)
 assert.equal(await deliverPush(db,'alice',message,'one',1001,async()=>{}),1)
 await deliverPush(db,'alice',message,'two',1100,async()=>{throw {statusCode:410}})
 assert.equal(await db.get('push#subscriptions',id),undefined)
 assert.equal((await db.list('push#user#alice')).length,0)
})
test('concurrent workers claim a single delivery',async()=>{
 const db=new LocalStore();await seed(db,'alice','a');let sent=0
 await Promise.all([1,2,3].map(()=>deliverPush(db,'alice',message,'same',1000,async()=>{sent++})))
 assert.equal(sent,1)
})
test('one failed browser does not prevent delivery to another browser',async()=>{
 const db=new LocalStore();await seed(db,'alice','a');await seed(db,'alice','b');let successes=0
 await assert.rejects(deliverPush(db,'alice',message,'one',1000,async s=>{if(s.endpoint.endsWith('/a'))throw {statusCode:503};successes++}))
 assert.equal(successes,1)
 assert.equal(await deliverPush(db,'alice',message,'one',1100,async()=>{}),1)
})
test('journey progress is clamped and completion keeps the replacement tag',()=>{
 const j={id:'walk',state:'active' as const,distance:530,targetKm:1,title:'Lunch reward'}
 const progress=journeyMessage(j,1000)
 assert.equal(progress.title,'Walking · 53%');assert.match(progress.body,/■■■■■□□□□□ 53%/)
 assert.match(progress.body,/0.53 \/ 1 km/)
 assert.equal(journeyMessage({...j,distance:1200}).title,'Walking · 100%')
 const complete=journeyMessage({...j,state:'available'})
 assert.equal(complete.tag,progress.tag);assert.equal(complete.url,'/reward/walk')
})
test('notification worker handles push, replacement, safe links and click navigation',async()=>{
 const listeners:Record<string,Function>={},shown:any[]=[],opened:string[]=[];let wait=Promise.resolve()
 runInNewContext(readFileSync(new URL('../apps/web/public/sw.js',import.meta.url),'utf8'),{
  URL,self:{location:{origin:'https://beyondsteps.test'},addEventListener:(name:string,fn:Function)=>{listeners[name]=fn},
   registration:{getNotifications:async()=>[],showNotification:async(title:string,options:any)=>{shown.push({title,...options})}},
   clients:{matchAll:async()=>[],openWindow:async(url:string)=>{opened.push(url)}}}
 })
 listeners.push({data:{json:()=>message},waitUntil:(p:Promise<void>)=>{wait=p}});await wait
 assert.equal(shown[0].tag,'journey-one');assert.equal(shown[0].renotify,false)
 listeners.push({data:{json:()=>({...message,url:'https://evil.test'})},waitUntil:(p:Promise<void>)=>{wait=p}});await wait
 assert.equal(shown[1].data.url,'/wallet')
 listeners.notificationclick({notification:{data:shown[0].data,close(){}},waitUntil:(p:Promise<void>)=>{wait=p}});await wait
 assert.deepEqual(opened,['https://beyondsteps.test/journey/one'])
})
test('scheduled notification inputs enter the EventBridge handler branch',()=>{
 const template=JSON.parse(readFileSync(new URL('../infra/template.yaml',import.meta.url),'utf8'))
 for(const name of ['CouponNotifications','EngagementNotifications','CampaignNotifications']){
  const input=JSON.parse(template.Resources.Service.Properties.Events[name].Properties.Input)
  assert.equal(input.source,'aws.events');assert.ok(['coupon-check','engagement','campaign'].includes(input['detail-type']))
 }
})
