import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {z} from 'zod'
import {venues,initialOffers,menuForVenue,metres,type Fix,type Offer,type VenueRecord} from '../../packages/contracts/catalog'
import type {Row,Store,Change} from './store'
export class Problem extends Error {constructor(public status:number,public code:string,message:string){super(message)}}
export function fail(status:number,code:string,message:string):never {throw new Problem(status,code,message)}
export type OrderItem={id:string,name:string,price:number,quantity:number}
export type VerificationStatus='Verified'|'Needs additional verification'|'Not verified'
export type Journey={id:string,user:string,offer:string,venue:string,title:string,deal:string,terms:string,targetKm:number,mode:'walk'|'counter',state:'reserved'|'active'|'available'|'used'|'cancelled'|'expired',created:number,purchaseExpiresAt?:number,startedAt?:number,estimatedWalkingMinutes?:number,journeyExpiresAt?:number,arrivalAt?:number,redemptionExpiresAt?:number,completedAt?:number,redeemedAt?:number,expires:number,end:number,distance:number,distanceLeft?:number,routeVerified?:boolean,simulated?:boolean,plannedRoute?:number[][],plannedDistance?:number,walkSession?:{startedAt:number,endedAt?:number,receivedFixes:number,acceptedFixes:number,discardedFixes:number,implausibleFixes:number,highSpeedFixes:number,accurateFixes:number,accuracyTotal:number,maxGapSeconds:number,routeChecks:number,routeAdherentFixes:number,averageSpeedKmh?:number,track?:{lat:number,lon:number,time:number,accuracy:number,speedKmh:number|null,adherent:boolean|null}[]},verification?:{status:VerificationStatus,score:number,assessedAt:number,destinationDistanceM:number|null,signals:{routeAdherence:number|null,distanceConsistency:number|null,destinationProximity:number,sessionIntegrity:number},sampleCount:number,simulated:boolean},areas?:Record<string,number>,areaPoints?:Record<string,{lat:number,lon:number,distance:number}>,reviewed?:boolean,speedFlag?:boolean,draft?:OrderItem[],order?:{items:OrderItem[],status:"Placed"|"Preparing"|"Ready"|"Collected"},share?:boolean,inventoryDay?:string,last?:Fix,hash?:string,tokenEnd?:number}
export const journeyValidityMinutes=(estimatedWalkingMinutes:number)=>Math.max(60,estimatedWalkingMinutes*2+30)
export const fixSchema=z.object({lat:z.number().min(-90).max(90),lon:z.number().min(-180).max(180),accuracy:z.number().positive().max(10000),time:z.number().int().positive(),speed:z.number().nonnegative().optional()})
const plannedSchema=z.object({plannedRoute:z.array(z.tuple([z.number().min(-180).max(180),z.number().min(-90).max(90)])).min(2).max(200).optional(),plannedDistance:z.number().positive().max(100000).optional()}).optional()
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export const write=(pk:string,sk:string,row:Row|undefined,data?:unknown):Change=>({pk,sk,before:row?.version??0,data})
// Roughly 90 m cells around Bengaluru. Store only opaque keys and walk progress.
export const areaKey=(lat:number,lon:number)=>hash(Math.floor(lat*1200)+','+Math.floor(lon*1200))
function distanceToPlannedRoute(point:Fix,line:number[][]){
 const yScale=111320,xScale=111320*Math.cos(point.lat*Math.PI/180),px=point.lon*xScale,py=point.lat*yScale
 let best=Infinity
 for(let i=1;i<line.length;i++){
  const ax=line[i-1][0]*xScale,ay=line[i-1][1]*yScale,bx=line[i][0]*xScale,by=line[i][1]*yScale,dx=bx-ax,dy=by-ay
  const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)))
  best=Math.min(best,Math.hypot(px-(ax+t*dx),py-(ay+t*dy)))
 }
 return best
}
function orderItems(venue:VenueRecord,requested:{id:string,quantity:number}[]){
 const menu=menuForVenue(venue)
 return requested.map(({id,quantity})=>{
  const dish=menu.find(item=>item.id===id)
  if(!dish)fail(422,'MENU_ITEM','One selected dish is unavailable.')
  return {id,name:dish.name,price:dish.price,quantity}
 })
}
export class Engine{
 constructor(public db:Store,public space:string,public user:string,public now=Date.now){}
 key(kind:string){return this.space+'#'+kind}
 day(){return new Date(this.now()+19800000).toISOString().slice(0,10)}
 daily(o:Offer):Offer{return o.inventoryDay&&o.inventoryDay!==this.day()?{...o,inventoryDay:this.day(),remaining:o.capacity}:o}
 async offers():Promise<Offer[]>{const [catalog,records]=await Promise.all([this.db.list('catalog#venues'),this.db.list(this.key('offers'))]);const profiles=[...venues,...catalog.map(r=>r.data as VenueRecord)];const all=new Map<string,Offer>(profiles.flatMap(v=>initialOffers(v)).map(o=>[o.id,o]));for(const r of records)all.set(r.sk,this.daily(r.data));return [...all.values()]}
 async offer(id:string){const row=await this.db.get(this.key('offers'),id);const data:Offer|undefined=row?this.daily(row.data):(await this.offers()).find(o=>o.id===id);if(!data)fail(404,'NO_OFFER','Offer not found.');return {row,data}}
 async venue(id:string){return venues.find(v=>v.id===id)??(await this.db.get('catalog#venues',id))?.data as VenueRecord|undefined}
 async atomic<T>(fn:()=>Promise<[T,Change[]]>){for(let n=0;n<8;n++){const [result,changes]=await fn();if(!changes.length||await this.db.commit(changes))return result;await new Promise(r=>setTimeout(r,5*(n+1)))}return fail(409,'BUSY','Another update is in progress. Try again.')}
  async reserve(id:string,mode:Journey['mode'],request:string,options:{preorder?:boolean,share?:boolean,preorderItems?:{id:string,quantity:number}[]}={}){
  const requestKey=this.key('requests#'+this.user),lockKey=this.key('locks#'+this.user)
  return this.atomic<string>(async()=>{
   const prior=await this.db.get(requestKey,request)
   if(prior){if(prior.data.offer!==id||prior.data.mode!==mode)fail(409,'REQUEST_CONFLICT','Use a new request for this offer.');return [prior.data.id,[]]}
   if(mode!=='walk'&&mode!=='counter') fail(422,'WALK_REQUIRED','Coupons are redeemed after a walking journey.');
   const active=await this.db.list(this.key('journeys'))
   if(mode==='walk'&&active.some(r=>r.data.user===this.user&&r.data.mode==='walk'&&r.data.state==='active'&&r.data.offer!==id)){fail(409,'JOURNEY_ACTIVE','Finish your current journey before starting another.');}
   const lock=await this.db.get(lockKey,id),existingCoupon=mode==='walk'?active.find(r=>r.data.offer===id&&r.data.user===this.user&&r.data.state==='reserved'&&(r.data.purchaseExpiresAt??r.data.expires)>this.now()):undefined
   if(existingCoupon){const priorRequest=await this.db.get(requestKey,request);const requestWrite=write(requestKey,request,priorRequest,{id:existingCoupon.sk,offer:id,mode,ttl:Math.ceil((this.now()+86400000)/1000)});return [existingCoupon.sk,[requestWrite]]}
   if(lock){await this.expire(lock.data.id);if(await this.db.get(lockKey,id))fail(409,'RESERVED','This offer is already in your wallet.')}
   const {row,data}=await this.offer(id),now=this.now()
   if(data.status!=='active'||data.start>now||data.end<=now||data.remaining<=0)fail(409,'OFFER_UNAVAILABLE','This offer is unavailable.')
   const jid=randomUUID(),purchaseExpiresAt=mode==='walk'?now+(data.validityDays??7)*86400000:Math.min(now+7200000,data.end),expires=purchaseExpiresAt,venue=await this.venue(data.venue)
   if(!venue)fail(404,'VENUE_NOT_FOUND','This coupon belongs to an unavailable restaurant.')
   const items=options.preorderItems?.length?orderItems(venue,options.preorderItems):undefined
   const journey:Journey={id:jid,user:this.user,offer:id,venue:data.venue,title:data.title,deal:data.deal,terms:data.terms,targetKm:data.targetKm,mode,inventoryDay:this.day(),share:options.share===true,state:mode==='counter'?'available':'reserved',...(mode==='counter'?{completedAt:now,arrivalAt:now,redemptionExpiresAt:now+3600000}:{}),...(items?{order:{items,status:mode==='counter'?'Ready':'Placed'}}:{}),created:now,purchaseExpiresAt,expires:mode==='counter'?now+3600000:expires,end:data.end,distance:0}
   return [jid,[write(this.key('offers'),id,row,{...data,inventoryDay:this.day(),remaining:data.remaining-1}),write(this.key('journeys'),jid,undefined,journey),write(this.key('wallet#'+this.user),jid,undefined,{id:jid}),write(this.key('visits#'+data.venue),jid,undefined,{id:jid}),write(lockKey,id,undefined,{id:jid}),write(requestKey,request,undefined,{id:jid,offer:id,mode,ttl:Math.ceil((now+86400000)/1000)}),write('due',this.space+'|'+jid,undefined,{space:this.space,id:jid,expires})]]
  })
 }
 async raw(id:string){const r=await this.db.get(this.key('journeys'),id) as Row<Journey>|undefined;if(!r)fail(404,'NOT_FOUND','Journey not found.');return r}
 async owned(id:string){const r=await this.raw(id);if(r.data.user!==this.user)fail(403,'FORBIDDEN','This journey belongs to another visitor.');return r}
 async deleteCoupon(id:string){
  await this.owned(id);await this.expire(id)
  const before=await this.owned(id),initial=before.data
  const tokenHash=initial.hash
  if(['reserved','active','available'].includes(initial.state))await this.release(id,'cancelled')
  return this.atomic(async()=>{
   const wallet=await this.db.get(this.key('wallet#'+this.user),id)
   const changes:Change[]=[]
   if(wallet)changes.push(write(wallet.pk,wallet.sk,wallet))
   const localToken=tokenHash?await this.db.get(this.key('tokens'),tokenHash):undefined
   const globalToken=tokenHash&&this.space.startsWith('demo:')?await this.db.get('demo-global#tokens',tokenHash):undefined
   if(localToken)changes.push(write(localToken.pk,localToken.sk,localToken))
   if(globalToken)changes.push(write(globalToken.pk,globalToken.sk,globalToken))
   return [{deleted:!!wallet},changes]
  })
 }
 async preorder(id:string,requested:{id:string,quantity:number}[]){return this.atomic(async()=>{const r=await this.owned(id),j=r.data;if(!['reserved','active'].includes(j.state)||j.expires<=this.now())fail(409,'JOURNEY_CLOSED','This journey is no longer active.');if(j.order&&j.order.status!=='Placed')fail(409,'ORDER_STARTED','The restaurant has already started preparing this order.');const venue=await this.venue(j.venue);if(!venue)fail(404,'VENUE_NOT_FOUND','Restaurant unavailable.');const items=orderItems(venue,requested);if(!items.length)fail(422,'MENU_EMPTY','Select at least one dish.');const merged=[...(j.order?.items??j.draft??[])];for(const item of items){const old=merged.find(x=>x.id===item.id);if(old)old.quantity+=item.quantity;else merged.push(item)}const next=j.state==='reserved'?{...j,draft:merged}:{...j,order:{items:merged,status:'Placed' as const}};return [next,[write(this.key('journeys'),id,r,next)]]})}
 async release(id:string,state:'cancelled'|'expired'){return this.atomic(async()=>{
  const row=state==='cancelled'?await this.owned(id):await this.raw(id),j=row.data
  if(['expired','cancelled','used'].includes(j.state)||(state==='expired'&&j.expires>this.now()))return [false,[]]
  const {row:offerRow,data}=await this.offer(j.offer),lk=this.key('locks#'+j.user),lock=await this.db.get(lk,j.offer),due=await this.db.get('due',this.space+'|'+id)
  const originalValidity=j.purchaseExpiresAt??j.expires
  const retryable=state==='cancelled'||(state==='expired'&&j.state==='active'&&j.startedAt!==undefined)
  const nextState=retryable&&originalValidity>this.now()?'reserved':state
  const changes=[write(this.key('journeys'),id,row,{...j,state:nextState,expires:originalValidity,startedAt:undefined,journeyExpiresAt:undefined,estimatedWalkingMinutes:undefined,plannedRoute:undefined,plannedDistance:undefined,walkSession:undefined,areas:undefined,last:undefined,hash:undefined,tokenEnd:undefined}),...(retryable&&originalValidity>this.now()?[]:[write(this.key('offers'),j.offer,offerRow,{...data,remaining:j.inventoryDay&&j.inventoryDay!==this.day()?data.remaining:Math.min(data.capacity,data.remaining+1)})])]
  if(lock?.data.id===id)changes.push(write(lk,j.offer,lock))
  if(due&&nextState==='reserved'&&originalValidity>this.now())changes.push(write('due',due.sk,due,{space:this.space,id,expires:originalValidity}))
  else if(due)changes.push(write('due',due.sk,due))
  return [true,changes]
 })}
 expire(id:string){return this.release(id,'expired')}
 async change(id:string,action:string,input:unknown){await this.owned(id);await this.expire(id)
  return this.atomic<Journey>(async()=>{const r=await this.owned(id),j={...r.data},now=this.now()
   if(action==='sharing'){j.share=z.boolean().parse(input)}
   else if(action==='retry'){if(j.state!=='reserved'||(j.purchaseExpiresAt??j.expires)<=now)fail(409,'COUPON_EXPIRED','This coupon is no longer valid.');j.startedAt=undefined;j.journeyExpiresAt=undefined;j.estimatedWalkingMinutes=undefined;j.state='reserved';j.expires=j.purchaseExpiresAt??j.expires}
   else if(action==='erase'){delete j.last;delete j.areas;j.distance=0}
   else{
    if(j.expires<=now||!['reserved','active'].includes(j.state))fail(409,'JOURNEY_CLOSED','This journey is no longer active.')
    if(action==='samples'&&j.simulated)fail(409,'SIMULATED','GPS tracking is paused for this simulated walk.')
   if(action==='start'){
     const plan=z.object({plannedRoute:plannedSchema.unwrap().shape.plannedRoute,plannedDistance:plannedSchema.unwrap().shape.plannedDistance,estimatedWalkingMinutes:z.number().min(1).max(600).optional()}).parse(input??{})
     j.state='active'
     if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=plan.estimatedWalkingMinutes??Math.max(1,Math.ceil((plan.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}
     j.plannedRoute=plan?.plannedRoute
     j.plannedDistance=plan?.plannedDistance
     j.walkSession??={startedAt:now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0}
     if(j.draft?.length){j.order={items:j.draft,status:'Placed'};delete j.draft}
    }
    else if(action==='simulate'&&j.mode==='walk'){const plan=plannedSchema.parse(input??{}),v=await this.venue(j.venue);if(!v)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.');j.state='active';if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=Math.max(1,Math.ceil((plan?.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}j.plannedRoute=plan?.plannedRoute;j.plannedDistance=plan?.plannedDistance;j.walkSession??={startedAt:now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0};j.distance=Math.max(j.distance,j.targetKm*1000);j.distanceLeft=0;j.routeVerified=true;j.simulated=true;j.last={lat:v.lat,lon:v.lon,time:now,accuracy:8}}
    else if(action==='samples'){
     if(j.state!=='active'||j.mode!=='walk')fail(409,'START_REQUIRED','Start location recording first.')
     const session=j.walkSession??={startedAt:j.startedAt??now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0}
     const samples=z.array(fixSchema).min(1).max(24).parse(input);console.log('[GPS] batch received',JSON.stringify({journey:j.id,count:samples.length}));
     for(const f of samples.slice().sort((a,b)=>a.time-b.time)){
      if(j.last&&f.time<=j.last.time)continue
      session.receivedFixes++
      if(f.time<Math.max(j.startedAt??now-120000,now-7200000)||f.time>now+5000||f.accuracy>100){session.discardedFixes++;continue}
      if((f.speed??0)>4){j.speedFlag=true;session.highSpeedFixes++}
      if(j.last){const dt=(f.time-j.last.time)/1000,d=metres(f,j.last);if(dt<=0||d>dt*4+Math.max(f.accuracy,j.last.accuracy)){session.implausibleFixes++;continue}session.maxGapSeconds=Math.max(session.maxGapSeconds,dt);if(d>Math.max(5,f.accuracy/2))j.distance+=d}
      session.acceptedFixes++;session.accuracyTotal+=f.accuracy;if(f.accuracy<=35)session.accurateFixes++
      let adherent:boolean|null=null
      if(j.plannedRoute?.length){session.routeChecks++;adherent=distanceToPlannedRoute(f,j.plannedRoute)<=120;if(adherent)session.routeAdherentFixes++}
      const previousTrack=session.track?.at(-1),segmentSeconds=previousTrack?(f.time-previousTrack.time)/1000:0,segmentSpeed=previousTrack&&segmentSeconds>0?metres(f,previousTrack)/segmentSeconds*3.6:null
      if(!session.track)session.track=[]
      if(session.track.length<1440)session.track.push({lat:f.lat,lon:f.lon,time:f.time,accuracy:f.accuracy,speedKmh:segmentSpeed===null?null:Math.round(segmentSpeed*10)/10,adherent})
      j.last=f;j.distanceLeft=Math.max(0,j.targetKm*1000-j.distance);j.routeVerified=true;j.speedFlag=(f.speed??0)>4
      const areas=j.areas??={}
      if(f.accuracy<=35&&Object.keys(areas).length<96){const cell=areaKey(f.lat,f.lon);areas[cell]??=j.distance;(j.areaPoints??={})[cell]??={lat:f.lat,lon:f.lon,distance:j.distance}}
     }
     j.walkSession=session
    }else if(action==='complete'){
     const dest=await this.venue(j.venue)
     if(!dest)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.')
    if(j.mode==='walk'&&j.distance<j.targetKm*1000)fail(422,'DISTANCE_REQUIRED','Keep walking to reach the selected coupon distance.')
     const session=j.walkSession??{startedAt:j.startedAt??j.created,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0}
     const destinationDistanceM=j.last?Math.round(metres(j.last,dest)):null
     // Weight adherence by travelled GPS distance rather than sample count.
     // Dense samples around one small area must not make a mostly off-route
     // walk look compliant.
     const track=session.track??[]
     let routeDistance=0,adherentDistance=0
     if(j.plannedRoute?.length&&track.length>1)for(let i=1;i<track.length;i++){
      const previous=track[i-1],current=track[i],segment=metres(previous,current)
      routeDistance+=segment
      if(distanceToPlannedRoute({lat:(previous.lat+current.lat)/2,lon:(previous.lon+current.lon)/2,accuracy:current.accuracy,time:current.time},j.plannedRoute)<=120)adherentDistance+=segment
     }
     const routeAdherence=routeDistance>0?adherentDistance/routeDistance:session.routeChecks?session.routeAdherentFixes/session.routeChecks:null
     const distanceConsistency=j.plannedDistance?Math.max(0,1-Math.min(1,Math.abs(Math.log(Math.max(.01,j.distance/j.plannedDistance))/Math.log(3)))):null
     const destinationProximity=destinationDistanceM===null?0:Math.max(0,1-Math.max(0,destinationDistanceM-35)/250)
     const sampleQuality=Math.min(1,session.acceptedFixes/8)
     const accuracyQuality=session.acceptedFixes?Math.max(0,1-session.accuracyTotal/session.acceptedFixes/100):0
     const continuityQuality=session.acceptedFixes>1?Math.max(0,1-session.maxGapSeconds/600):0
     const freshnessQuality=j.last&&now-j.last.time<=120000?1:j.last&&now-j.last.time<=600000?.5:0
     const sessionIntegrity=.3*sampleQuality+.25*accuracyQuality+.2*continuityQuality+.25*freshnessQuality
     // Route adherence is intentionally a minor signal: walkers may choose a
     // different safe route. Completion, destination proximity and trustworthy
     // GPS/session data carry most of the score.
     const factors=[{value:routeAdherence,weight:.1},{value:distanceConsistency,weight:.25},{value:destinationProximity,weight:.35},{value:sessionIntegrity,weight:.3}].filter((factor):factor is {value:number,weight:number}=>factor.value!==null)
     const score=Math.round(100*factors.reduce((sum,f)=>sum+f.value*f.weight,0)/factors.reduce((sum,f)=>sum+f.weight,0))
     const status=j.simulated?'Needs additional verification':score>=75&&destinationDistanceM!==null&&destinationDistanceM<=100&&session.acceptedFixes>=4?'Verified':score>=40?'Needs additional verification':'Not verified'
     const durationSeconds=Math.max(1,(now-(j.startedAt??session.startedAt))/1000)
     j.walkSession={...session,endedAt:now,averageSpeedKmh:Math.round(j.distance/durationSeconds*3.6*10)/10}
     ;(j as any).verification={status,score,assessedAt:now,destinationDistanceM,signals:{routeAdherence,distanceConsistency,destinationProximity:Math.round(destinationProximity*100)/100,sessionIntegrity:Math.round(sessionIntegrity*100)/100},breakdown:[
      {label:'Route adherence',points:Math.round((routeAdherence??0)*10),max:10},
      {label:'Distance consistency',points:Math.round((distanceConsistency??0)*25),max:25},
      {label:'Destination proximity',points:Math.round(destinationProximity*35),max:35},
      {label:'GPS signal quality',points:Math.round(accuracyQuality*10),max:10},
      {label:'Session integrity',points:Math.round(sessionIntegrity*20),max:20}
     ],sampleCount:session.acceptedFixes,simulated:!!j.simulated}
     j.state='available';j.completedAt=now;j.arrivalAt=now;j.redemptionExpiresAt=now+3600000;j.expires=j.redemptionExpiresAt;j.distanceLeft=0;delete j.last
    }else fail(404,'NOT_FOUND','Unknown action.')
   }
   const changes=[write(this.key('journeys'),id,r,j)]
   if(action==='start'&&j.journeyExpiresAt){const due=await this.db.get('due',this.space+'|'+id);if(due)changes.push(write('due',due.sk,due,{space:this.space,id,expires:j.journeyExpiresAt}))}
   return [j,changes]
  })
 }
 async wallet(){const refs=await this.db.list(this.key('wallet#'+this.user));return Promise.all(refs.reverse().map(async r=>{await this.expire(r.sk);return (await this.owned(r.sk)).data}))}
 async token(id:string){await this.owned(id);await this.expire(id);return this.atomic(async()=>{
  const r=await this.owned(id),j=r.data;if(j.state!=='available'||j.expires<=this.now())fail(409,'REWARD_CLOSED','This coupon is no longer available.')
  const token=randomBytes(12).toString('hex').toUpperCase(),h=hash(token),expires=Math.min(this.now()+120000,j.redemptionExpiresAt??j.expires)
  const changes=[write(this.key('journeys'),id,r,{...j,hash:h,tokenEnd:expires}),write(this.key('tokens'),h,undefined,{id,ttl:Math.ceil(expires/1000)})]
  if(this.space.startsWith('demo:'))changes.push(write('demo-global#tokens',h,undefined,{id,space:this.space,ttl:Math.ceil(expires/1000)}))
  return [{token,expires},changes]
 })}
}
export function customerView(j:Journey){const {user,hash,last,areas,areaPoints,tokenEnd,plannedRoute,...safe}=j;return {...safe,sections:Object.entries(areas??{}).map(([key,distance])=>({key,distance,...areaPoints?.[key]})),accuracy:last?.accuracy??null}}
