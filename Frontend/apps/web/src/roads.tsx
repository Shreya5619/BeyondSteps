import {useEffect,useRef,useState} from 'react'
import maplibregl from 'maplibre-gl'
import {api,demo,room} from './client'
import {styleUrl} from './map'
import {venues} from '../../../packages/contracts/catalog'
import type {intelligence} from '../../../services/api/roads'
import './roads.css'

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
function Photo({id}:{id:string}){
 const [src,set]=useState('')
 return src?<img width="180" alt="Submitted road" src={src}/>:<button onClick={()=>api('/roads/photo?id='+id).then(r=>set(r.photo))}>View my photo</button>
}
const storage='roads:'+ (demo?room:'live')
export function Roads(){
 const [query,setQuery]=useState<Query>(()=>JSON.parse(sessionStorage.getItem('roadQuery')||'null')??{venue:venues[0].id,from:JSON.parse(sessionStorage.getItem('origin')||'null')??{lat:12.9674,lon:77.6372},targetKm:0})
 const [data,set]=useState<Snapshot>()
 const [venueList,setVenues]=useState<any[]>([...venues])
 const [locating,setLocating]=useState(false),[base,save]=useState<Snapshot|undefined>(()=>JSON.parse(sessionStorage.getItem(storage)||'null'))
 const [key,choose]=useState(''),[error,show]=useState(''),[mapError,showMapError]=useState(''),[busy,wait]=useState(false)
 const [selectedRoute,setSelectedRoute]=useState<number>()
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
 </div>
}
