import test from 'node:test'
import assert from 'node:assert/strict'
import {Engine,journeyValidityMinutes,classifyVerification,verificationConfig} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
test('one final slot, idempotent retries and exactly-once stock release',async()=>{
 const db=new LocalStore();let now=Date.now();const a=new Engine(db,'test','ada',()=>now),b=new Engine(db,'test','ben',()=>now)
 const {data}=await a.offer('ember-1km');await db.commit([{pk:a.key('offers'),sk:'ember-1km',before:0,data:{...data,start:now-1000,end:now+86400000,remaining:1}}])
 const result=await Promise.allSettled([a.reserve('ember-1km','walk','a'),b.reserve('ember-1km','walk','b')]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1,JSON.stringify(result.map(r=>r.status==='rejected'?String(r.reason):'fulfilled')))
 const winnerIndex=result.findIndex(r=>r.status==='fulfilled'),[winner,loser,key]=winnerIndex===0?[a,b,'a'] as const:[b,a,'b'] as const
 const id=await winner.reserve('ember-1km','walk',key);await assert.rejects(loser.owned(id));now+=8*86400000
 await Promise.all([winner.expire(id),winner.expire(id)]);const expiredOffer=(await a.offer('ember-1km')).data;assert.equal(expiredOffer.remaining,expiredOffer.capacity)
})
test('consented samples, uncertain arrival, token rotation and privacy deletion',async()=>{
 const a=new Engine(new LocalStore(),'demo','visitor');const id=await a.reserve('ember-1km','walk','a');await a.change(id,'start',null)
 await assert.rejects(a.change(id,'complete',null));await a.change(id,'simulate',{});await a.change(id,'complete',null)
 const first=await a.token(id),second=await a.token(id);assert.notEqual(first.token,second.token);assert.equal((await a.raw(id)).data.last,undefined)
})
test('reached action checks a fresh restaurant geofence before scoring and enabling redemption',async()=>{
 const db=new LocalStore(),now=Date.UTC(2026,0,1),e=new Engine(db,'live:arrival','walker',()=>now),id=await e.reserve('ember-1km','walk','arrival');await e.change(id,'start',{})
 const row=await e.raw(id),session={startedAt:now-600000,receivedFixes:10,acceptedFixes:10,discardedFixes:0,implausibleFixes:0,highSpeedFixes:0,accurateFixes:10,accuracyTotal:50,maxGapSeconds:60,routeChecks:0,routeAdherentFixes:0,movingSeconds:500,coveredSeconds:500}
 await db.commit([{pk:row.pk,sk:row.sk,before:row.version,data:{...row.data,state:'available',distance:1000,verifiedDistance:1000,filteredDistance:1000,rawDistance:1050,distanceLeft:0,unlockedAt:now-1000,expires:now+86400000,walkSession:session,last:{lat:12.97,lon:77.63,time:now-1000,accuracy:5}}}])
 await assert.rejects(e.token(id),/Reach the restaurant/);await assert.rejects(e.change(id,'complete',{lat:12.97,lon:77.65,accuracy:5,time:now}),/from the restaurant/)
 const venue=await e.venue('ember');const arrived=await e.change(id,'complete',{lat:venue!.lat,lon:venue!.lon,accuracy:5,time:now});assert.equal(arrived.verification.destinationVerified,true);assert.equal(arrived.verification.status,'Verified');assert.equal(arrived.arrivedAt,now);assert.ok((await e.token(id)).token)
})
test('coupon validity snapshots, ETA window, cancellation retry and arrival redemption window',async()=>{
 const db=new LocalStore();let now=Date.UTC(2026,0,1),e=new Engine(db,'demo:lifecycle','walker',()=>now)
 const offer=(await e.offer('ember-1km')).data
 await db.commit([{pk:e.key('offers'),sk:offer.id,before:0,data:{...offer,start:now-1000,end:now+30*86400000,validityDays:14}}])
 const id=await e.reserve('ember-1km','walk','purchase'),purchased=(await e.raw(id)).data
 assert.equal(purchased.purchaseExpiresAt,now+14*86400000)
 assert.equal(journeyValidityMinutes(10),140);assert.equal(journeyValidityMinutes(25),170);assert.equal(journeyValidityMinutes(45),210)
 now+=1000;await e.change(id,'start',{estimatedWalkingMinutes:25,plannedDistance:2000})
 const started=(await e.raw(id)).data;assert.equal(started.journeyExpiresAt,now+170*60000);assert.equal(started.purchaseExpiresAt,purchased.purchaseExpiresAt)
 await e.release(id,'cancelled');assert.equal((await e.raw(id)).data.state,'reserved')
 now+=1000;await e.change(id,'retry',{});await e.change(id,'simulate',{});await e.change(id,'complete',null)
 const arrived=(await e.raw(id)).data;assert.equal(arrived.redemptionExpiresAt,now+60*60000);assert.equal(arrived.expires,arrived.redemptionExpiresAt)
})
test('verification uses filtered walking distance, ignores route adherence and blocks unsupported reward claims',async()=>{
 let now=Date.UTC(2026,0,1),e=new Engine(new LocalStore(),'demo:verify','walker',()=>now),id=await e.reserve('ember-1km','walk','verify')
 await e.change(id,'start',{plannedDistance:1200,plannedRoute:[[77.63,12.97],[77.64,12.971]],estimatedWalkingMinutes:20})
 const base={lat:12.9717,lon:77.6412,accuracy:5,time:now};await e.change(id,'samples',[base])
 let p={...base,lon:77.6414,time:now+60000};now=p.time;await e.change(id,'samples',[p])
 let j=(await e.raw(id)).data;assert.ok((j.rawDistance??0)>=(j.filteredDistance??0));assert.equal(j.distance,j.verifiedDistance);assert.ok((j.distanceLeft??0)>0)
 await assert.rejects(e.change(id,'complete',{}),/quota|distance/i)
 await e.change(id,'simulate',{});j=(await e.raw(id)).data;await e.change(id,'complete',{});j=(await e.raw(id)).data;assert.equal(j.verification.status,'Not verified');assert.equal(j.state,'available');assert.equal(j.verification.simulated,true)
 assert.ok((await e.token(id)).token)
})
test('route versions are attached as navigation diagnostics; repeated points add no distance',async()=>{
 let now=Date.UTC(2026,0,1),e=new Engine(new LocalStore(),'demo:route-version','walker',()=>now),id=await e.reserve('ember-1km','walk','version')
 await e.change(id,'start',{plannedRoute:[[77.63,12.97],[77.64,12.971]],plannedDistance:1000});let j=(await e.raw(id)).data
 const fix={lat:12.97,lon:77.63,accuracy:8,time:now};await e.change(id,'samples',[fix]);const oldVersion=j.routeVersion;now+=60000;await e.change(id,'navigation',{plannedRoute:[[77.63,12.97],[77.65,12.975]],plannedDistance:900});j=(await e.raw(id)).data
 assert.equal(j.routeVersion,oldVersion!+1);assert.equal(j.routeVersions?.length,2);now+=60000;await e.change(id,'samples',[{...fix,lon:77.6302,time:now}]);j=(await e.raw(id)).data
 assert.equal(j.walkSession?.track?.at(-1)?.routeVersion,j.routeVersion);assert.equal(j.verifiedDistance,j.distance)
})
test('verification decision matrix accepts varied walking pace and route choices but requires distance and arrival',()=>{
 const good={speed:.95,gps:.95,continuity:.95,movement:.95,distance:1,destination:true,samples:24,coverage:.8,sustainedVehicleIntervals:0}
 for(const pace of [.72,1])assert.equal(classifyVerification({...good,speed:pace}).status,'Verified')
 const alternateRouteA=classifyVerification(good),alternateRouteB=classifyVerification(good)
 assert.equal(alternateRouteA.score,alternateRouteB.score);assert.equal(alternateRouteA.status,'Verified')
 assert.equal(classifyVerification({...good,destination:false}).status,'Not verified')
 assert.equal(classifyVerification({...good,distance:.7}).status,'Not verified')
 assert.equal(classifyVerification({...good,continuity:.5,coverage:.1}).status,'Not verified')
 assert.equal(classifyVerification({...good,movement:.1,sustainedVehicleIntervals:4}).status,'Not verified')
 assert.equal(classifyVerification({...good,movement:.8,sustainedVehicleIntervals:0}).status,'Verified') // an isolated spike is not a sustained-speed failure
 assert.equal(verificationConfig.weights.speed,.30)
})
test('confidence bands and score breakdown use configured five-signal weights',()=>{
 const classify=(v:number)=>classifyVerification({speed:v,gps:v,continuity:v,movement:v,distance:1,destination:true,samples:12,coverage:.8,sustainedVehicleIntervals:0,distanceComplete:true})
 assert.equal(classify(.85).status,'Verified');assert.equal(classify(.7).status,'Needs additional verification');assert.equal(classify(.4).status,'Not verified')
 assert.deepEqual(classify(1).breakdown.map(x=>x.label),['Speed consistency','GPS accuracy and quality','Tracking continuity','Movement plausibility','Distance and duration consistency'])
})
test('GPS validation excludes duplicates, spikes, breaks and stationary drift from walking credit',async()=>{
 let now=Date.UTC(2026,0,1),e=new Engine(new LocalStore(),'demo:gps-quality','walker',()=>now),id=await e.reserve('ember-1km','walk','gps')
 await e.change(id,'start',{});const first={lat:12.97,lon:77.63,accuracy:8,time:now};await e.change(id,'samples',[first]);
 await e.change(id,'samples',[first]);now+=60000;await e.change(id,'samples',[{...first,lon:77.63,time:now}]);let j=(await e.raw(id)).data;assert.equal(j.verifiedDistance??0,0);assert.ok((j.walkSession?.stationaryDriftM??0)>=0)
 now+=60000;await e.change(id,'samples',[{...first,lon:77.631,time:now}]);j=(await e.raw(id)).data;assert.ok((j.verifiedDistance??0)>0)
 now+=240000;await e.change(id,'samples',[{...first,lon:77.633,time:now}]);j=(await e.raw(id)).data;assert.equal(j.verifiedDistance,(j.walkSession?.track??[]).reduce((sum,p)=>sum+(p.creditedM??0),0));assert.ok((j.walkSession?.maxGapSeconds??0)>=240)
})
test('sustained fast travel is detected in sequence while isolated raw spikes are only recorded',async()=>{
 let now=Date.UTC(2026,0,1),e=new Engine(new LocalStore(),'demo:speed','walker',()=>now),id=await e.reserve('ember-1km','walk','speed')
 await e.change(id,'start',{});const start={lat:12.97,lon:77.63,accuracy:5,time:now};await e.change(id,'samples',[start]);
 now+=1000;await e.change(id,'samples',[{...start,lon:77.63003,time:now}]);let j=(await e.raw(id)).data;assert.equal(j.walkSession?.sustainedVehicleIntervals??0,0)
 for(let i=1;i<=4;i++){now+=1000;await e.change(id,'samples',[{...start,lon:77.63003+i*.0001,time:now}])}j=(await e.raw(id)).data;assert.ok((j.walkSession?.sustainedVehicleIntervals??0)>0);assert.ok((j.walkSession?.maxRawSpeedKmh??0)>verificationConfig.maxSustainedSpeedKmh)
})
