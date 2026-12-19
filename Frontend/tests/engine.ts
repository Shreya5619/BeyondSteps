import test from 'node:test'
import assert from 'node:assert/strict'
import {Engine,journeyValidityMinutes} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
test('one final slot, idempotent retries and exactly-once stock release',async()=>{
 const db=new LocalStore();let now=Date.now();const a=new Engine(db,'test','ada',()=>now),b=new Engine(db,'test','ben',()=>now)
 const {data}=await a.offer('ember-1km');await db.commit([{pk:a.key('offers'),sk:'ember-1km',before:0,data:{...data,remaining:1}}])
 const result=await Promise.allSettled([a.reserve('ember-1km','walk','a'),b.reserve('ember-1km','walk','b')]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1)
 const [winner,loser,key]=result[0].status==='fulfilled'?[a,b,'a'] as const:[b,a,'b'] as const
 const id=await winner.reserve('ember-1km','walk',key);await assert.rejects(loser.owned(id));now+=7200001
 await Promise.all([winner.expire(id),winner.expire(id)]);assert.equal((await a.offer('ember-1km')).data.remaining,1)
})
test('consented samples, uncertain arrival, token rotation and privacy deletion',async()=>{
 const a=new Engine(new LocalStore(),'demo','visitor');const id=await a.reserve('ember-1km','walk','a');await a.change(id,'start',null)
 await assert.rejects(a.change(id,'complete',null));await a.change(id,'samples',[{lat:12.9717,lon:77.6412,time:Date.now(),accuracy:10}])
 await assert.rejects(a.change(id,'complete',null));await a.change(id,'complete','counter');const first=await a.token(id),second=await a.token(id);assert.notEqual(first.token,second.token);assert.equal((await a.raw(id)).data.last,undefined)
})
test('coupon validity snapshots, ETA window, cancellation retry and arrival redemption window',async()=>{
 const db=new LocalStore();let now=Date.UTC(2026,0,1),e=new Engine(db,'demo:lifecycle','walker',()=>now)
 const offer=(await e.offer('ember-1km')).data
 await db.commit([{pk:e.key('offers'),sk:offer.id,before:0,data:{...offer,validityDays:14}}])
 const id=await e.reserve('ember-1km','walk','purchase'),purchased=(await e.raw(id)).data
 assert.equal(purchased.purchaseExpiresAt,now+14*86400000)
 assert.equal(journeyValidityMinutes(10),60);assert.equal(journeyValidityMinutes(25),80);assert.equal(journeyValidityMinutes(45),120)
 now+=1000;await e.change(id,'start',{estimatedWalkingMinutes:25,plannedDistance:2000})
 const started=(await e.raw(id)).data;assert.equal(started.journeyExpiresAt,now+80*60000);assert.equal(started.purchaseExpiresAt,purchased.purchaseExpiresAt)
 await e.release(id,'cancelled');assert.equal((await e.raw(id)).data.state,'reserved')
 now+=1000;await e.change(id,'retry',{});await e.change(id,'simulate',{})
 const arrived=(await e.raw(id)).data;assert.equal(arrived.redemptionExpiresAt,now+60*60000);assert.equal(arrived.expires,arrived.redemptionExpiresAt)
})
