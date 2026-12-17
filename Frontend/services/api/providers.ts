import {GeoRoutesClient,CalculateRoutesCommand} from '@aws-sdk/client-geo-routes'
import {venues,metres} from '../../packages/contracts/catalog'
import {Engine,write,fail} from './engine'
const endpoints=['https://api.open-meteo.com/v1/forecast?current=temperature_2m','https://air-quality-api.open-meteo.com/v1/air-quality?current=us_aqi']
export async function conditions(e:Engine,area:string){const v=venues.find(v=>v.area===area)??venues[0]
 if(e.space.startsWith('demo:'))return {temp:18,aqi:48,time:null,source:'Simulated winter conditions',stale:false}
 const row=await e.db.get('conditions',v.area),now=e.now()
 if(row&&row.data.fetched>now-900000)return row.data
 try{const [w,a]=await Promise.all(endpoints.map(async url=>{const r=await fetch(url+'&latitude='+v.lat+'&longitude='+v.lon+'&timeformat=unixtime',{signal:AbortSignal.timeout(3500)});if(!r.ok)throw Error();return (await r.json()).current}))
 const data={temp:w.temperature_2m,aqi:a.us_aqi,time:Math.min(w.time,a.time)*1000,fetched:now,source:'Open-Meteo · CAMS',stale:now-Math.min(w.time,a.time)*1000>7200000}
 await e.db.commit([write('conditions',v.area,row,data)]);return data
 }catch{return row?{...row.data,stale:true}:{temp:null,aqi:null,time:null,stale:true,source:'Conditions unavailable'}}}
export async function route(e:Engine,venue:string,from:{lat:number,lon:number},targetKm?:number){const v=venues.find(v=>v.id===venue)??(await e.db.get('catalog#venues',venue))?.data;if(!v)fail(404,'NOT_FOUND','Unknown venue.')
 const direct=metres(from,v),origin=[from.lon,from.lat],destination=[v.lon,v.lat]
 const simulated=e.space.startsWith('demo:')&&!process.env.AWS_LAMBDA_FUNCTION_NAME
 async function calculate(via?:number[]){
  const points=via?[origin,via,destination]:[origin,destination]
  if(simulated){const distance=points.slice(1).reduce((sum,p,i)=>sum+metres({lon:p[0],lat:p[1]},{lon:points[i][0],lat:points[i][1]}),0);return {distance,line:points,source:'Simulated route'}}
  const response=await new GeoRoutesClient({}).send(new CalculateRoutesCommand({Origin:origin,Destination:destination,Waypoints:via?[{Position:via}]:undefined,TravelMode:'Pedestrian',LegGeometryFormat:'Simple',LegAdditionalFeatures:['Summary']}))
  const legs=response.Routes?.[0]?.Legs
  if(!legs?.length||legs.some(l=>!l.Geometry?.LineString||l.Geometry.LineString.length<2||l.PedestrianLegDetails?.Summary?.Overview?.Distance===undefined))throw Error('Missing walking route geometry')
  const line=legs.flatMap(l=>l.Geometry!.LineString!)
  return {distance:legs.reduce((n,l)=>n+l.PedestrianLegDetails!.Summary!.Overview!.Distance!,0),line,source:'Amazon Location pedestrian route'}
 }
 try{let best=await calculate();const target=(targetKm??0)*1000
  if(target>best.distance){
   const cos=Math.cos(v.lat*Math.PI/180),dx=(v.lon-from.lon)*cos,dy=v.lat-from.lat,len=Math.hypot(dx,dy)
   const offset=Math.sqrt(Math.max(0,target**2-direct**2))/2/111000
   for(const scale of [1,1.4]){const via=[(v.lon+from.lon)/2+(len?-dy/len:1)*offset*scale/cos,(v.lat+from.lat)/2+(len?dx/len:0)*offset*scale]
    try{const detour=await calculate(via);if(detour.distance>best.distance)best=detour;if(best.distance>=target)break}catch{/* Keep the last available pedestrian route. */}
   }
  }
  return {...best,targetKm,meetsTarget:best.distance>=target}
 }catch{return {distance:direct,line:[origin,destination],source:'Walking route unavailable; straight-line estimate',targetKm,meetsTarget:false,unavailable:true}}
}
