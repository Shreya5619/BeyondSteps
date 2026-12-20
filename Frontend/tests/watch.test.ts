import test from 'node:test'
import assert from 'node:assert/strict'
import {Engine} from '../services/api/engine'
import {LocalStore} from '../services/api/store'
import {createWatchPair,watchRequest} from '../services/api/watch'
import {dispatch} from '../services/api/http'

test('watch pairing is scoped, single use, and watch samples reuse server walking validation',async()=>{
 const db=new LocalStore();let clock=Date.now()-120000;const e=new Engine(db,'live:watch','walker',()=>clock),id=await e.reserve('ember-1km','walk','watch-reserve')
 await e.change(id,'start',{estimatedWalkingMinutes:20,plannedDistance:1200})
 const pairing=await createWatchPair(e,db,{journeyId:id}),paired=await watchRequest(db,'POST','/watch/pair',undefined,{code:pairing.code}) as any
 assert.equal(paired.journey.id,id);assert.ok(paired.accessToken);assert.equal((await e.owned(id)).data.trackingSource,'SMARTWATCH')
 await assert.rejects(watchRequest(db,'POST','/watch/pair',undefined,{code:pairing.code}),/invalid, expired, or already used|cannot accept another/i)
 clock=Date.now();const base=clock-60000,samples=[{sampleId:'watch-sample-001',sequenceNumber:1,latitude:12.97,longitude:77.63,accuracyMeters:8,timestamp:new Date(base).toISOString(),cumulativeDistanceMeters:99999,cumulativeSteps:10},{sampleId:'watch-sample-002',sequenceNumber:2,latitude:12.9705,longitude:77.63,accuracyMeters:8,timestamp:new Date(clock).toISOString(),cumulativeDistanceMeters:99999,cumulativeSteps:80}]
 await assert.rejects(watchRequest(db,'POST',`/watch/journeys/${id}/samples`,`Bearer ${paired.accessToken}`,{deviceId:'another-device',samples}),/different watch device/)
 const result=await watchRequest(db,'POST',`/watch/journeys/${id}/samples`,`Bearer ${paired.accessToken}`,{deviceId:paired.deviceId,samples}) as any
 assert.equal(result.accepted,2);assert.ok(result.distance<200,'client cumulative distance is not trusted');assert.equal(result.steps,80)
 const duplicate=await watchRequest(db,'POST',`/watch/journeys/${id}/samples`,`Bearer ${paired.accessToken}`,{deviceId:paired.deviceId,samples}) as any
 assert.equal(duplicate.accepted,0);assert.equal(duplicate.distance,result.distance)
 await assert.rejects(e.change(id,'samples',[{lat:12.971,lon:77.63,accuracy:8,time:base+1000}]),/currently recorded by its smartwatch/)
 await assert.rejects(watchRequest(db,'POST','/watch/arrive',`Bearer ${paired.accessToken}`,{}),/fresh, accurate smartwatch fix inside the restaurant arrival area/)
})

test('watch endpoints reject invalid codes, missing tokens and unauthorized devices',async()=>{
 const db=new LocalStore();await assert.rejects(watchRequest(db,'POST','/watch/pair',undefined,{code:'12'}),/six digits/)
 await assert.rejects(watchRequest(db,'GET','/watch/status',undefined,{}),/journey token is required/)
 const publicPair=await dispatch(db,{path:'/watch/pair',method:'POST',headers:{},body:JSON.stringify({code:'12'})});assert.equal(publicPair.statusCode,422,'watch route is reachable without Cognito and validates the code')
})
