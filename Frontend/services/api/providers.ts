import {balanced} from './roads'
import {GeoRoutesClient,CalculateRoutesCommand,type CalculateRoutesCommandInput} from '@aws-sdk/client-geo-routes'
import {venues,metres} from '../../packages/contracts/catalog'
import {Engine,write,fail} from './engine'
const endpoints=['https://api.open-meteo.com/v1/forecast?current=temperature_2m','https://air-quality-api.open-meteo.com/v1/air-quality?current=us_aqi']
// Route providers return durations optimized for their routing model, which can
// be wildly optimistic for a pedestrian walk. Keep the displayed and persisted
// ETA tied to route distance at a steady 4.8 km/h walking pace.
const walkingDurationSeconds=(distance:number)=>Math.round(distance/1.33)
export async function conditions(e:Engine,area:string){const v=venues.find(v=>v.area===area)??venues[0]
 if(e.space.startsWith('demo:'))return {temp:18,aqi:48,time:null,source:'Simulated winter conditions',stale:false}
 const row=await e.db.get('conditions',v.area),now=e.now()
 if(row&&row.data.fetched>now-900000)return row.data
 try{const [w,a]=await Promise.all(endpoints.map(async url=>{const r=await fetch(url+'&latitude='+v.lat+'&longitude='+v.lon+'&timeformat=unixtime',{signal:AbortSignal.timeout(3500)});if(!r.ok)throw Error();return (await r.json()).current}))
 const data={temp:w.temperature_2m,aqi:a.us_aqi,time:Math.min(w.time,a.time)*1000,fetched:now,source:'Open-Meteo · CAMS',stale:now-Math.min(w.time,a.time)*1000>7200000}
 await e.db.commit([write('conditions',v.area,row,data)]);return data
 }catch{return row?{...row.data,stale:true}:{temp:null,aqi:null,time:null,stale:true,source:'Conditions unavailable'}}}
export async function route(e:Engine,venue:string,from:{lat:number,lon:number},targetKm?:number,avoidSegment?:string,preferShortest=false){const v=venues.find(v=>v.id===venue)??(await e.db.get('catalog#venues',venue))?.data;if(!v)fail(404,'NOT_FOUND','Unknown venue.')
 const direct=metres(from,v),origin=[from.lon,from.lat],destination=[v.lon,v.lat]
 const useAwsRoutes=process.env.USE_AWS_ROUTES==='true'||!!process.env.AWS_LAMBDA_FUNCTION_NAME
 const simulated=e.space.startsWith('demo:')&&!useAwsRoutes

 async function calculate(via?:number[][]){
  const points=via?[origin,...via,destination]:[origin,destination]
  if(simulated){const distance=points.slice(1).reduce((sum,p,i)=>sum+metres({lon:p[0],lat:p[1]},{lon:points[i][0],lat:points[i][1]}),0);const result={distance,line:points,source:'Simulated route',durationSeconds:walkingDurationSeconds(distance),steps:[{instruction:'Head toward the restaurant',distance}]};console.log('[CalculateRoutes] simulated response',JSON.stringify(result));return result}
  const request:CalculateRoutesCommandInput={Origin:origin,Destination:destination,Waypoints:via?.map(Position=>({Position})),TravelMode:'Pedestrian',TravelStepType:'TurnByTurn',LegGeometryFormat:'Simple',LegAdditionalFeatures:['Summary']}

  const response=await new GeoRoutesClient({}).send(new CalculateRoutesCommand(request))

  const legs=response.Routes?.[0]?.Legs
  if(!legs?.length||legs.some(l=>!l.Geometry?.LineString||l.Geometry.LineString.length<2||l.PedestrianLegDetails?.Summary?.Overview?.Distance===undefined))throw Error('Missing walking route geometry')
  const line=legs.flatMap(l=>l.Geometry!.LineString!)
  const details=legs.map(l=>l.PedestrianLegDetails!);const steps=details.flatMap(d=>d.TravelSteps??[]).map(s=>({instruction:s.Instruction??'',distance:s.Distance??0,durationSeconds:s.Duration??0,type:s.Type,direction:s.TurnStepDetails?.SteeringDirection??s.KeepStepDetails?.SteeringDirection??s.RoundaboutExitStepDetails?.SteeringDirection}));
  const distance=legs.reduce((n,l)=>n+l.PedestrianLegDetails!.Summary!.Overview!.Distance!,0)
  return {distance,durationSeconds:walkingDurationSeconds(distance),line,steps,source:'Amazon Location pedestrian route'}
 }
 try{let best=await calculate();const target=(targetKm??0)*1000
  if(targetKm===undefined)return {...best,targetKm,meetsTarget:true}
  const routes=[best]
  {
   const cos=Math.cos(v.lat*Math.PI/180),dx=(v.lon-from.lon)*cos,dy=v.lat-from.lat,len=Math.hypot(dx,dy)
   const perpendicular=len?[-dy/len,dx/len]:[1,0]
   const midpoint=[(from.lon+v.lon)/2,(from.lat+v.lat)/2]
   // AWS routes waypoints in the order supplied. Try increasingly wide,
   // ordered diversions and compare routes that reach the coupon
   // distance. Coordinates are snapped to the pedestrian road network by AWS.
   const candidates:number[][][]=[]
   for(const scale of [1,1.35,1.7,2.1,2.6]){
    const offset=Math.max(100,Math.sqrt(Math.max(target**2-direct**2,0))/2)/111000*scale
    for(const side of [1,-1]){
     const a=[midpoint[0]+perpendicular[0]*offset*side/cos,midpoint[1]+perpendicular[1]*offset*side]
     candidates.push([a])
     const quarterOffset=offset*1.25
     const q1=[from.lon+(v.lon-from.lon)*.33+perpendicular[0]*quarterOffset*side/cos,from.lat+(v.lat-from.lat)*.33+perpendicular[1]*quarterOffset*side]
     const q2=[from.lon+(v.lon-from.lon)*.66+perpendicular[0]*quarterOffset*side/cos,from.lat+(v.lat-from.lat)*.66+perpendicular[1]*quarterOffset*side]
     candidates.push([q1,q2])
    }
   }
   for(let i=0;i<12;i+=4){
    const batch=await Promise.allSettled(candidates.slice(i,i+4).map(calculate))
    for(const result of batch)if(result.status==='fulfilled')routes.push(result.value)
    if(routes.filter(r=>r.distance>=target).length>=2)break
   }
  }
  const chosen=await balanced(e,routes,target,avoidSegment,preferShortest)
  const meetsTarget=chosen.distance>=target
  const reason=preferShortest?(meetsTarget?'Shortest qualifying route selected.':'No route meets the walking target; showing the longest available route.'):avoidSegment?(chosen.reason??'Route avoids the reported unsafe road segment.'):chosen.reason
  return {...chosen,targetKm,meetsTarget,reason}
 }catch(error){if(useAwsRoutes)console.warn('[CalculateRoutes] Amazon Location failed; using straight-line estimate.',error);return {distance:direct,line:[origin,destination],source:'Walking route unavailable; straight-line estimate',targetKm,meetsTarget:false,unavailable:true}}
}
