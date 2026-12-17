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
export async function route(e:Engine,venue:string,from:{lat:number,lon:number},targetKm?:number){const v=venues.find(v=>v.id===venue);if(!v)fail(404,'NOT_FOUND','Unknown venue.')
 const preview=(distance:number,source:string,line:number[][])=>({distance,source,line,...(targetKm===undefined?{}:{targetKm,meetsTarget:distance>=targetKm*1000})})
 if(e.space.startsWith('demo:'))return preview(metres(from,v),'Straight-line preview',[[from.lon,from.lat],[v.lon,v.lat]])
 try{const r=await new GeoRoutesClient({}).send(new CalculateRoutesCommand({Origin:[from.lon,from.lat],Destination:[v.lon,v.lat],TravelMode:'Pedestrian',LegGeometryFormat:'Simple'}))
 const leg=r.Routes?.[0]?.Legs?.[0],distance=leg?.PedestrianLegDetails?.Summary?.Overview?.Distance;if(!leg?.Geometry?.LineString||typeof distance!=='number')throw Error();return preview(distance,'Amazon Location · HERE',leg.Geometry.LineString)
 }catch{return preview(metres(from,v),'Routing unavailable · straight-line preview',[[from.lon,from.lat],[v.lon,v.lat]])}}
