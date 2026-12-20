import {useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowRight, LoaderCircle, MapPin, Send, Sparkles} from 'lucide-react'
import {api} from './client'
import './assistant.css'

type Coordinates={lat:number,lon:number}
type Recommendation={id:string,name:string,area:string,special:string,diet:string[],offer:string,requiredKm:number,walkingKm:number|null,newToYou:boolean,recommendedItems?:{id:string,name:string,calories?:number,proteinGrams?:number,isHot?:boolean,nutritionEstimated?:boolean}[]}
const prompts=['Hot food under 500 calories','High protein food near me','A vegetarian dinner for my walk']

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
 return <section className="restaurantAssistant" aria-labelledby="assistant-heading">
  <header className="assistantHeader">
   <div className="assistantTitle"><span className="assistantOrb"><Sparkles aria-hidden="true"/></span><div><small className="assistantKicker">BEYONDSTEPS AI <span>·</span> AMAZON BEDROCK</small><h2 id="assistant-heading">Find your next walking reward</h2><p>Describe the food you want. Get nearby dishes, walking details, and a reward match.</p></div></div>
   <button className="locationButton" type="button" onClick={()=>void locate()}><MapPin aria-hidden="true"/>{from?'Location updated':'Use my location'}</button>
  </header>
  <div className="assistantMessages" aria-live="polite" aria-busy={busy}>
   {messages.length===0&&<div className="assistantEmpty"><span className="emptyIcon"><Sparkles aria-hidden="true"/></span><strong>What sounds good today?</strong><p>Ask for a dish, nutrition preference, cuisine, or walking distance.</p><div className="assistantPrompts">{prompts.map(prompt=><button key={prompt} type="button" onClick={()=>setText(prompt)}>{prompt}</button>)}</div></div>}
   {messages.map((m,i)=><article key={i} className={'chatMessage '+m.role}>
    <div className="messageBubble"><span className="messageLabel">{m.role==='user'?'You':'BeyondSteps'}</span><p>{m.text??m.message}</p>{m.healthyNote&&<small className="assistantNote">{m.healthyNote}</small>}{m.needsLocation&&<small className="assistantNote">Use the location button above; I’ll search again automatically.</small>}</div>
    {!!m.restaurants?.length&&<div className="chatRestaurants">{m.restaurants.map((r:Recommendation)=><Link key={r.id} to={'/venue/'+encodeURIComponent(r.id)} className="recommendationCard">
     <span className="recommendationMeta">{r.area}{r.newToYou?' · New to you':''}</span><strong className="recommendationName">{r.name}<ArrowRight aria-hidden="true"/></strong><span className="recommendationSpecial">{r.special}</span>
     <div className="recommendationTags">{r.diet.map(tag=><span key={tag}>{tag}</span>)}</div>
     {!!r.recommendedItems?.length&&<div className="recommendedDishes"><b>Matching dishes</b>{r.recommendedItems.map(item=><span key={item.id}><strong>{item.name}</strong>{item.isHot?' · Served hot':''}{item.calories!=null?` · ${item.calories} kcal`:''}{item.proteinGrams!=null?` · ${item.proteinGrams} g protein`:''}{item.nutritionEstimated?' · estimated':''}</span>)}</div>}
     <span className="recommendationOffer">{r.offer} <i>·</i> {r.requiredKm} km reward goal</span><span className="recommendationDistance">{r.walkingKm===null?'Walking distance not confirmed':r.walkingKm+' km pedestrian route'}</span>
    </Link>)}</div>}
   </article>)}
   {busy&&<div className="assistantSearching" role="status"><LoaderCircle aria-hidden="true"/>Finding dishes and nearby rewards…</div>}
  </div>
  {error&&<p className="assistantError" role="alert">{error}</p>}
  <form className="assistantForm" onSubmit={e=>{e.preventDefault();void send()}}><input aria-label="Ask the restaurant assistant" maxLength={600} value={text} onChange={e=>setText(e.target.value)} placeholder="Try: hot food under 500 calories near me"/><button disabled={busy||!text.trim()}>{busy?<><LoaderCircle className="assistantSpinner" aria-hidden="true"/>Searching</>:<>Ask <Send aria-hidden="true"/></>}</button></form>
  <p className="assistantDisclaimer">Nutrition figures marked estimated are prototype estimates. Confirm menu details with the restaurant.</p>
 </section>
}
