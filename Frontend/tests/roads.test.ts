import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Engine} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
import {balanced,feedback,intelligence,pastRoutes} from '../services/api/roads'
import {redeem} from '../services/api/merchant'

test('redeemed walks influence qualifying routes exactly once',async()=>{
  const db=new LocalStore(),e=new Engine(db,'demo:test','guest')
  const id=await e.reserve('ember-1km','walk',randomUUID())
  await e.change(id,'start',null)
  await e.change(id,'samples',[{lat:12.9704,lon:77.6404,time:e.now(),accuracy:5}])
  await e.change(id,'simulate',null)
  await e.change(id,'complete',null)
  await e.token(id)
  await redeem(new Engine(db,e.space,'counter'),'ember',(await e.token(id)).token,true)
  const report={danger:true,section:0}
  await feedback(e,id,report)
  const routes=[999,1000,1020].map(distance=>({distance,steps:[],
    line:[[77.636,12.9704],[77.6404,distance===1000?12.9704:12.968],[77.645,12.9704]]}))
  const pick=async()=>(await balanced(e,routes,1000)).distance
  assert.equal(await pick(),1020)
  await assert.rejects(feedback(e,id,{...report,section:1}))
  await assert.rejects(feedback(e,id,report))
  await e.reserve('ember-1km','walk',randomUUID()) // another coupon can be reserved after redeeming the demo coupon
  const next=await e.reserve('ember-2km','counter',randomUUID())
  assert.ok(next)
  const repeated=await intelligence(e)
  assert.equal(repeated.reports.length,1)
  assert.equal(repeated.segments[0].confidence,0) // this simulated test track has no recorded road cells
})
test('admin past-route records expose the full verification metric set',async()=>{
 const e=new Engine(new LocalStore(),'demo:past-route-metrics','walker'),id=await e.reserve('ember-1km','walk',randomUUID())
 await e.change(id,'start',{plannedRoute:[[77.63,12.97],[77.64,12.971]],plannedDistance:1100});await e.change(id,'simulate',null);await e.change(id,'complete',null)
 const [record]=await pastRoutes(e);assert.ok(record);assert.ok(record.distances.rawGpsM>=0);assert.ok(record.distances.filteredM>=0);assert.ok(record.distances.verifiedWalkingM>=0)
 const session=record.walkSession!;for(const key of ['durationSeconds','movingSeconds','averageAccuracyM','acceptedFixes','discardedFixes','maxGapSeconds','coveredSeconds','coverageRatio','stationaryDriftM','averageMovingSpeedKmh','medianSpeedKmh','maxRawSpeedKmh','maxSustainedSpeedKmh','p95SpeedKmh','sustainedVehicleIntervals','routeChecks'])assert.ok(key in session,`past-route session includes ${key}`)
 assert.ok(record.verification.breakdown.length===5);assert.ok(Array.isArray(record.verification.findings));assert.ok(record.routeVersions.length>=1)
})
