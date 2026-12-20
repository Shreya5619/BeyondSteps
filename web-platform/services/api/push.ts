import * as webpush from 'web-push'
import {z} from 'zod'
import {Engine,fail,hash,write,type Journey} from './engine'
import type {Store} from './store'

export type PushMessage={title:string;body:string;tag:string;url:string;timestamp:number;silent?:boolean}
export function pushConfig(){
 const publicKey=process.env.VAPID_PUBLIC_KEY??''
 return {enabled:!!(publicKey&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT),publicKey}
}
// Only browser push services may be contacted; never fetch an arbitrary supplied URL.
export function validEndpoint(value:string){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(
  u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||
  u.hostname.endsWith('.notify.windows.com')||u.hostname==='web.push.apple.com'||u.hostname.endsWith('.push.apple.com'))}catch{return false}
}
const endpoint=z.string().max(2048).url().refine(validEndpoint,'Unsupported browser push service.')
const subscriptionSchema=z.object({endpoint,keys:z.object({p256dh:z.string().regex(/^[A-Za-z0-9_-]{87}=?$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}={0,2}$/)})})
export async function managePush(e:Engine,action:string,input:any){
 if(e.space!=='live')fail(400,'LIVE_ONLY','Sign in to enable browser notifications.')
 if(action==='subscribe'){
  if(!pushConfig().enabled)fail(503,'PUSH_UNAVAILABLE','Browser notifications are not configured yet.')
  const subscription=subscriptionSchema.parse(input),id=hash(subscription.endpoint),pk='push#subscriptions'
  return e.atomic(async()=>{
   const current=await e.db.get(pk,id)
   const changes=[write(pk,id,current,{user:e.user,subscription,updatedAt:e.now()})]
   if(current&&current.data.user!==e.user){const old=await e.db.get('push#user#'+current.data.user,id);if(old)changes.push(write(old.pk,id,old))}
   const own=await e.db.get('push#user#'+e.user,id)
   changes.push(write('push#user#'+e.user,id,own,{endpoint:subscription.endpoint}))
   return [{ok:true},changes]
  })
 }
 const id=hash(endpoint.parse(input.endpoint))
 if(action==='status'){const row=await e.db.get('push#subscriptions',id);return {subscribed:row?.data.user===e.user}}
 if(action==='unsubscribe')return e.atomic(async()=>{
  const row=await e.db.get('push#subscriptions',id),own=await e.db.get('push#user#'+e.user,id)
  return [{ok:true},[...(row?.data.user===e.user?[write(row.pk,id,row)]:[]),...(own?[write(own.pk,id,own)]:[])]]
 })
 fail(404,'NOT_FOUND','Unknown notification action.')
}
export type PushSender=(subscription:webpush.PushSubscription,message:PushMessage)=>Promise<unknown>
const send:PushSender=(subscription,message)=>webpush.sendNotification(subscription,JSON.stringify(message),{
 vapidDetails:{subject:process.env.VAPID_SUBJECT!,publicKey:process.env.VAPID_PUBLIC_KEY!,privateKey:process.env.VAPID_PRIVATE_KEY!},
 TTL:message.tag.startsWith('journey-')?120:3600,timeout:4000,
 topic:hash(message.tag).slice(0,32),urgency:'normal'
})
// A short lease prevents concurrent sends. Mark success only after the push service accepts it.
// A crash after delivery can still repeat a message; a stable notification tag replaces it.
export async function deliverPush(db:Store,user:string,message:PushMessage,key:string,now=Date.now(),sender:PushSender=send){
 if(sender===send&&!pushConfig().enabled)return 0
 const refs=await db.list('push#user#'+user)
 let delivered=0,failed=false
 for(const ref of refs){
  const row=await db.get('push#subscriptions',ref.sk)
  if(!row||row.data.user!==user)continue
  const pk='push#delivery',sk=hash(user+'|'+ref.sk+'|'+key),prior=await db.get(pk,sk)
  if(prior?.data.sent||prior?.data.leaseUntil>now)continue
  const state={leaseUntil:now+60000,ttl:Math.ceil((now+35*86400000)/1000)}
  if(!await db.commit([write(pk,sk,prior,state)]))continue
  const claim={pk,sk,version:(prior?.version??0)+1,data:state}
  try{
   await sender(row.data.subscription,message)
   await db.commit([write(pk,sk,claim,{...state,sent:true,leaseUntil:0})]);delivered++
  }catch(error){
   const status=(error as {statusCode?:number}).statusCode
   if(status===404||status===410)await db.commit([write(row.pk,row.sk,row),write(ref.pk,ref.sk,ref)])
   await db.commit([write(pk,sk,claim)])
   if(status!==404&&status!==410)failed=true
  }
 }
 if(failed)throw Error('Browser push delivery failed; retry pending.')
 return delivered
}
export function journeyMessage(j:Pick<Journey,'id'|'state'|'distance'|'targetKm'|'title'|'purchaseExpiresAt'>,now=Date.now()):PushMessage{
 const percent=Math.min(100,Math.max(0,Math.floor(j.distance/(j.targetKm*1000||1)*100)))
 const blocks=Math.floor(percent/10),bar='■'.repeat(blocks)+'□'.repeat(10-blocks)
 const active=j.state==='active'
 const title=active?`Walking · ${percent}%`:j.state==='available'?'Coupon unlocked!':`Journey ${j.state}`
 return {title,body:active?`${bar} ${percent}%\n${(j.distance/1000).toFixed(2)} / ${j.targetKm} km · ${j.title}\nLast GPS sync; tracking may pause when the app is closed.`:j.state==='available'?`Your ${j.title} coupon is in Coupons. Keep going to the restaurant or take another way there by ${new Date(j.purchaseExpiresAt??now).toLocaleString()}. Tap Reached when you arrive.`:j.title,
  tag:'journey-'+j.id,url:(j.state==='available'?'/reward/':'/journey/')+j.id,timestamp:now,silent:active&&j.distance>0}
}
export function orderStatusMessage(j:Pick<Journey,'id'|'title'|'venue'>,status:'Preparing'|'Ready'|'Collected',now=Date.now()):PushMessage{
 const details={Preparing:{title:'Your order is being prepared',body:`The restaurant has started preparing your preorder for ${j.title}.`},Ready:{title:'Your preorder is ready',body:`Your order for ${j.title} is ready for pickup.`},Collected:{title:'Order collected',body:`Enjoy your order from ${j.title}.`}}[status]
 return {...details,tag:`order-${j.id}`,url:`/journey/${j.id}`,timestamp:now}
}
export async function notifyJourney(e:Engine,id:string){
 if(e.space!=='live'||!pushConfig().enabled)return
 const j=(await e.owned(id)).data
 if(j.state==='reserved')return
 const percent=Math.min(100,Math.floor(j.distance/(j.targetKm*1000||1)*100))
 await deliverPush(e.db,j.user,journeyMessage(j,e.now()),`journey:${id}:${j.state}:${percent}`,e.now())
}
