import {randomBytes,randomInt,createHash} from 'node:crypto'
import {z} from 'zod'
import type {Store} from './store'
import {Engine,fail,write,verificationConfig} from './engine'
import {metres} from '../../packages/contracts/catalog'

const digest=(value:string)=>createHash('sha256').update(value).digest('hex')
const pairInput=z.object({journeyId:z.string().uuid()})
const watchSamples=z.object({deviceId:z.string().min(8).max(100),samples:z.array(z.object({sampleId:z.string().min(8).max(100),sequenceNumber:z.number().int().positive(),latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),accuracyMeters:z.number().positive().max(100),timestamp:z.string().datetime({offset:true}),cumulativeDistanceMeters:z.number().nonnegative().max(100000),cumulativeSteps:z.number().int().nonnegative().max(1000000).optional()}).strict()).min(1).max(24)})
export async function createWatchPair(e:Engine,db:Store,input:unknown){const {journeyId}=pairInput.parse(input);await e.owned(journeyId);await e.expire(journeyId);const current=(await e.owned(journeyId)).data
 if(current.mode!=='walk'||!['reserved','active','available'].includes(current.state)||current.arrivedAt)fail(409,'JOURNEY_CLOSED','Only an active walking journey can be paired.')
 if(current.trackingSource==='SMARTWATCH')fail(409,'WATCH_ALREADY_ACTIVE','Disconnect the current smartwatch before pairing another.')
 const existingPairs=(await db.list('watch#pair')).filter(row=>row.data.journeyId===journeyId&&row.data.space===e.space&&!row.data.usedAt&&row.data.expires>e.now())
 for(let attempt=0;attempt<5;attempt++){const code=String(randomInt(0,1000000)).padStart(6,'0'),pk='watch#pair',old=await db.get(pk,digest(code));if(old&&old.data.expires>Date.now())continue
  const now=e.now(),record={codeHash:digest(code),journeyId,user:e.user,space:e.space,expires:now+300000,ttl:Math.ceil((now+300000)/1000),attempts:0}
  const changes=[...existingPairs.map(pair=>write(pair.pk,pair.sk,pair,{...pair.data,usedAt:now,cancelledAt:now})),write(pk,digest(code),old,record)]
  if(await db.commit(changes))return {code,expiresAt:now+300000,journeyId}
 }
 fail(503,'PAIRING_UNAVAILABLE','Could not create a pairing code. Please retry.')
}
export async function exchangeWatchCode(db:Store,codeValue:unknown,now=Date.now(),clientKey='shared'){
 const code=z.string().regex(/^\d{6}$/,'Pairing code must be six digits.').parse(codeValue),ratePk='watch#rate',rateKey='pair#'+digest(clientKey).slice(0,32),rate=await db.get(ratePk,rateKey),windowStart=rate?.data.windowStart??now
 if(rate&&now-windowStart<60000&&rate.data.count>=12)fail(429,'PAIR_RATE_LIMIT','Too many pairing attempts. Wait a minute and try again.')
 const nextRate={windowStart:now-windowStart>=60000?now:windowStart,count:now-windowStart>=60000?1:(rate?.data.count??0)+1,ttl:Math.ceil((now+120000)/1000)}
 if(!await db.commit([write(ratePk,rateKey,rate,nextRate)]))fail(429,'PAIR_RATE_LIMIT','Pairing is busy. Please wait and try again.')
 const pairKey=digest(code),pair=await db.get('watch#pair',pairKey)
 if(!pair||pair.data.expires<=now||pair.data.usedAt)fail(401,'PAIR_CODE_INVALID','This pairing code is invalid, expired, or already used.')
 const e=new Engine(db,pair.data.space,pair.data.user,()=>now),journey=await e.owned(pair.data.journeyId)
 if(journey.data.trackingSource==='SMARTWATCH'||journey.data.state==='cancelled'||journey.data.state==='expired'||journey.data.arrivedAt)fail(409,'WATCH_ALREADY_ACTIVE','This journey cannot accept another smartwatch session.')
 const token=randomBytes(32).toString('base64url'),tokenHash=digest(token),tokenPk='watch#token',pairUpdated={...pair.data,usedAt:now},tokenRecord={tokenHash,journeyId:journey.data.id,user:pair.data.user,space:pair.data.space,deviceId:randomBytes(12).toString('hex'),createdAt:now,expires:Math.min(journey.data.expires,now+8*60*60*1000),ttl:Math.ceil(Math.min(journey.data.expires,now+8*60*60*1000)/1000),lastSequence:0,sampleIds:[] as string[]}
 const pairChange=write('watch#pair',pairKey,pair,pairUpdated),tokenChange=write(tokenPk,tokenHash,undefined,tokenRecord),journeyChange=write(journey.pk,journey.sk,journey,{...journey.data,trackingSource:'SMARTWATCH',watchDeviceId:tokenRecord.deviceId,watchConnectedAt:now,watchLastSyncAt:undefined})
 if(!await db.commit([pairChange,tokenChange,journeyChange]))fail(409,'PAIR_CODE_USED','This code was already used or the journey changed. Generate a new code.')
 return {accessToken:token,tokenType:'Bearer',expiresAt:tokenRecord.expires,deviceId:tokenRecord.deviceId,journey:{id:journey.data.id,title:journey.data.title,targetKm:journey.data.targetKm,state:journey.data.state,distance:journey.data.distance,estimatedWalkingMinutes:journey.data.estimatedWalkingMinutes}}
}
export async function watchRequest(db:Store,method:string,path:string,authorization:string|undefined,body:unknown,clientKey='shared'){
 if(path==='/watch/pair'&&method==='POST')return exchangeWatchCode(db,z.object({code:z.string()}).parse(body).code,Date.now(),clientKey)
 const token=authorization?.match(/^Bearer ([A-Za-z0-9_-]{30,})$/)?.[1];if(!token)fail(401,'WATCH_AUTH_REQUIRED','A smartwatch journey token is required.')
 const hash=digest(token),record=await db.get('watch#token',hash),now=Date.now()
 if(!record)fail(401,'WATCH_TOKEN_EXPIRED','Smartwatch access has expired or was disconnected.')
 const e=new Engine(db,record.data.space,record.data.user),id=record.data.journeyId
 if(record.data.revokedAt||record.data.expires<=now){await e.expire(id);const journey=(await e.owned(id)).data;return {id,state:journey.state,arrivedAt:journey.arrivedAt,verificationStatus:journey.verification?.status,ended:true}}
 if(path==='/watch/status'&&method==='GET'){await e.expire(id);const journey=(await e.owned(id)).data;if(journey.arrivedAt||['cancelled','expired','used'].includes(journey.state))await revokeWatchTokens(db,e.space,id,now);const venue=await e.venue(journey.venue),destinationDistanceM=journey.last&&venue?Math.round(metres(journey.last,venue)):null,geofenceRadiusM=journey.last?Math.min(150,Math.max(verificationConfig.destinationBaseRadiusM,journey.last.accuracy*verificationConfig.destinationAccuracyFactor)):verificationConfig.destinationBaseRadiusM,freshFix=!!journey.last&&journey.last.time>=now-30000&&journey.last.time<=now+5000;return {id:journey.id,state:journey.state,arrivedAt:journey.arrivedAt,startedAt:journey.startedAt,distance:journey.distance,targetKm:journey.targetKm,trackingSource:journey.trackingSource,lastSyncAt:journey.watchLastSyncAt,steps:journey.watchSteps,orderStatus:journey.order?.status,expires:journey.expires,destinationDistanceM,arrivalEligible:freshFix&&!journey.arrivedAt&&(journey.verifiedDistance??journey.distance)>=journey.targetKm*1000&&destinationDistanceM!==null&&destinationDistanceM<=geofenceRadiusM}}
 if(path==='/watch/arrive'&&method==='POST'){const journey=await e.owned(id),venue=await e.venue(journey.data.venue),fix=journey.data.last,geofence=fix?Math.min(150,Math.max(verificationConfig.destinationBaseRadiusM,fix.accuracy*verificationConfig.destinationAccuracyFactor)):verificationConfig.destinationBaseRadiusM;if(!venue||!fix||fix.time<now-30000||fix.time>now+5000||fix.accuracy>100||metres(fix,venue)>geofence)fail(409,'ARRIVAL_NOT_READY','A fresh, accurate smartwatch fix inside the restaurant arrival area is required.');const completed=await e.change(id,'complete',{});await revokeWatchTokens(db,e.space,id,now);return {id,state:completed.state,arrivedAt:completed.arrivedAt,verification:completed.verification,ended:true}}
 if(path==='/watch/disconnect'&&method==='POST'){const journey=await e.owned(id),revoked={...record.data,revokedAt:now},updated={...journey.data,trackingSource:'PHONE',watchDisconnectedAt:now};if(!await db.commit([write('watch#token',hash,record,revoked),write(journey.pk,journey.sk,journey,updated)]))fail(409,'WATCH_BUSY','Journey changed while disconnecting. Retry.');return {ok:true,trackingSource:'PHONE'}}
 const match=path.match(/^\/watch\/journeys\/([0-9a-f-]+)\/samples$/i)
 if(match&&method==='POST'&&match[1]===id){const input=watchSamples.parse(body),journey=await e.owned(id);if(input.deviceId!==record.data.deviceId)fail(403,'WATCH_DEVICE','This token belongs to a different watch device.');if(journey.data.trackingSource!=='SMARTWATCH')fail(409,'TRACKING_SOURCE_CHANGED','This journey is no longer using smartwatch tracking.')
  let currentRecord=record.data,updatedJourney=journey.data,uploaded=0;const accepted=[] as {lat:number;lon:number;accuracy:number;time:number}[]
  for(const sample of input.samples.slice().sort((a,b)=>a.sequenceNumber-b.sequenceNumber)){if(currentRecord.sampleIds.includes(sample.sampleId)||sample.sequenceNumber<=currentRecord.lastSequence)continue
   const time=Date.parse(sample.timestamp);if(!Number.isFinite(time)||time>now+5000||time<Math.max(updatedJourney.startedAt??now-120000,now-7200000))continue
   accepted.push({lat:sample.latitude,lon:sample.longitude,accuracy:sample.accuracyMeters,time});currentRecord={...currentRecord,lastSequence:sample.sequenceNumber,sampleIds:[...currentRecord.sampleIds,sample.sampleId].slice(-512)};uploaded++;currentRecord.watchSteps=Math.max(currentRecord.watchSteps??0,sample.cumulativeSteps??0)
  }
  if(accepted.length)updatedJourney=await e.change(id,'samples',accepted,'SMARTWATCH')
  const latest=await e.owned(id);const result={...latest.data,watchSteps:Math.max(latest.data.watchSteps??0,currentRecord.watchSteps??0),watchLastSyncAt:uploaded?now:latest.data.watchLastSyncAt,trackingSource:'SMARTWATCH'};if(!await db.commit([write(latest.pk,latest.sk,latest,result),write('watch#token',hash,record,currentRecord)]))fail(409,'WATCH_SYNC_CONFLICT','Samples were received while another update completed. Retry this batch.');return {accepted:uploaded,state:result.state,distance:result.distance,targetKm:result.targetKm,lastSyncAt:result.watchLastSyncAt,steps:result.watchSteps}
 }
 fail(404,'WATCH_ENDPOINT','Unknown smartwatch endpoint.')
}
export async function disconnectWatch(e:Engine,db:Store,journeyId:string){const journey=await e.owned(journeyId),active=await db.list('watch#token'),matches=active.filter(row=>row.data.journeyId===journeyId&&row.data.space===e.space&&!row.data.revokedAt);const changes=matches.map(row=>write(row.pk,row.sk,row,{...row.data,revokedAt:e.now()}));changes.push(write(journey.pk,journey.sk,journey,{...journey.data,trackingSource:'PHONE',watchDisconnectedAt:e.now()}));if(!await db.commit(changes))fail(409,'WATCH_BUSY','Journey changed while disconnecting. Retry.');return {ok:true,trackingSource:'PHONE'}}
export async function cancelWatchPair(e:Engine,db:Store,journeyId:string){await e.owned(journeyId);const rows=await db.list('watch#pair'),matches=rows.filter(row=>row.data.journeyId===journeyId&&row.data.space===e.space&&!row.data.usedAt&&row.data.expires>e.now()),changes=matches.map(row=>write(row.pk,row.sk,row,{...row.data,usedAt:e.now(),cancelledAt:e.now()}));if(changes.length&&!await db.commit(changes))fail(409,'WATCH_BUSY','Pairing changed while switching tracking. Retry.');return {ok:true}}
export async function revokeWatchTokens(db:Store,space:string,journeyId:string,now=Date.now()){const rows=await db.list('watch#token'),changes=rows.filter(row=>row.data.journeyId===journeyId&&row.data.space===space&&!row.data.revokedAt).map(row=>write(row.pk,row.sk,row,{...row.data,revokedAt:now}));if(changes.length&&!await db.commit(changes))fail(409,'WATCH_BUSY','Could not revoke the smartwatch session. Retry.')}
