import {useEffect,useRef,useState} from 'react'
import maplibregl from 'maplibre-gl'
import {api,demo,room} from './client'
import {styleUrl} from './map'
import {venues} from '../../../packages/contracts/catalog'
import type {intelligence} from '../../../services/api/roads'
import './roads.css'
import {ProjectAssistant} from './project-assistant'

type Data=Awaited<ReturnType<typeof intelligence>>
type Part={key:string,line:number[][]}
type Option={geometry:string,index:number,parts:Part[],quality:number|null,coverage:number,distance:number,steps:number,score:number,selected:boolean}
type Snapshot=Data & {route:{source:string,alternatives?:Option[],reason?:string},query:Query}
type Query={venue:string,from:{lat:number,lon:number},targetKm:number}
const colors=['#8593a5','#dc4343','#daa20a','#159961']
const band=(q?:number)=>q==null?0:q<45?1:q<60?2:3
const labels=['Unrated','Poor','Moderate','Good']
const name=(i:number)=>'Route '+String.fromCharCode(65+i)
const stamp=(t:number)=>new Date(t).toLocaleString()
const count=(n:number,label:string)=>n+' '+label+(n===1?'':'s')
const short=(k:string)=>k.slice(0,8).toUpperCase()
function Heatmap({data,choose,selectedRoute,onRouteSelect,onError}:{data:Snapshot,choose:(s:string)=>void,selectedRoute:number,onRouteSelect:(i:number)=>void,onError:(message:string)=>void}){
 const div=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const options=data.route.alternatives??[]
  if(!options.length)return
  const bounds=new maplibregl.LngLatBounds()
  const features=options.slice().reverse().flatMap(o=>o.parts.flatMap(({key,line})=>{
    for(const pt of line)bounds.extend(pt as [number,number])
    return line.slice(1).map((pt,i)=>({type:'Feature' as const,geometry:{type:'LineString' as const,coordinates:[line[i],pt]},properties:{key,route:o.index,color:colors[band(data.segments.find(s=>s.key===key)?.quality)],quality:data.segments.find(s=>s.key===key)?.quality??null}}))
  }))
  if(!features.length)return
  let map:maplibregl.Map
  try{
   map=new maplibregl.Map({container:div.current!,style:styleUrl(),bounds,fitBoundsOptions:{padding:36,maxZoom:17},attributionControl:false,trackResize:true})
  }catch(error){
   onError(error instanceof Error?error.message:String(error))
   return
  }
  map.on('error',()=>onError('Amazon Location map failed to load. Verify the deployed map key, region, and permissions.'))
  map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right')
  map.addControl(new maplibregl.NavigationControl())
  map.on('style.load',()=>{
    if(map.getSource('sections'))return
    map.addSource('sections',{type:'geojson',data:{type:'FeatureCollection',features}})
    map.addLayer({id:'quality',type:'line',source:'sections',paint:{'line-color':['get','color'],'line-width':5,'line-opacity':0.88}})
    map.addLayer({id:'route-highlight',type:'line',source:'sections',filter:['==',['get','route'],selectedRoute],paint:{'line-color':'#13a65b','line-width':12,'line-opacity':1,'line-blur':0.3}})
    map.addLayer({id:'selected-quality',type:'line',source:'sections',filter:['==',['get','route'],selectedRoute],paint:{'line-color':['get','color'],'line-width':5,'line-opacity':1}})
  })
  map.on('click','quality',e=>{
   const feature=e.features?.[0]
   const selected=feature?.properties?.key
   const route=Number(feature?.properties?.route)
   if(Number.isFinite(route))onRouteSelect(route)
   if(typeof selected==='string')choose(selected)
  })
    map.on('mouseenter','quality',()=>map.getCanvas().style.cursor='pointer')
    map.on('mouseleave','quality',()=>map.getCanvas().style.cursor='')
  return ()=>map.remove()
 },[data,choose,onRouteSelect,selectedRoute])
 return <div ref={div} style={{height:360,borderRadius:16}}/>
}
function Counts({items}:{items:string[]}){
 const counts=new Map<string,number>()
 items.forEach(k=>counts.set(k,(counts.get(k)??0)+1))
 return <>{[...counts].sort((a,b)=>b[1]-a[1]).map(([k,n])=><div key={k}>{k} · {n} <meter value={n} max={items.length}/></div>)}{!items.length&&'No data yet'}</>
}
function RecordedMetrics({title,items}:{title:string,items:Array<[string,string|null|undefined]>}){
 const recorded=items.filter((item):item is [string,string]=>item[1]!==null&&item[1]!==undefined)
 if(!recorded.length)return null
 return <section className="pastMetricSection"><h4>{title}</h4><div className="pastMetricGrid">{recorded.map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div></section>
}
function Photo({id}:{id:string}){
 const [src,set]=useState('')
 return src?<img width="180" alt="Submitted road" src={src}/>:<button onClick={()=>api('/roads/photo?id='+id).then(r=>set(r.photo))}>View my photo</button>
}
function RouteTrace({route}:{route:any}){
 const mapContainer=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const planned=route.plannedRoute??[],recorded=route.walkSession?.track??[],submitted=route.userProvidedCoordinates??[],track=recorded.length?recorded.map((p:any)=>[p.lon,p.lat]):submitted.map((p:any)=>[p.lon,p.lat]);
  const points=[...planned,...track];if(points.length<2||!mapContainer.current)return;
  const bounds=new maplibregl.LngLatBounds();points.forEach(p=>bounds.extend(p as [number,number]));
  let map:maplibregl.Map;
  try{map=new maplibregl.Map({container:mapContainer.current,style:styleUrl(),bounds,fitBoundsOptions:{padding:40,maxZoom:17}})}catch{return}
  map.addControl(new maplibregl.NavigationControl());
  map.on('load',()=>{
    for(const [id,line,color] of [['planned',planned,'#477bd6'],['recorded',track,'#159961']] as const){
    if(line.length<2)continue;
    map.addSource(id,{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:line}}});
    map.addLayer({id,type:'line',source:id,paint:{'line-color':color,'line-width':id==='planned'?8:4,'line-opacity':.85}});
   }
  });
  return ()=>map.remove();
 },[route]);

 const track=route.walkSession?.track?.length?route.walkSession.track:route.userProvidedCoordinates??[],planned=route.plannedRoute??[]
 const points=[...planned,...track.map((p:any)=>[p.lon,p.lat])]
 if(points.length<2)return <p>No saved GPS route trail for this walk.</p>
 const xs=points.map((p:any)=>p[0]),ys=points.map((p:any)=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys)
 const xy=(p:number[])=>`${12+(p[0]-minX)/(maxX-minX||1)*276},${188-(p[1]-minY)/(maxY-minY||1)*176}`
 const plan=planned.map(xy).join(' ')
 return <div className="pastTrace"><div ref={mapContainer} style={{height:320,borderRadius:12}} aria-label="Street map with the submitted walk route trace"/><p>{route.userProvidedCoordinates?.length?'Green: coordinate sequence supplied by the walker. No timestamps or accuracy values were supplied.':'Blue: planned route · Green: recorded GPS track. Straight connections between samples are estimates.'}</p><svg viewBox="0 0 300 200" role="img" aria-label="Planned route and recorded walk route"><defs><pattern id="trace-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#dfe8e3" strokeWidth=".6"/></pattern></defs><rect width="300" height="200" fill="url(#trace-grid)"/><polyline points={plan} fill="none" stroke="#7791ad" strokeWidth="3" strokeDasharray="6 5"/>{track.slice(1).map((p:any,i:number)=>{const before=track[i],a=xy([before.lon,before.lat]).split(','),b=xy([p.lon,p.lat]).split(',');return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={route.userProvidedCoordinates?.length?'#159961':p.adherent===false?'#d84d43':p.adherent===true?'#159961':'#6b7d74'} strokeWidth="5" strokeLinecap="round"/>})}{track.length>0&&<><circle cx={xy([track[0].lon,track[0].lat]).split(',')[0]} cy={xy([track[0].lon,track[0].lat]).split(',')[1]} r="5" fill="#2371cf"/><circle cx={xy([track.at(-1).lon,track.at(-1).lat]).split(',')[0]} cy={xy([track.at(-1).lon,track.at(-1).lat]).split(',')[1]} r="6" fill="#d9584b"/></>}</svg><small><i className="legendActual"/> Recorded / submitted route <i className="legendOffRoute"/> Outside 120 m tolerance <i className="legendPlan"/> Planned route</small>{!track.length&&<p>This walk predates GPS trail storage; only the planned route is available.</p>}</div>
}
function PastRoutes(){
 const [routes,setRoutes]=useState<any[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(true),[selected,setSelected]=useState('')
 async function load(){setBusy(true);setError('');try{const data=await api<any[]>('/roads/past-routes');let evidence:any[]=[];if(!demo){try{evidence=await api<any[]>('/admin/route-evidence')}catch{/* Evidence is available only to signed-in administrators. */}}const combined=[...evidence,...data];setRoutes(combined);setSelected(current=>combined.some(r=>r.id===current)?current:combined[0]?.id??'')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{
  void load()
  const refresh=()=>{if(document.visibilityState==='visible')void load()}
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load()},30000)
  return ()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);window.clearInterval(timer)}
 },[])
 const route=routes.find(r=>r.id===selected)
 return <section className="pastRoutesPanel"><div className="pastRoutesTitle"><div><h2>Past routes</h2><p>Completed walk sessions and route images submitted by walkers.</p><small>GPS history · administrator-only route evidence</small></div><button type="button" disabled={busy} onClick={()=>void load()}>{busy?'Loading…':'Refresh routes'}</button></div>
  {error&&<p role="alert">Could not load past routes: {error}</p>}
  <div className="pastRouteKpis"><div><small>COMPLETED WALKS</small><strong>{routes.filter(r=>!r.evidenceOnly).length}</strong></div><div><small>VERIFIED</small><strong>{routes.filter(r=>!r.evidenceOnly&&r.verification?.status==='Verified').length}</strong></div></div>
  {!busy&&!routes.length&&!error&&<p className="slab">No completed walking sessions in this workspace yet. New completed walks will appear here.</p>}
  {!!routes.length&&<div className="pastRoutesLayout"><nav className="pastRouteList" aria-label="Completed walks and submitted route images">{routes.map(r=><button type="button" key={r.id} aria-pressed={selected===r.id} className={selected===r.id?'selectedPastRoute':''} onClick={()=>setSelected(r.id)}><strong>{r.title}</strong><span>{r.evidenceOnly?'Walker-submitted route image':stamp(r.completedAt)}</span><span>{r.evidenceOnly?`${(r.distance/1000).toFixed(2)} km recorded · route image`: `${(r.distance/1000).toFixed(2)} km · ${r.verification?.status??'No assessment'}`}</span></button>)}</nav>
   {route&&<article className="pastRouteDetail"><div className="pastRouteHeading"><div><small>{route.evidenceOnly?'WALK ROUTE EVIDENCE':'WALK '+route.id}</small><h3>{route.title}</h3><p>{route.venue}{route.evidenceOnly?' · Route image supplied by walker':` · ${stamp(route.completedAt)}${route.simulated?' · Simulated session':''}`}</p></div><span className="verificationPill">{route.evidenceOnly?'Route image':route.verification?.status??'No assessment'}</span></div>
    {route.evidenceOnly?<><section className="pastMetricSection"><h4>Walk route</h4><img className="pastRouteEvidenceImage" src={route.image} alt="Blue ideal route traced over the walker's map screenshot"/><RouteTrace route={route}/><p>{(route.distance/1000).toFixed(2)} km remains the distance recorded in the journey. The submitted coordinates show the route; timestamps and accuracy readings are unavailable.</p></section><RecordedMetrics title="Walker-reported speed" items={[["Average speed",route.userProvidedAverageSpeedKmh==null?null:`${route.userProvidedAverageSpeedKmh.toFixed(1)} km/h`],["Peak speed",route.userProvidedPeakSpeedKmh==null?null:`${route.userProvidedPeakSpeedKmh.toFixed(1)} km/h`]]}/>{route.userScore!=null&&<section className="verificationBreakdown"><div className="verificationBreakdownHead"><div><small>USER-SUPPLIED SCORE</small><h4>{route.userScore}/100</h4></div><span className="verificationPill">Not system-calculated</span></div>{(route.userScoreBreakdown??[]).map((item:any)=><div className="verificationBreakdownRow" key={item.label}><span>{item.label}</span><strong>{item.points}/{item.max}</strong><meter value={item.points} max={item.max}/></div>)}<p>Only the supplied components are listed. This score does not change the walk’s GPS verification status.</p></section>}</>:<>
    <div className="pastRouteFacts"><div><small>VERIFIED WALK</small><strong>{((route.distances?.verifiedWalkingM??route.distance)/1000).toFixed(2)} km</strong></div>{route.verification?.destinationVerified!=null&&<div><small>DESTINATION</small><strong>{route.verification.destinationVerified?'Verified':'Not verified'}</strong></div>}{route.verification?.score!=null&&!route.verification?.breakdown&&<div><small>CONFIDENCE</small><strong>{route.verification.score}/100</strong></div>}</div>
    {route.verification?.breakdown&&<section className="verificationBreakdown"><div className="verificationBreakdownHead"><div><small>WALKING VERIFICATION SCORE</small><h4>{route.verification.score}/100</h4></div><span className="verificationPill">{route.verification.status}</span></div>{route.verification.breakdown.map((item:any)=><div className="verificationBreakdownRow" key={item.label}><span>{item.label}</span><strong>{item.points}/{item.max}</strong><meter value={item.points} max={item.max}/></div>)}<p>Route adherence is diagnostic navigation context only; it is excluded from this score.</p></section>}
    <RecordedMetrics title="Recorded distance" items={[
      ['Raw GPS distance',route.distances?.rawGpsM==null?null:`${(route.distances.rawGpsM/1000).toFixed(3)} km`],['Filtered distance',route.distances?.filteredM==null?null:`${(route.distances.filteredM/1000).toFixed(3)} km`]
    ]}/>
    <RecordedMetrics title="Recorded speed metrics" items={[
      ['Average session speed',route.walkSession?.averageSpeedKmh==null?null:`${route.walkSession.averageSpeedKmh.toFixed(2)} km/h`],['Average walking speed',route.walkSession?.averageMovingSpeedKmh==null?null:`${route.walkSession.averageMovingSpeedKmh.toFixed(2)} km/h`],['Median walking interval speed',route.walkSession?.medianSpeedKmh==null?null:`${route.walkSession.medianSpeedKmh.toFixed(2)} km/h`],['Maximum raw speed',route.walkSession?.maxRawSpeedKmh==null?null:`${route.walkSession.maxRawSpeedKmh.toFixed(2)} km/h`],['Maximum sustained speed',route.walkSession?.maxSustainedSpeedKmh==null?null:`${route.walkSession.maxSustainedSpeedKmh.toFixed(2)} km/h`],['95th percentile speed',route.walkSession?.p95SpeedKmh==null?null:`${route.walkSession.p95SpeedKmh.toFixed(2)} km/h`]
    ]}/>
    <RecordedMetrics title="Recorded GPS quality" items={[
      ['Session duration',route.walkSession?.durationSeconds==null?null:`${Math.floor(route.walkSession.durationSeconds/60)} min ${Math.round(route.walkSession.durationSeconds%60)} sec`],['Moving time',route.walkSession?.movingSeconds==null?null:`${Math.floor(route.walkSession.movingSeconds/60)} min ${Math.round(route.walkSession.movingSeconds%60)} sec`],['Average GPS accuracy',route.walkSession?.averageAccuracyM==null?null:`±${route.walkSession.averageAccuracyM.toFixed(1)} m`],['Accurate fixes (≤35 m)',route.walkSession?.accurateFixes==null?null:String(route.walkSession.accurateFixes)],['Accepted fixes',route.walkSession?.acceptedFixes==null?null:String(route.walkSession.acceptedFixes)],['Received fixes',route.walkSession?.receivedFixes==null?null:String(route.walkSession.receivedFixes)],['Discarded fixes',route.walkSession?.discardedFixes==null?null:String(route.walkSession.discardedFixes)],['Implausible fixes',route.walkSession?.implausibleFixes==null?null:String(route.walkSession.implausibleFixes)],['Largest sampling gap',route.walkSession?.maxGapSeconds==null?null:`${route.walkSession.maxGapSeconds.toFixed(0)} sec`],['Reliable tracking coverage',route.walkSession?.coverageRatio==null?null:`${Math.round(route.walkSession.coverageRatio*100)}%`],['Stationary GPS drift',route.walkSession?.stationaryDriftM==null?null:`${route.walkSession.stationaryDriftM.toFixed(1)} m`],['High speed fixes',route.walkSession?.highSpeedFixes==null?null:String(route.walkSession.highSpeedFixes)],['Sustained vehicle intervals',route.walkSession?.sustainedVehicleIntervals==null?null:String(route.walkSession.sustainedVehicleIntervals)]
    ]}/>
    {!route.verification?.breakdown&&<RecordedMetrics title="Recorded verification signals" items={[
      ['GPS quality score',route.verification?.signals?.gpsQuality==null?null:`${Math.round(route.verification.signals.gpsQuality*100)}%`],['Speed consistency',route.verification?.signals?.speedConsistency==null?null:`${Math.round(route.verification.signals.speedConsistency*100)}%`],['Tracking continuity',route.verification?.signals?.continuity==null?null:`${Math.round(route.verification.signals.continuity*100)}%`],['Movement plausibility',route.verification?.signals?.movement==null?null:`${Math.round(route.verification.signals.movement*100)}%`],['Distance / duration consistency',route.verification?.signals?.distanceConsistency==null?null:`${Math.round(route.verification.signals.distanceConsistency*100)}%`]
    ]}/>}
    <RecordedMetrics title="Recorded destination and route details" items={[
      ['Destination proximity',route.verification?.signals?.destinationProximity==null?null:`${Math.round(route.verification.signals.destinationProximity*100)}%`],['Destination distance',route.verification?.destinationDistanceM==null?null:`${route.verification.destinationDistanceM} m`],['Geofence radius',route.verification?.geofenceRadiusM==null?null:`${route.verification.geofenceRadiusM} m`],['Route adherence (diagnostic)',route.verification?.signals?.routeAdherence==null?null:`${Math.round(route.verification.signals.routeAdherence*100)}%`],['Route checks',route.walkSession?.routeChecks==null?null:String(route.walkSession.routeChecks)],['Route matches',route.walkSession?.routeAdherentFixes==null?null:String(route.walkSession.routeAdherentFixes)]
    ]}/>
    {!!route.routeVersions?.length&&<section className="pastMetricSection"><h4>Recorded navigation route versions</h4><div className="pastRouteVersions">{route.routeVersions.map((version:any)=><div key={version.version}><strong>Version {version.version}</strong><span>{version.points} route points</span><time>{stamp(version.startedAt)}</time></div>)}</div></section>}
    <RouteTrace route={route}/>
    <p className="pastRouteDisclaimer">Confidence score excludes route adherence. Optional step counts and motion sensors are not integrated; unavailable sensors do not reduce this GPS-only score.</p>
    <section className="pastMetricSection"><h4>Verification findings</h4>{route.verification?.findings?.length>0?<ul>{route.verification.findings.map((finding:string,i:number)=><li key={i}>{finding}</li>)}</ul>:<p>No saved findings for this session.</p>}</section></>}
   </article>}
  </div>}
 </section>
}
const storage='roads:'+ (demo?room:'live')
export function Roads(){
 const [query,setQuery]=useState<Query>(()=>JSON.parse(sessionStorage.getItem('roadQuery')||'null')??{venue:venues[0].id,from:JSON.parse(sessionStorage.getItem('origin')||'null')??{lat:12.9674,lon:77.6372},targetKm:0})
 const [data,set]=useState<Snapshot>()
 const [venueList,setVenues]=useState<any[]>([...venues])
 const [locating,setLocating]=useState(false),[base,save]=useState<Snapshot|undefined>(()=>JSON.parse(sessionStorage.getItem(storage)||'null'))
 const [key,choose]=useState(''),[error,show]=useState(''),[mapError,showMapError]=useState(''),[busy,wait]=useState(false)
 const [selectedRoute,setSelectedRoute]=useState<number>()
 const [tab,setTab]=useState<'intelligence'|'past'|'copilot'>('intelligence')
 const evidenceRef=useRef<HTMLElement>(null)
 useEffect(()=>{void api<any[]>('/venues').then(v=>setVenues(v)).catch(()=>setVenues([...venues]))},[])
 async function useMyLocation(){setLocating(true);try{const p=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:12000}));setQuery({...query,from:{lat:p.coords.latitude,lon:p.coords.longitude}})}catch(e){show(e instanceof GeolocationPositionError?'Allow location access and try again.':String(e))}finally{setLocating(false)}}
 async function run(q:Query){
   wait(true);show('')
   try{
     const route=await api('/routes/preview',q),stats=await api('/roads')
     set({...stats,route,query:q});setSelectedRoute(undefined)
   }catch(e){show(String(e))}finally{wait(false)}
 }
 useEffect(()=>{void run(query)},[])
 useEffect(()=>{
   if(!data||busy)return
   let active=true
   const timer=setInterval(async()=>{
     if(document.hidden)return
     try{
       if(active)void run(data.query)
     }catch{if(active)show('Live update unavailable. Refresh to retry.')}
   },30000)
   return ()=>{active=false;clearInterval(timer)}
 },[data,busy])
 const options=data?.route.alternatives??[]
 const activeRoute=options.find(o=>o.index===selectedRoute)??options.find(o=>o.selected)
 const keys=[...new Set([...options.flatMap(o=>o.parts.map(p=>p.key)),...data?.segments.map(s=>s.key)??[]])]
 const active=keys.includes(key)?key:keys[0]
 const segment=data?.segments.find(s=>s.key===active)
 const reports=data?.reports.filter(r=>r.segment===active||active in r.events)??[]
 const same=base&&JSON.stringify(base.query)===JSON.stringify(data?.query)?base:undefined
 const winner=same?.route.alternatives?.[0]
 const comparable=winner&&options.length===same?.route.alternatives?.length&&options.every(o=>same?.route.alternatives?.some(b=>b.geometry===o.geometry))
 const previous=same?.segments.find(s=>s.key===active)
 useEffect(()=>{
   if(!active||!evidenceRef.current)return
   evidenceRef.current.scrollIntoView({behavior:'smooth',block:'nearest'})
 },[active])
 function baseline(){
  try{sessionStorage.setItem(storage,JSON.stringify(data));save(data)}catch{show('Browser storage is full. Export the comparison instead.')}
 }
 return <div className="roads">
 <h1>Road Intelligence</h1><p>Admin view of reported road hazards and community route scores. Customer feedback is collected during and after walks.</p>
 <div className="adminTabs" role="tablist" aria-label="Admin sections"><button type="button" role="tab" aria-selected={tab==='intelligence'} className={tab==='intelligence'?'activeAdminTab':''} onClick={()=>setTab('intelligence')}>Road Intelligence</button><button type="button" role="tab" aria-selected={tab==='past'} className={tab==='past'?'activeAdminTab':''} onClick={()=>setTab('past')}>Past Routes</button><button type="button" role="tab" aria-selected={tab==='copilot'} className={tab==='copilot'?'activeAdminTab':''} onClick={()=>setTab('copilot')}>Ask Project Copilot</button></div>
 {tab==='copilot'?<ProjectAssistant/>:tab==='past'?<PastRoutes/>:<>
 <p>{demo?'Demo room · shared test data':'Community reports'} · Checks for new reports every 30 seconds.</p>
 <form className="slab" onSubmit={e=>{e.preventDefault();void run(query)}}>
 <label>Destination<select value={query.venue} onChange={e=>setQuery({...query,venue:e.target.value})}>
 {venueList.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
 {!venueList.some(v=>v.id===query.venue)&&<option value={query.venue}>{query.venue}</option>}</select></label>
 <button type="button" onClick={useMyLocation} disabled={locating}>{locating?'Finding location?':'Use my location'}</button>
 {(['lat','lon'] as const).map(k=><label key={k}>Start {k}<input type="number" required step="any" value={query.from[k]} onChange={e=>setQuery({...query,from:{...query.from,[k]:+e.target.value}})}/></label>)}
 <label>Minimum km<input type="number" min="0" max="4" step="any" value={query.targetKm} onChange={e=>setQuery({...query,targetKm:+e.target.value})}/></label>
 <button className="warm" disabled={busy}>{busy?'Checking…':'Refresh routes & scores'}</button>
 {base&&<button type="button" disabled={busy} onClick={()=>{setQuery(base.query);void run(base.query)}}>Rerun baseline trip</button>}
 </form>
 {error&&<p role="alert">{error}</p>}
 {mapError&&<p role="alert">{mapError}</p>}
 {data&&<>
 <p>{data.route.source} · {stamp(data.now)} · {data.query.venue} from {data.query.from.lat}, {data.query.from.lon} · minimum {data.query.targetKm} km</p>
 <button onClick={baseline}>{base?'Replace baseline':'Save baseline in this tab'}</button> <a download="road-evidence.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({demo,before:base,after:data},null,2))}>Export evidence including trip coordinates</a>
 <h2>Road quality map</h2>
 {options.length?<Heatmap data={data} choose={choose} selectedRoute={activeRoute?.index??-1} onRouteSelect={setSelectedRoute} onError={showMapError}/>:<p>No qualifying routes available. Try a shorter minimum or another starting point.</p>}
 {options.length>0&&<div className="routeChoices" aria-label="Choose route">{options.map(o=><button type="button" key={o.index} aria-pressed={activeRoute?.index===o.index} className={activeRoute?.index===o.index?'activeRoute':''} onClick={()=>setSelectedRoute(o.index)}>{name(o.index)}{activeRoute?.index===o.index?' · Highlighted':''}</button>)}</div>}
 <p>{labels.map((l,i)=><span key={l}><b style={{color:colors[i]}}>●</b> {l}　</span>)}Routes use equal line widths. Each segment is coloured by its road quality score.</p>
 <p>Click a section to inspect its approximate 90 m GPS area. Nearby streets may share reports. GPS supports proximity only. Reports are unverified.</p>
 <section className="slab">
 <h2>Why this route?</h2>
 <p>{data.route.reason}</p>
 {same&&<p>Before · {stamp(same.now)} · {same.route.alternatives?.map(o=>name(o.index)+' '+(o.quality??'unrated')+(o.selected?' (selected)':'')).join(' · ')}. Letters follow provider order.</p>}
 {winner&&<h3>{!comparable?'Candidate paths changed. Feedback alone cannot explain a difference.':winner.geometry===options[0]?.geometry?'Selected path unchanged':'Selected path changed from '+name(winner.index)+' to '+name(options[0].index)}</h3>}
 {options.map(o=><div className="roadRow" key={o.index}><strong>{name(o.index)} {o.selected?'· Selected':'· Alternative'}</strong> {Math.round(o.distance)} m · Quality {o.quality==null?'unknown':o.quality+'/100'} · {o.coverage}% rated · {count(o.steps,'step')} · Rank score {o.score.toFixed(3)}</div>)}
 <p>Highest score wins. We average ratings by distance, add 40% of the worst negative rating, then subtract proportional extra distance and 0.002 per navigation step. Unknown areas count as neutral.</p>
 </section>
 <div className="roadGrid"><section className="slab" ref={evidenceRef}>
 <h2>Segment evidence</h2>
 <h3>Click on a road in the map to view analytics</h3>
 <select aria-label="Segment" value={active??''} onChange={e=>choose(e.target.value)}>{keys.map(k=><option key={k} value={k}>{short(k)} · {data.segments.find(s=>s.key===k)?.quality??'Unrated'} {options.filter(o=>o.parts.some(p=>p.key===k)).map(o=>name(o.index)).join(', ')}</option>)}</select>
 <h3>{segment?segment.quality+'/100':'Unrated'} ? Route rating {segment?.routeQuality??50}/100 {same&&' · Before '+(previous?.quality??'unrated')}</h3>
 <p>{count(reports.length,'report')} · {reports.filter(r=>r.signal>0).length} positive · {reports.filter(r=>r.signal<0).length} negative</p>
 <p>{count(segment?.contributors??0,'contributor')} · {segment?.confidence??0}% confidence · Latest {segment?stamp(segment.at):'—'}</p>
 <p>Latest vote per account, half weight after 60 days. Whole walks across several areas count for ¼. Confidence compares effective votes with three neutral votes.</p>
 <h3>Score history</h3>
 {reports.map((r,i)=><div className="roadRow" key={i}>{stamp(r.at)} · {r.segmentIssue||r.issues.join(', ')||'Route rating'} · {r.events[active]}/100 <meter value={r.events[active]} max="100"/>{r.photo&&<Photo id={r.photo}/>}</div>)}
 </section><section className="slab">
 <h2>Community feedback</h2>
 <h3>{count(data.reports.length,'report')} · {count(data.contributors,'known contributor')}</h3>
 {same&&<p>Baseline · {count(same.reports.length,'report')} · {count(same.contributors,'contributor')}</p>}
 <h3>Area scores</h3><Counts items={keys.map(k=>labels[band(data.segments.find(s=>s.key===k)?.quality)])}/>
 <h3>Reported problems</h3><Counts items={data.reports.flatMap(r=>r.issues)}/>
 <h3>Reports by day</h3>{[...new Set(data.reports.map(r=>new Date(r.at).toLocaleDateString()))].map(day=><div key={day}>{day} · {data.reports.filter(r=>new Date(r.at).toLocaleDateString()===day).length}</div>)}
 </section></div></>}
 </>}
 </div>
}
