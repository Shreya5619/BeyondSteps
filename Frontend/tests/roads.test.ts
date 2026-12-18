import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Engine} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
import {balanced,feedback,intelligence} from '../services/api/roads'
import {redeem} from '../services/api/merchant'

test('redeemed walks influence qualifying routes exactly once',async()=>{
  const db=new LocalStore(),e=new Engine(db,'demo:test','guest')
  const id=await e.reserve('ember-1km','walk',randomUUID())
  await e.change(id,'start',null)
  await e.change(id,'samples',[{lat:12.9704,lon:77.6404,time:e.now(),accuracy:5}])
  await e.change(id,'simulate',null)
  await e.change(id,'complete',null)
  const report={danger:true,section:0}
  await assert.rejects(feedback(e,id,report))
  const {token}=await e.token(id)
  await redeem(new Engine(db,e.space,'counter'),'ember',token,true)
  const routes=[999,1000,1020].map(distance=>({distance,steps:[],
    line:[[77.636,12.9704],[77.6404,distance===1000?12.9704:12.968],[77.645,12.9704]]}))
  const pick=async()=>(await balanced(e,routes,1000)).distance
  assert.equal(await pick(),1000)
  await assert.rejects(feedback(e,id,{...report,section:1}))
  await feedback(e,id,report)
  const snapshot=await intelligence(e)
  assert.equal(snapshot.contributors,1)
  assert.equal(snapshot.segments[0].quality,38)
  assert.equal(snapshot.segments[0].confidence,25)
  assert.deepEqual(snapshot.reports[0].issues,['danger'])
  const later=await intelligence(new Engine(db,e.space,'other',()=>e.now()+60*86400000))
  assert.ok(later.segments[0].confidence<25)
  assert.ok(later.segments[0].quality>38)
  await assert.rejects(feedback(e,id,report))
  assert.equal(await pick(),1020)
  const next=await e.reserve('ember-1km','walk',randomUUID())
  await e.change(next,'start',null)
  await e.change(next,'samples',[{lat:12.9704,lon:77.6404,time:e.now(),accuracy:5}])
  await e.change(next,'simulate',null)
  await e.change(next,'complete',null)
  await redeem(new Engine(db,e.space,'counter'),'ember',(await e.token(next)).token,true)
  await feedback(e,next,report)
  const repeated=await intelligence(e)
  assert.equal(repeated.reports.length,2)
  assert.equal(repeated.segments[0].confidence,25)
})
