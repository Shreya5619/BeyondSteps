import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {areaKey,hash,Engine,fail,write} from './engine'
import {metres} from '../../packages/contracts/catalog'

const rating=z.number().int().min(1).max(5).optional()
const schema=z.object({
  safety:rating,surface:rating,footpath:rating,lighting:rating,traffic:rating,
  potholes:z.boolean().optional(),danger:z.boolean().optional(),
  photo:z.string().max(110000).regex(/^data:image[/]jpeg;base64,[/]9j[A-Za-z0-9+/=]+$/).optional(),
  section:z.number().int().nonnegative().optional(),segment:z.string().max(128).optional(),issue:z.enum(['Insufficient lighting','Safety issue','Street dogs','Potholes','Broken footpath','Heavy traffic']).optional()
}).strict()
const weights={safety:3,surface:2,footpath:2,lighting:1,traffic:1}
type Profile={sum:number,count:number,at:number,routeSum?:number,routeCount?:number,routeAt?:number}
const decay=(p:Profile,now:number)=>2**(-Math.max(0,now-p.at)/(60*86400000))

export async function feedback(e:Engine,id:string,input:unknown,allowUnvisitedSegment=false){
  const {photo,...data}=schema.parse(input)
  const actor=hash(e.space+":"+e.user)
  let sum=0,total=0
  for(const key of Object.keys(weights) as (keyof typeof weights)[]){
    const value=data[key]
    if(value){sum+=(value-3)*weights[key]/2;total+=weights[key]}
  }
  if(!total&&!data.danger&&!data.potholes&&!data.issue)fail(422,'EMPTY','Choose a rating or report an issue.')
  const signal=data.issue||data.danger?-1:Math.max(-1,sum/Math.max(1,total)-(data.potholes?0.7:0))
  return e.atomic(async()=>{
    const row=await e.owned(id),j=row.data,at=e.now()
    if(!['active','used','available'].includes(j.state))fail(409,'UNVERIFIED_WALK','Road feedback requires an active or completed walking session.')
    if(!['active','used'].includes(j.state)&&!(j.state==='available'&&!j.arrivedAt&&!!data.issue)||j.state==='used'&&j.reviewed)fail(409,'REVIEW','Feedback is available during the walk or after redemption.')
    const keys=Object.keys(j.areas??{})
    if(data.section!==undefined&&!keys[data.section])fail(422,'SECTION','Unknown walking section.')
    if(data.segment&&!keys.includes(data.segment)&&!allowUnvisitedSegment)fail(422,'SEGMENT','This road segment was not recorded on the walk.')
    const selected=data.issue?(data.segment?[data.segment]:data.section===undefined?[]:[keys[data.section]]):(data.section===undefined?keys:[keys[data.section]])
    if(data.issue&&!selected.length&&!(allowUnvisitedSegment&&data.segment))fail(422,'GPS_REQUIRED','Select a road segment on the map before reporting it.')
    if(!selected.length&&j.state==='used'&&!j.simulated)fail(422,'GPS_REQUIRED','This walk has no recorded road areas for feedback.')
    const events:Record<string,number>={}
    const targetKeys=selected.length?selected:(data.segment?[data.segment]:[])
    const changes=await Promise.all(targetKeys.map(async key=>{
      const pk=e.key('roads'),old=await e.db.get(pk,key)
      const p:Profile=old?.data??{sum:0,count:0,at},factor=decay(p,at)
      // Spread imprecise reports lightly across the walk.
      const weight=data.issue?1:selected.length>1?0.25:1
      const votes={...old?.data.votes}
      const prior=votes[actor]
      const previous=prior?prior.weight*decay(prior,at):0
      const segmentOnly=!!data.issue||j.state==='active'
      const sum=p.sum*factor-(prior?.signal??0)*previous+(segmentOnly?signal*weight:0)
      const count=p.count*factor-previous+(segmentOnly?weight:0)
      const routeFactor=decay({sum:p.routeSum??0,count:p.routeCount??0,at:p.routeAt??at},at)
      const routeSum=(p.routeSum??0)*routeFactor+(segmentOnly?0:signal*weight)
      const routeCount=(p.routeCount??0)*routeFactor+(segmentOnly?0:weight)
      votes[actor]={...prior,signal:segmentOnly?signal:prior?.signal??0,weight:segmentOnly?weight:prior?.weight??0,routeSignal:segmentOnly?prior?.routeSignal??0:signal,routeWeight:segmentOnly?prior?.routeWeight??0:weight,at}
      events[key]=Math.round(50+50*sum/(3+count))
      return write(pk,key,old,{...p,sum,count,at,routeSum,routeCount,routeAt:at,votes})
    }))
    if(photo)changes.push(write(e.key('roadPhotos#'+actor),id,undefined,{photo}))
    changes.push(write(e.key('feedback'),id+'#'+randomUUID(),undefined,{data,at,sections:selected.length,events,actor,signal,photo:!!photo,kind:data.issue?'segment':'route'}),
      write(row.pk,id,row,j.state==='used'?{...j,reviewed:true,areas:undefined}:j))
    return [{ok:true},changes]
  })
}

function coverage(line:number[][]){
  const cells=new Map<string,number>(),parts:{key:string,line:number[][]}[]=[]
  for(let i=1;i<line.length;i++){
    const [x,y]=line[i-1],[u,v]=line[i]
    const length=metres({lat:y,lon:x},{lat:v,lon:u})
    const n=Math.min(500,Math.ceil(length/20))
    for(let k=0;k<n;k++){
      const t=(k+.5)/n,key=areaKey(y+(v-y)*t,x+(u-x)*t)
      const point=(i:number)=>[x+(u-x)*i/n,y+(v-y)*i/n]
      const last=parts.at(-1)
      if(last?.key===key)last.line.push(point(k+1))
      else parts.push({key,line:[point(k),point(k+1)]})
      cells.set(key,(cells.get(key)??0)+length/n)
    }
  }
  return {cells,parts}
}

export async function balanced<T extends {distance:number,line:number[][],steps:unknown[]}>(e:Engine,routes:T[],target:number,avoidSegment?:string,preferShortest=false){
  const eligible=routes.filter(r=>r.distance>=target&&(!avoidSegment||!coverage(r.line).cells.has(avoidSegment)))
  if(!eligible.length)return {...routes.slice().sort((a,b)=>b.distance-a.distance)[0],reason:avoidSegment?'No alternate route found; showing the available route.':'No candidate meets the remaining distance.'}
  const choices=eligible.map(route=>({route,...coverage(route.line)}))
  const scores=new Map<string,number>(),now=e.now()
  const keys=[...new Set(choices.flatMap(c=>[...c.cells.keys()]))].slice(0,320)
  for(let i=0;i<keys.length;i+=32)await Promise.all(keys.slice(i,i+32).map(async key=>{
    const p:Profile|undefined=(await e.db.get(e.key('roads'),key))?.data
    if(p){const factor=decay(p,now),routeFactor=decay({sum:p.routeSum??0,count:p.routeCount??0,at:p.routeAt??p.at},now);scores.set(key,p.sum*factor/(3+p.count*factor)+(p.routeSum??0)*routeFactor/(3+(p.routeCount??0)*routeFactor))}
  }))
  const shortest=Math.max(1,Math.min(...eligible.map(r=>r.distance)))
  const ranked=choices.map(({route,cells,parts},index)=>{
    let quality=0,worst=0,covered=0
    for(const [key,length] of cells){
      const score=scores.get(key)??0
      if(scores.has(key))covered+=length
      quality+=score*length/Math.max(1,route.distance)
      worst=Math.min(worst,score)
    }
    return {route,index,parts,coverage:Math.min(100,Math.round(100*covered/Math.max(1,route.distance))),quality:covered?Math.round(50+50*quality):null,score:quality+0.4*worst-(route.distance-shortest)/shortest-route.steps.length*.002}
  }).sort((a,b)=>preferShortest?a.route.distance-b.route.distance||b.score-a.score:b.score-a.score)
  const alternatives=ranked.map(({route,index,parts,coverage,quality,score},i)=>({
    index,geometry:hash(JSON.stringify(route.line)),parts,coverage,quality,score,distance:route.distance,steps:route.steps.length,selected:i===0
  }))
  const extra=Math.round(ranked[0].route.distance-shortest)
  return {...ranked[0].route,alternatives,reason:preferShortest?'Shortest qualifying route selected.':extra>0&&scores.size?'Road ratings and directions favour a walk '+extra+' m longer than the shortest qualifying route.':scores.size?'Balanced distance, turns and recent walker feedback.':'Based on distance and turns. No local ratings yet.'}
}

export async function intelligence(e:Engine){
  const now=e.now(),actor=hash(e.space+":"+e.user)
  const rows=await e.db.list(e.key('feedback'))
  const reports=rows.map(({sk,data:r})=>{
    const issues=Object.entries(r.data).filter(([k,v])=>k!=='section'&&(v===true||typeof v==='number'&&v<=2)).map(([k])=>k)
    return {at:r.at,issues,signal:r.signal,events:r.events??{},kind:r.kind??'route',segment:r.data.segment,segmentIssue:r.data.issue,photo:r.photo&&actor===r.actor?sk:undefined}
  }).sort((a,b)=>b.at-a.at)
  const segments=(await e.db.list(e.key('roads'))).map(({sk:key,data:p})=>{
    const mass=p.count*decay(p,now),routeMass=(p.routeCount??0)*decay({sum:0,count:0,at:p.routeAt??p.at},now)
    return {key,at:p.at,quality:Math.round(50+50*p.sum*decay(p,now)/(3+mass)),
      confidence:Math.round(100*mass/(3+mass)),routeQuality:Math.round(50+50*(p.routeSum??0)*decay({sum:0,count:0,at:p.routeAt??p.at},now)/(3+routeMass)),contributors:Object.keys(p.votes??{}).length}
  })
  return {now,reports,segments,contributors:new Set(rows.map(r=>r.data.actor).filter(Boolean)).size}
}

export async function pastRoutes(e:Engine){
 const rows=await e.db.list(e.key('journeys'))
 // `completedAt` is the durable completion signal. A journey can move from
 // available to used (or be cleaned up by another lifecycle transition) after
 // the walk is finished, so filtering on the current state can hide valid
 // historical analytics from administrators.
 const journeys=rows.map(({data:j})=>j).filter((j:any)=>j.mode==='walk'&&Number.isFinite(j.completedAt)&&!['cancelled','expired'].includes(j.state))
  .sort((a:any,b:any)=>b.completedAt-a.completedAt).slice(0,100)
 return Promise.all(journeys.map(async (j:any)=>{const venue=await e.venue(j.venue),s=j.walkSession??{},durationSeconds=s.startedAt&&(s.endedAt??j.completedAt)?Math.max(0,((s.endedAt??j.completedAt)-s.startedAt)/1000):undefined,reportedSpeeds=(s.track??[]).map((p:any)=>p.reportedSpeedKmh).filter((speed:any)=>Number.isFinite(speed)&&speed>0),movingSpeeds=(s.movingSpeeds??[]).filter((speed:any)=>Number.isFinite(speed)&&speed>0),observedWalkingSpeed=reportedSpeeds.length?reportedSpeeds.reduce((sum:number,speed:number)=>sum+speed,0)/reportedSpeeds.length:movingSpeeds.length?movingSpeeds.reduce((sum:number,speed:number)=>sum+speed,0)/movingSpeeds.length:undefined;return {
   id:j.id.slice(-8).toUpperCase(),completedAt:j.completedAt,arrivedAt:j.arrivedAt??null,title:venue?.name??j.venue,venue:venue?.name??j.venue,
   distance:j.distance,targetKm:j.targetKm,simulated:!!j.simulated,routeVersion:j.routeVersion??null,
   distances:{rawGpsM:j.rawDistance,filteredM:j.filteredDistance,verifiedWalkingM:j.verifiedDistance},
   routeVersions:(j.routeVersions??[]).map((version:any)=>({version:version.version,startedAt:version.startedAt,points:version.route?.length??0})),
   verification:j.verification?{...j.verification,signals:j.verification.signals??{}}:null,walkSession:j.walkSession?{
    startedAt:s.startedAt,endedAt:s.endedAt,durationSeconds,movingSeconds:s.movingSeconds,
    receivedFixes:s.receivedFixes,acceptedFixes:s.acceptedFixes,
    discardedFixes:s.discardedFixes,implausibleFixes:s.implausibleFixes,
    highSpeedFixes:s.highSpeedFixes,sustainedVehicleIntervals:s.sustainedVehicleIntervals,accurateFixes:s.accurateFixes,
    averageAccuracyM:s.acceptedFixes&&Number.isFinite(s.accuracyTotal)?s.accuracyTotal/s.acceptedFixes:null,
    maxGapSeconds:s.maxGapSeconds,coveredSeconds:s.coveredSeconds,coverageRatio:s.coverageRatio,stationaryDriftM:s.stationaryDriftM,
    averageSpeedKmh:s.averageSpeedKmh&&s.averageSpeedKmh>0?s.averageSpeedKmh:durationSeconds?(j.filteredDistance??j.verifiedDistance??j.distance)/durationSeconds*3.6:s.averageSpeedKmh,averageMovingSpeedKmh:s.averageMovingSpeedKmh&&s.averageMovingSpeedKmh>0?s.averageMovingSpeedKmh:observedWalkingSpeed,medianSpeedKmh:s.medianSpeedKmh,maxRawSpeedKmh:s.maxRawSpeedKmh,maxSustainedSpeedKmh:s.maxSustainedSpeedKmh,p95SpeedKmh:s.p95SpeedKmh,
    routeChecks:s.routeChecks,routeAdherentFixes:s.routeAdherentFixes,track:s.track??[]
   }:null,plannedRoute:j.plannedRoute??null
  }}))
}
