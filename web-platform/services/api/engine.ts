import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {z} from 'zod'
import {venues,initialOffers,menuForVenue,metres,type Fix,type Offer,type VenueRecord} from '../../packages/contracts/catalog'
import type {Row,Store,Change} from './store'
export class Problem extends Error {constructor(public status:number,public code:string,message:string){super(message)}}
export function fail(status:number,code:string,message:string):never {throw new Problem(status,code,message)}
export type OrderItem={id:string,name:string,price:number,quantity:number}
export type VerificationStatus='Verified'|'Needs additional verification'|'Not verified'
export type Journey={id:string,user:string,offer:string,venue:string,title:string,deal:string,terms:string,targetKm:number,preorderDiscountPercent?:number,mode:'walk'|'counter',state:'reserved'|'active'|'available'|'used'|'cancelled'|'expired',created:number,purchaseExpiresAt?:number,startedAt?:number,estimatedWalkingMinutes?:number,journeyExpiresAt?:number,unlockedAt?:number,arrivalAt?:number,arrivedAt?:number,redemptionExpiresAt?:number,completedAt?:number,redeemedAt?:number,expires:number,end:number,distance:number,rawDistance?:number,filteredDistance?:number,verifiedDistance?:number,distanceLeft?:number,trackingSource?:'PHONE'|'SMARTWATCH',watchDeviceId?:string,watchConnectedAt?:number,watchDisconnectedAt?:number,watchLastSyncAt?:number,watchSteps?:number,routeVersion?:number,routeVersions?:{version:number,route:number[][],startedAt:number}[],routeVerified?:boolean,simulated?:boolean,plannedRoute?:number[][],plannedDistance?:number,walkSession?:{startedAt:number,endedAt?:number,receivedFixes:number,acceptedFixes:number,discardedFixes:number,implausibleFixes:number,highSpeedFixes:number,accurateFixes:number,accuracyTotal:number,maxGapSeconds:number,routeChecks:number,routeAdherentFixes:number,movingSeconds?:number,movingSpeeds?:number[],speedSamples?:number[],highSpeedStreak?:number,sustainedVehicleIntervals?:number,maxSustainedSpeedKmh?:number,stationaryDriftM?:number,coveredSeconds?:number,coverageStart?:number,coverageEnd?:number,averageSpeedKmh?:number,averageMovingSpeedKmh?:number,medianSpeedKmh?:number,maxRawSpeedKmh?:number,p95SpeedKmh?:number,track?:{lat:number,lon:number,time:number,accuracy:number,speedKmh:number|null,reportedSpeedKmh?:number|null,adherent:boolean|null,routeVersion?:number,creditedM?:number}[]},verification?:any,areas?:Record<string,number>,areaPoints?:Record<string,{lat:number,lon:number,distance:number}>,reviewed?:boolean,speedFlag?:boolean,draft?:OrderItem[],order?:{items:OrderItem[],status:"Placed"|"Preparing"|"Ready"|"Collected"},share?:boolean,inventoryDay?:string,last?:Fix,hash?:string,tokenEnd?:number}
export const journeyValidityMinutes=(estimatedWalkingMinutes:number)=>estimatedWalkingMinutes*2+120
export const verificationConfig={weights:{speed:.30,gps:.25,continuity:.20,movement:.15,distance:.10},verified:76,review:57,maxWalkingSpeedKmh:8,maxSustainedSpeedKmh:12,sustainedIntervals:3,maxGapSeconds:180,destinationBaseRadiusM:35,destinationAccuracyFactor:1.5,minSamples:4,minReliableCoverage:.25}
export function classifyVerification(input:{speed:number,gps:number,continuity:number,movement:number,distance:number,distanceComplete?:boolean,destination:boolean,samples:number,coverage:number,sustainedVehicleIntervals:number}){
 const maxima=[29,24,19,14,9],components=[input.speed,input.gps,input.continuity,input.movement,input.distance],points=components.map((value,index)=>Math.round(Math.max(0,Math.min(1,value))*maxima[index])),score=points.reduce((sum,value)=>sum+value,0),findings:string[]=[]
 if(input.distanceComplete===false||input.distance<1)findings.push('Required verified walking distance was not reached.')
 if(!input.destination)findings.push('A reliable GPS fix inside the restaurant arrival area is required.')
 if(input.samples<verificationConfig.minSamples)findings.push('More reliable GPS samples are needed to verify this walk.')
 if(input.coverage<verificationConfig.minReliableCoverage)findings.push('GPS coverage is too sparse to confirm the recorded movement.')
 if(input.sustainedVehicleIntervals>=3)findings.push('Several consecutive GPS intervals suggest sustained vehicle speed.')
 return {score,status:findings.length?'Not verified':score>=verificationConfig.verified?'Verified':score>=verificationConfig.review?'Needs additional verification':'Not verified',findings,breakdown:[{label:'Speed consistency',points:points[0],max:maxima[0]},{label:'GPS accuracy and quality',points:points[1],max:maxima[1]},{label:'Tracking continuity',points:points[2],max:maxima[2]},{label:'Movement plausibility',points:points[3],max:maxima[3]},{label:'Distance and duration consistency',points:points[4],max:maxima[4]}]}
}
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
   const journey:Journey={id:jid,user:this.user,offer:id,venue:data.venue,title:data.title,deal:data.deal,terms:data.terms,targetKm:data.targetKm,preorderDiscountPercent:data.preorderDiscountPercent??0,mode,inventoryDay:this.day(),share:options.share===true,state:mode==='counter'?'available':'reserved',...(mode==='counter'?{completedAt:now,arrivalAt:now,arrivedAt:now,redemptionExpiresAt:now+3600000}:{}),...(items?{order:{items,status:mode==='counter'?'Ready':'Placed'}}:{}),created:now,purchaseExpiresAt,expires:mode==='counter'?now+3600000:expires,end:data.end,distance:0}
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
 async preorder(id:string,requested:{id:string,quantity:number}[]){return this.atomic(async()=>{const r=await this.owned(id),j=r.data,continuing=j.state==='available'&&!j.arrivedAt;if(!['reserved','active'].includes(j.state)&&!continuing||j.expires<=this.now())fail(409,'JOURNEY_CLOSED','This journey is no longer active.');if(j.order&&j.order.status!=='Placed')fail(409,'ORDER_STARTED','The restaurant has already started preparing this order.');const venue=await this.venue(j.venue);if(!venue)fail(404,'VENUE_NOT_FOUND','Restaurant unavailable.');const items=orderItems(venue,requested);if(!items.length)fail(422,'MENU_EMPTY','Select at least one dish.');const merged=[...(j.order?.items??j.draft??[])];for(const item of items){const old=merged.find(x=>x.id===item.id);if(old)old.quantity+=item.quantity;else merged.push(item)}const next=j.state==='reserved'?{...j,draft:merged}:{...j,order:{items:merged,status:'Placed' as const}};return [next,[write(this.key('journeys'),id,r,next)]]})}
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
 async change(id:string,action:string,input:unknown,trackingSource:'PHONE'|'SMARTWATCH'='PHONE'):Promise<Journey>{await this.owned(id);await this.expire(id)
  if(action==='simulate-arrival'){
   await this.atomic<Journey>(async()=>{const r=await this.owned(id),j={...r.data},now=this.now();if(j.mode!=='walk'||!['reserved','active','available'].includes(j.state)||j.arrivedAt)fail(409,'JOURNEY_CLOSED','Only an uncompleted walking journey can simulate arrival.');const venue=await this.venue(j.venue);if(!venue)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.');if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=Math.max(1,Math.ceil((j.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}j.state='active';j.simulated=true;j.rawDistance=Math.max(j.rawDistance??0,j.targetKm*1000);j.filteredDistance=Math.max(j.filteredDistance??0,j.targetKm*1000);j.verifiedDistance=Math.max(j.verifiedDistance??0,j.targetKm*1000);j.distance=j.verifiedDistance;j.distanceLeft=0;j.last={lat:venue.lat,lon:venue.lon,time:now,accuracy:8};j.walkSession??={startedAt:j.startedAt,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0};return [j,[write(this.key('journeys'),id,r,j)]]});return this.change(id,'complete',{})
  }
  return this.atomic<Journey>(async()=>{const r=await this.owned(id),j={...r.data},now=this.now()
   if(action==='simulate'&&(!this.space.startsWith('demo:')||j.mode!=='walk'))fail(403,'DEMO_ONLY','Journey simulation is only available for demo walks.')
   if(action==='sharing'){j.share=z.boolean().parse(input)}
   else if(action==='retry'){if(j.state!=='reserved'||(j.purchaseExpiresAt??j.expires)<=now)fail(409,'COUPON_EXPIRED','This coupon is no longer valid.');j.startedAt=undefined;j.journeyExpiresAt=undefined;j.estimatedWalkingMinutes=undefined;j.state='reserved';j.expires=j.purchaseExpiresAt??j.expires}
   else if(action==='erase'){delete j.last;delete j.areas;j.distance=0}
   else{
    if(action==='simulate'&&j.mode==='walk'&&this.space.startsWith('demo:')){
     const plan=plannedSchema.parse(input??{}),v=await this.venue(j.venue);if(!v)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.')
     if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=Math.max(1,Math.ceil((plan?.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}
     j.state='active';j.plannedRoute=plan?.plannedRoute;j.plannedDistance=plan?.plannedDistance;j.walkSession??={startedAt:j.startedAt,receivedFixes:12,acceptedFixes:12,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:12,accuracyTotal:120,maxGapSeconds:30,routeChecks:0,routeAdherentFixes:0,movingSeconds:600,coveredSeconds:480};j.simulated=true;j.rawDistance=Math.max(j.rawDistance??0,j.targetKm*1000);j.filteredDistance=Math.max(j.filteredDistance??0,j.targetKm*1000);j.verifiedDistance=Math.max(j.verifiedDistance??0,j.targetKm*1000);j.distance=j.verifiedDistance;j.distanceLeft=0;j.last={lat:v.lat,lon:v.lon,time:now,accuracy:8}
    }
     const continuing=j.state==='available'&&!j.arrivedAt&&['samples','navigation'].includes(action)
     if(j.expires<=now||!['reserved','active'].includes(j.state)&&!(action==='complete'&&j.state==='available')&&!continuing)fail(409,'JOURNEY_CLOSED','This journey is no longer active.')
    else if(action==='simulate'&&j.mode==='walk'){const plan=plannedSchema.parse(input??{}),v=await this.venue(j.venue);if(!v)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.');j.state='active';if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=Math.max(1,Math.ceil((plan?.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}j.plannedRoute=plan?.plannedRoute;j.plannedDistance=plan?.plannedDistance;j.walkSession??={startedAt:now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0};j.distance=Math.max(j.distance,j.targetKm*1000);j.distanceLeft=0;j.routeVerified=true;j.simulated=true;j.last={lat:v.lat,lon:v.lon,time:now,accuracy:8}}
   if(action==='start'){
     const plan=z.object({plannedRoute:plannedSchema.unwrap().shape.plannedRoute,plannedDistance:plannedSchema.unwrap().shape.plannedDistance,estimatedWalkingMinutes:z.number().min(1).max(600).optional()}).parse(input??{})
     j.state='active'
     j.trackingSource='PHONE'
     if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=plan.estimatedWalkingMinutes??Math.max(1,Math.ceil((plan.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}
     j.plannedRoute=plan?.plannedRoute
     j.plannedDistance=plan?.plannedDistance
     if(plan?.plannedRoute?.length){j.routeVersion=(j.routeVersion??0)+1;j.routeVersions=[...(j.routeVersions??[]),{version:j.routeVersion,route:plan.plannedRoute,startedAt:now}].slice(-32)}
     j.walkSession??={startedAt:now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0}
     if(j.draft?.length){j.order={items:j.draft,status:'Placed'};delete j.draft}
    }
    else if(action==='navigation'){
     if(!(j.state==='active'||j.state==='available'&&!j.arrivedAt)||j.mode!=='walk')fail(409,'START_REQUIRED','Start location recording before updating navigation.')
     const plan=plannedSchema.parse(input??{});if(!plan?.plannedRoute?.length)fail(422,'ROUTE_REQUIRED','A navigation route is required.')
     j.plannedRoute=plan.plannedRoute;j.plannedDistance=plan.plannedDistance;j.routeVersion=(j.routeVersion??0)+1
     j.routeVersions=[...(j.routeVersions??[]),{version:j.routeVersion,route:plan.plannedRoute,startedAt:now}].slice(-32)
    }
    else if(action==='simulate'&&j.mode==='walk'){const plan=plannedSchema.parse(input??{}),v=await this.venue(j.venue);if(!v)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.');j.state='active';if(!j.startedAt){j.startedAt=now;j.estimatedWalkingMinutes=Math.max(1,Math.ceil((plan?.plannedDistance??j.targetKm*1000)/80));j.journeyExpiresAt=now+journeyValidityMinutes(j.estimatedWalkingMinutes)*60000;j.expires=j.journeyExpiresAt}j.plannedRoute=plan?.plannedRoute;j.plannedDistance=plan?.plannedDistance;j.walkSession??={startedAt:now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0};j.simulated=true;j.last={lat:v.lat,lon:v.lon,time:now,accuracy:8}}
    else if(action==='samples'){
     if(!(j.state==='active'||j.state==='available'&&!j.arrivedAt)||j.mode!=='walk')fail(409,'START_REQUIRED','Start location recording first.')
     if(j.trackingSource==='SMARTWATCH'&&trackingSource!=='SMARTWATCH')fail(409,'TRACKING_SOURCE_CHANGED','This journey is currently recorded by its smartwatch.')
     const session=j.walkSession??={startedAt:j.startedAt??now,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0}
     const samples=z.array(fixSchema).min(1).max(24).parse(input);console.log('[GPS] batch received',JSON.stringify({journey:j.id,count:samples.length}));
     for(const f of samples.slice().sort((a,b)=>a.time-b.time)){
      session.receivedFixes++
      if(f.time<Math.max(j.startedAt??now-120000,now-7200000)||f.time>now+5000||f.accuracy>100||f.accuracy<=0){session.discardedFixes++;continue}
      if(j.last&&f.time<=j.last.time){session.discardedFixes++;continue}
      let credited=0,raw=0,speed:number|null=null,reportedSpeed:number|null=null
      if(j.last){const dt=(f.time-j.last.time)/1000,d=metres(f,j.last),uncertainty=Math.hypot(f.accuracy,j.last.accuracy),plausible=d<=dt*5+uncertainty*2
       if(dt<=0||!plausible){session.implausibleFixes++;session.discardedFixes++;continue}
       session.maxGapSeconds=Math.max(session.maxGapSeconds,dt);session.coveredSeconds=(session.coveredSeconds??0)+Math.min(dt,60);session.coverageStart??=j.last.time;session.coverageEnd=f.time
       raw=d;speed=dt?d/dt*3.6:null;reportedSpeed=Number.isFinite(f.speed)&&f.speed!>=0&&f.speed!<=50/3.6?f.speed!*3.6:null;j.rawDistance=(j.rawDistance??j.distance)+raw
       const measuredSpeed=reportedSpeed??speed
       if(measuredSpeed!==null){session.maxRawSpeedKmh=Math.max(session.maxRawSpeedKmh??0,measuredSpeed);session.speedSamples??=[];session.speedSamples.push(measuredSpeed);if(session.speedSamples.length>2048)session.speedSamples.shift();session.highSpeedStreak=measuredSpeed>verificationConfig.maxSustainedSpeedKmh?(session.highSpeedStreak??0)+1:0;if(session.highSpeedStreak>=verificationConfig.sustainedIntervals){session.sustainedVehicleIntervals=(session.sustainedVehicleIntervals??0)+1;session.maxSustainedSpeedKmh=Math.max(session.maxSustainedSpeedKmh??0,measuredSpeed)}}
       const noise=Math.max(4,Math.min(30,uncertainty*.45));
       if(dt>verificationConfig.maxGapSeconds){session.discardedFixes++;credited=0}
       else if(d>noise){credited=Math.max(0,d-noise);if(speed!==null&&speed<=verificationConfig.maxWalkingSpeedKmh){j.filteredDistance=(j.filteredDistance??0)+credited;j.verifiedDistance=(j.verifiedDistance??j.distance)+credited;j.distance=j.verifiedDistance;session.movingSeconds=(session.movingSeconds??0)+dt;session.movingSpeeds??=[];session.movingSpeeds.push(speed);if(session.movingSpeeds.length>2048)session.movingSpeeds.shift()}else if(speed!==null&&speed>verificationConfig.maxWalkingSpeedKmh)session.highSpeedFixes++}else session.stationaryDriftM=(session.stationaryDriftM??0)+d
      }
      session.acceptedFixes++;session.accuracyTotal+=f.accuracy;if(f.accuracy<=35)session.accurateFixes++
      let adherent:boolean|null=null
      const sampleRoute=(j.routeVersions??[]).find(version=>version.version===j.routeVersion)?.route??j.plannedRoute
      if(sampleRoute?.length){session.routeChecks++;adherent=distanceToPlannedRoute(f,sampleRoute)<=120;if(adherent)session.routeAdherentFixes++}
      const segmentSpeed=speed
      if(!session.track)session.track=[]
      if(session.track.length<1440)session.track.push({lat:f.lat,lon:f.lon,time:f.time,accuracy:f.accuracy,speedKmh:segmentSpeed===null?null:Math.round(segmentSpeed*10)/10,reportedSpeedKmh:reportedSpeed===null?null:Math.round(reportedSpeed*10)/10,adherent,routeVersion:j.routeVersion,creditedM:credited})
      j.last=f;j.distanceLeft=Math.max(0,j.targetKm*1000-(j.verifiedDistance??j.distance));j.routeVerified=true;j.speedFlag=session.highSpeedFixes>=3
      if(!j.unlockedAt&&(j.verifiedDistance??j.distance)>=j.targetKm*1000){j.state='available';j.unlockedAt=now;j.distanceLeft=0}
      const areas=j.areas??={}
      if(f.accuracy<=35&&Object.keys(areas).length<96){const cell=areaKey(f.lat,f.lon);areas[cell]??=j.distance;(j.areaPoints??={})[cell]??={lat:f.lat,lon:f.lon,distance:j.distance}}
     }
     const versions=j.routeVersions??[];if(j.plannedRoute?.length&&(!versions.length||versions.at(-1)?.version!==j.routeVersion)){j.routeVersion=(j.routeVersion??0)+1;j.routeVersions=[...versions,{version:j.routeVersion,route:j.plannedRoute,startedAt:now}].slice(-32)}
     j.walkSession=session
    }else if(action==='complete'){
     if(!j.simulated&&(j.verifiedDistance??j.distance)<j.targetKm*1000)fail(409,'QUOTA_REQUIRED','Complete the walking quota before confirming restaurant arrival.')
     const reachedFix=fixSchema.safeParse(input??{})
     if(reachedFix.success){if(reachedFix.data.time>now+5000||reachedFix.data.accuracy>100)fail(422,'ARRIVAL_FIX','A fresh, accurate GPS fix is required to confirm arrival.');j.last=reachedFix.data}
     const dest=await this.venue(j.venue)
     if(!dest)fail(404,'VENUE_NOT_FOUND','This journey belongs to an unavailable restaurant.')
     const session:NonNullable<Journey['walkSession']>=j.walkSession??{startedAt:j.startedAt??j.created,receivedFixes:0,acceptedFixes:0,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:0,accuracyTotal:0,maxGapSeconds:0,routeChecks:0,routeAdherentFixes:0}
     const destinationDistanceM=j.last?Math.round(metres(j.last,dest)):null
     // Weight adherence by travelled GPS distance rather than sample count.
     // Dense samples around one small area must not make a mostly off-route
     // walk look compliant.
     const track=session.track??[]
     let routeDistance=0,adherentDistance=0
     if(track.length>1)for(let i=1;i<track.length;i++){
      const previous=track[i-1],current=track[i],segment=metres(previous,current)
      routeDistance+=segment
      const activeRoute=(j.routeVersions??[]).find(version=>version.version===current.routeVersion)?.route
      if(activeRoute?.length&&distanceToPlannedRoute({lat:(previous.lat+current.lat)/2,lon:(previous.lon+current.lon)/2,accuracy:current.accuracy,time:current.time},activeRoute)<=120)adherentDistance+=segment
     }
     const routeAdherence=routeDistance>0?adherentDistance/routeDistance:session.routeChecks?session.routeAdherentFixes/session.routeChecks:null
     const distanceConsistency=j.plannedDistance?Math.max(0,1-Math.min(1,Math.abs(Math.log(Math.max(.01,j.distance/j.plannedDistance))/Math.log(3)))):null
     const geofenceRadius=j.last?Math.min(150,Math.max(verificationConfig.destinationBaseRadiusM,j.last.accuracy*verificationConfig.destinationAccuracyFactor)):verificationConfig.destinationBaseRadiusM
     const destinationProximity=destinationDistanceM===null?0:Math.max(0,1-Math.max(0,destinationDistanceM-geofenceRadius)/250)
     const durationSeconds=Math.max(1,(now-(j.startedAt??session.startedAt))/1000)
     const speeds=(session.movingSpeeds??[]).filter(Number.isFinite).sort((a,b)=>a-b),rawSpeeds=(session.speedSamples??[]).filter(Number.isFinite).sort((a,b)=>a-b),median=speeds.length?speeds[Math.floor((speeds.length-1)/2)]:0,p95=rawSpeeds.length?rawSpeeds[Math.min(rawSpeeds.length-1,Math.floor(rawSpeeds.length*.95))]:0,sustained=session.sustainedVehicleIntervals??0
     const avgSession=(j.filteredDistance??j.verifiedDistance??j.distance)/durationSeconds*3.6
     const avgMoving=session.movingSeconds?(j.verifiedDistance??j.distance)/session.movingSeconds*3.6:0
     const gpsQuality=j.simulated?1:session.acceptedFixes?Math.max(0,1-session.accuracyTotal/session.acceptedFixes/100):0
     const continuity=j.simulated?1:session.acceptedFixes>1?Math.max(0,1-(session.maxGapSeconds??0)/600):0
     const movement=j.simulated?1:Math.max(0,1-(session.highSpeedFixes??0)/Math.max(1,session.acceptedFixes)*2)
     const speedConsistency=j.simulated?1:Math.max(0,1-Math.abs(avgMoving-4)/8)
     const distanceScore=Math.min(1,(j.verifiedDistance??j.distance)/(j.targetKm*1000||1))
     const reliableCoverage=j.simulated?1:Math.min(1,(session.coveredSeconds??0)/durationSeconds)
     const destinationVerified=j.simulated||destinationDistanceM!==null&&destinationDistanceM<=geofenceRadius
     if(!j.simulated&&(j.verifiedDistance??j.distance)<j.targetKm*1000)fail(409,'QUOTA_REQUIRED',`Complete the walking distance quota (${Math.round(j.verifiedDistance??j.distance)} m of ${Math.round(j.targetKm*1000)} m) before confirming restaurant arrival.`)
     if(!j.simulated&&!destinationVerified)fail(409,'NOT_AT_RESTAURANT',`You are about ${destinationDistanceM??'an unknown distance'} m from the restaurant. Continue there and tap Reached when nearby.`)
     const result=classifyVerification({speed:speedConsistency,gps:gpsQuality,continuity,movement,distance:distanceScore,distanceComplete:(j.verifiedDistance??j.distance)>=j.targetKm*1000,destination:destinationVerified,samples:session.acceptedFixes,coverage:reliableCoverage,sustainedVehicleIntervals:sustained})
     const {score,status,findings:mandatory}=result,weights=verificationConfig.weights
     j.walkSession={...session,endedAt:now,averageSpeedKmh:Math.round(avgSession*10)/10,averageMovingSpeedKmh:Math.round(avgMoving*10)/10,medianSpeedKmh:Math.round(median*10)/10,p95SpeedKmh:Math.round(p95*10)/10,maxSustainedSpeedKmh:Math.round((session.maxSustainedSpeedKmh??0)*10)/10}
     ;(j as any).verification={status,score,assessedAt:now,destinationDistanceM,verifiedDistance:j.verifiedDistance??j.distance,rawDistance:j.rawDistance??j.distance,filteredDistance:j.filteredDistance??j.distance,geofenceRadiusM:geofenceRadius,destinationVerified,mandatory,findings:mandatory.length?mandatory:['Walking distance and restaurant arrival checks passed.',`Reliable GPS coverage: ${Math.round(reliableCoverage*100)}%.`],signals:{routeAdherence,distanceConsistency,destinationProximity:Math.round(destinationProximity*100)/100,speedConsistency,gpsQuality,continuity,movement,distanceScore,reliableCoverage},breakdown:result.breakdown,sampleCount:session.acceptedFixes,simulated:!!j.simulated}
     j.completedAt=now;j.arrivalAt=now;j.arrivedAt=now
     if(status==='Verified'||j.simulated&&(this.space.startsWith('demo:')||j.trackingSource==='SMARTWATCH')){j.state='available';j.redemptionExpiresAt=now+3600000;j.expires=j.redemptionExpiresAt;j.distanceLeft=0}else{j.state='available';j.redemptionExpiresAt=undefined;j.distanceLeft=0}delete j.last
    }else fail(404,'NOT_FOUND','Unknown action.')
   }
   const changes=[write(this.key('journeys'),id,r,j)]
   if(action==='start'&&j.journeyExpiresAt){const due=await this.db.get('due',this.space+'|'+id);if(due)changes.push(write('due',due.sk,due,{space:this.space,id,expires:j.journeyExpiresAt}))}
   return [j,changes]
  })
 }
 async wallet(){const refs=await this.db.list(this.key('wallet#'+this.user));return Promise.all(refs.reverse().map(async r=>{await this.expire(r.sk);return (await this.owned(r.sk)).data}))}
 async token(id:string,allowWatchSimulation=false){await this.owned(id);await this.expire(id);return this.atomic(async()=>{
  const r=await this.owned(id),j=r.data;if(j.state!=='available'||j.expires<=this.now())fail(409,'REWARD_CLOSED','This coupon is no longer available.');if(!j.arrivedAt)fail(409,'ARRIVAL_REQUIRED','Reach the restaurant to unlock the redeemable coupon code.');if(j.simulated&&!this.space.startsWith('demo:')&&!(allowWatchSimulation&&j.trackingSource==='SMARTWATCH'))fail(409,'SIMULATION_NOT_REDEEMABLE','Simulated arrivals are for testing and cannot issue a live coupon code.');if(j.mode==='walk'&&!j.simulated&&j.verification?.status!=='Verified')fail(409,'VERIFICATION_REQUIRED','This walk needs additional verification before it can be redeemed.')
  const token=randomBytes(12).toString('hex').toUpperCase(),h=hash(token),expires=Math.min(this.now()+120000,j.redemptionExpiresAt??j.expires)
  const changes=[write(this.key('journeys'),id,r,{...j,hash:h,tokenEnd:expires}),write(this.key('tokens'),h,undefined,{id,ttl:Math.ceil(expires/1000)})]
  if(this.space.startsWith('demo:'))changes.push(write('demo-global#tokens',h,undefined,{id,space:this.space,ttl:Math.ceil(expires/1000)}))
  return [{token,expires},changes]
 })}
}
export function customerView(j:Journey){const {user,hash,last,areas,areaPoints,tokenEnd,plannedRoute,...safe}=j;return {...safe,sections:Object.entries(areas??{}).map(([key,distance])=>({key,distance,...areaPoints?.[key]})),accuracy:last?.accuracy??null}}
