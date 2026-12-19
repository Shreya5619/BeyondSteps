import type {Store} from './store'
import {deliverPush,journeyMessage,pushConfig} from './push'
const DAY=86400000
export async function runNotifications(db:Store,kind:string,now=Date.now()){
 if(!pushConfig().enabled)return {sent:0,skipped:true}
 const journeys=(await db.list('live#journeys')).map(r=>r.data as any)
 const users=new Set(journeys.map(j=>j.user)),date=new Date(now).toISOString().slice(0,10)
 let sent=0,failed=false
 async function queue(user:string,type:string,title:string,body:string,url='/explore'){
  try{sent+=await deliverPush(db,user,{title,body,url,tag:type,timestamp:now},type+':'+date,now)}catch{failed=true}
 }
 if(kind==='coupon-check')for(const j of journeys){
  if(!['reserved','active','available'].includes(j.state)||j.expires<=now)continue
  const left=j.distanceLeft??Math.max(0,j.targetKm*1000-j.distance)
  if(j.state==='active'&&left>0&&left<=j.targetKm*1000*.2)await queue(j.user,'coupon-near:'+j.id,'You are nearly there',`Only ${Math.ceil(left)} m left to unlock ${j.title}.`,'/journey/'+j.id)
  if(j.expires-now<=DAY)await queue(j.user,'coupon-expiring:'+j.id,'Your coupon expires soon',`Your ${j.title} reward expires within 24 hours.`,'/wallet')
 }
 if(kind==='engagement')for(const user of users){
  const latest=Math.max(...journeys.filter(j=>j.user===user).map(j=>j.created??0))
  if(latest&&now-latest>=14*DAY)await queue(user,'inactive','Your next walk is waiting','Discover a new walking challenge and earn a reward.')
 }
 if(kind==='campaign')for(const r of await db.list('live#campaigns'))for(const user of users){
  const c=r.data
  await queue(user,'campaign:'+r.sk,c.title??'New walking challenge',c.message??'A restaurant has a limited-time offer for you.')
 }
 // Retry the latest state without inventing GPS progress.
 if(kind==='expiry')for(const j of journeys.filter(j=>j.state!=='reserved'&&(j.state==='active'||now-(j.completedAt??j.expires)<DAY))){
  const percent=Math.min(100,Math.floor(j.distance/(j.targetKm*1000||1)*100))
  try{sent+=await deliverPush(db,j.user,journeyMessage(j,now),`journey:${j.id}:${j.state}:${percent}`,now)}catch{failed=true}
 }
 if(failed)throw Error('Some browser notifications failed; retry required.')
 return {sent}
}
