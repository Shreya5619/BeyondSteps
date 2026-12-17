import test from 'node:test'
import assert from 'node:assert/strict'
import {Engine} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
test('one final slot, idempotent retries and exactly-once stock release',async()=>{
 const db=new LocalStore();let now=Date.now();const a=new Engine(db,'test','ada',()=>now),b=new Engine(db,'test','ben',()=>now)
 const {data}=await a.offer('ember');await db.commit([{pk:a.key('offers'),sk:'ember',before:0,data:{...data,remaining:1}}])
 const result=await Promise.allSettled([a.reserve('ember','walk','a'),b.reserve('ember','walk','b')]);assert.equal(result.filter(r=>r.status==='fulfilled').length,1)
 const [winner,loser,key]=result[0].status==='fulfilled'?[a,b,'a'] as const:[b,a,'b'] as const
 const id=await winner.reserve('ember','walk',key);await assert.rejects(loser.owned(id));now+=1800001
 await Promise.all([winner.expire(id),winner.expire(id)]);assert.equal((await a.offer('ember')).data.remaining,1)
})
test('consented samples, uncertain arrival, token rotation and privacy deletion',async()=>{
 const a=new Engine(new LocalStore(),'demo','visitor');const id=await a.reserve('ember','walk','a');await a.change(id,'start',null)
 await assert.rejects(a.change(id,'complete',null));await a.change(id,'samples',[{lat:12.9717,lon:77.6412,time:Date.now(),accuracy:10}])
 await a.change(id,'complete',null);const first=await a.token(id),second=await a.token(id);assert.notEqual(first.token,second.token);assert.equal((await a.raw(id)).data.last,undefined)
})
