import {useEffect,useState} from 'react'
import {Footprints,Sparkles} from 'lucide-react'

const encouragements=[
 'One step at a time. You’re making progress.',
 'Find your rhythm. Every little stretch counts.',
 'Walk at your own pace — this is your journey.',
 'Take in your surroundings. Enjoy the walk.',
 'Small steps add up to something worth celebrating.',
 'Keep it comfortable. A steady pace goes a long way.'
]

export function WalkProgress({distance,targetKm,state,simulated=false}:{distance:number;targetKm:number;state:string;simulated?:boolean}){
 const [messageIndex,setMessageIndex]=useState(0),[paused,setPaused]=useState(false)
 const walked=Number.isFinite(distance)?Math.max(0,distance):0
 const target=Number.isFinite(targetKm)?Math.max(0,targetKm*1000):0
 const percent=target>0?Math.min(100,Math.floor(walked/target*100)):0
 const remaining=Math.max(0,Math.ceil(target-walked)),active=state==='active'
 useEffect(()=>{
  if(!active||paused)return
  const timer=window.setInterval(()=>{if(!document.hidden)setMessageIndex(i=>(i+1)%encouragements.length)},7000)
  return()=>window.clearInterval(timer)
 },[active,paused])
 return <section className="walkProgress" aria-label="Journey distance progress">
  <div className="walkProgressHeading"><span><Footprints aria-hidden="true"/> YOUR WALK</span><strong>{percent}%</strong></div>
  <div className="walkProgressDistances">
   <div><strong>{(walked/1000).toFixed(2)} <small>km</small></strong><span>{simulated?'Simulated distance':'Verified walking distance'}</span></div>
   <div><strong>{(target/1000).toFixed(2)} <small>km</small></strong><span>Target distance</span></div>
  </div>
  <progress className="walkProgressBar" aria-label={simulated?'Simulated walking progress':'Verified walking progress'} aria-valuetext={`${Math.round(walked)} of ${Math.round(target)} metres, ${percent}%`} value={Math.min(walked,target)} max={target||1}/>
  <p className="walkProgressMilestone">{!active?'Your next steps start here.':remaining>0?`${remaining.toLocaleString()} m to your distance goal`:'Distance goal reached! Confirm arrival at the restaurant to unlock your reward.'}</p>
  <p className="walkProgressSource">{simulated?'Preview only — this distance was simulated, not recorded from GPS.':'Based on GPS distance accepted by the server, refreshed after each upload. Final journey verification happens at arrival.'}</p>
  {active&&<div className="walkEncouragement">
   <Sparkles aria-hidden="true"/>
   <p>{encouragements[messageIndex]}</p>
   <button type="button" onClick={()=>setPaused(p=>!p)} aria-pressed={paused}>{paused?'Resume messages':'Pause messages'}</button>
  </div>}
 </section>
}
