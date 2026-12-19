import {useState} from 'react'
import {Link} from 'react-router-dom'
import {api} from './client'
import './assistant.css'

type Coordinates={lat:number,lon:number}
type Recommendation={id:string,name:string,area:string,special:string,diet:string[],offer:string,requiredKm:number,walkingKm:number|null,newToYou:boolean,recommendedItems?:{id:string,name:string,calories?:number,proteinGrams?:number,isHot?:boolean}[]}

export function RestaurantAssistant(){
 const [text,setText]=useState(''),[messages,setMessages]=useState<any[]>([]),[history,setHistory]=useState<string[]>([]),[pendingSearch,setPendingSearch]=useState<string[]>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[from,setFrom]=useState<Coordinates>()
 async function continueSearch(queries:string[],location:Coordinates){
  setBusy(true);setError('')
  try{const result=await api('/assistant/recommendations',{messages:queries,from:location});setMessages(m=>[...m,{role:'assistant',...result}]);setPendingSearch(undefined)}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function locate(){
  setError('')
  try{
   const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:12000}))
   const location={lat:position.coords.latitude,lon:position.coords.longitude};setFrom(location)
   if(pendingSearch)await continueSearch(pendingSearch,location)
  }catch{setError('Location unavailable. Allow location access and try again.')}
 }
 async function send(){
  if(!text.trim()||busy)return
  const query=text.trim(),next=[...history,query].slice(-6);setBusy(true);setError('');setText('');setMessages(m=>[...m,{role:'user',text:query}])
  try{
   const result=await api('/assistant/recommendations',{messages:next,from});setHistory(next);setMessages(m=>[...m,{role:'assistant',...result}]);setPendingSearch(result.needsLocation?next:undefined)
  }catch(e){setError((e as Error).message);setText(query)}finally{setBusy(false)}
 }
 return <section className="restaurantAssistant">
  <header><div className="assistantTitle"><span className="assistantOrb">✦</span><div><small>BEYONDSTEPS AI · AMAZON BEDROCK</small><h2>Find your next walking reward</h2><p>Tell me what you’re craving and I’ll match it to dishes, a walk, a reward, and a restaurant.</p></div></div><button className="locationButton" type="button" onClick={()=>void locate()}><span>⌖</span>{from?'Location updated':'Use my location'}</button></header>
  <div className="assistantMessages" aria-live="polite">
   {messages.length===0&&<div className="assistantEmpty"><span className="emptyIcon">☼</span><strong>What sounds good today?</strong><p>Try “hot food under 500 calories or high protein near me” or “a coffee spot with a 1 km reward.”</p></div>}
   {messages.map((m,i)=><div key={i} className={'chatMessage '+m.role}>
    <div className="messageBubble"><span className="messageLabel">{m.role==='user'?'You':'BeyondSteps'}</span><p>{m.text??m.message}</p>{m.healthyNote&&<small>{m.healthyNote}</small>}{m.needsLocation&&<small>Use the location button above; I’ll search again automatically.</small>}</div>
    <div className="chatRestaurants">{m.restaurants?.map((r:Recommendation)=><Link key={r.id} to={'/venue/'+encodeURIComponent(r.id)}>
     <strong>{r.name} <span>→</span></strong><span>{r.area} · {r.special}</span><span>{r.diet.join(' · ')}</span>
     {!!r.recommendedItems?.length&&<div className="recommendedDishes"><b>Matching dishes</b>{r.recommendedItems.map(item=><span key={item.id}><strong>{item.name}</strong>{item.isHot?' · Served hot':''}{item.calories!=null?` · ${item.calories} kcal`:''}{item.proteinGrams!=null?` · ${item.proteinGrams} g protein`:''}</span>)}</div>}
     <b>{r.offer} · {r.requiredKm} km reward goal</b><span>{r.walkingKm===null?'Walking distance not confirmed':r.walkingKm+' km pedestrian route'}{r.newToYou?' · New to you':''}</span>
    </Link>)}</div>
   </div>)}
  </div>
  {error&&<p className="assistantError" role="alert">{error}</p>}
  <form onSubmit={e=>{e.preventDefault();void send()}}><input aria-label="Ask the restaurant assistant" maxLength={600} value={text} onChange={e=>setText(e.target.value)} placeholder="Ask for nearby hot food, calories, protein, cuisine, or distance…"/><button disabled={busy||!text.trim()}>{busy?'Finding…':'Send'} <span>↗</span></button></form>
 </section>
}
