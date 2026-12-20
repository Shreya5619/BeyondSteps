import "./coupons.css";
import { Suspense, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import {
  ArrowRight,
  Footprints,
  Compass,
  MapPin,
  Sparkles,
  Ticket,
  Wallet as WalletIcon,
  Trash2,
} from "lucide-react";
import { venues, menuForVenue, metres, type VenueRecord } from "../../../packages/contracts/catalog";
import { api, auth, demo, useData, useAction } from "./client";
import { Atlas, Notice, locate, PreorderPicker } from "./discover";
import "./journey.css";
import {NotificationSettings,disableNotifications} from './notifications';
import {WalkProgress} from './walk-progress';
const couponTime = (time:number) => new Date(time).toLocaleString("en-IN",{
  day:"numeric",month:"short",hour:"numeric",minute:"2-digit"
});
const remainingTime = (deadline:number,now:number) => {
  const seconds=Math.max(0,Math.ceil((deadline-now)/1000));
  const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),rest=seconds%60;
  return `${hours}h ${String(minutes).padStart(2,'0')}m ${String(rest).padStart(2,'0')}s`;
};
const statusLabels:Record<string,string> = {reserved:"Ready to start",active:"Walking",available:"Ready to redeem",used:"Redeemed",expired:"Expired",cancelled:"Cancelled"};
function PreorderTotals({items,discountPercent=0}:{items:any[],discountPercent?:number}){
 const subtotal=items.reduce((sum,item)=>sum+item.price*item.quantity,0),savings=Math.round(subtotal*discountPercent)/100;
 return <div className="preorderTotals"><p>Menu subtotal · ₹{subtotal.toFixed(2)}</p>{discountPercent>0&&<p>Extra preorder discount ({discountPercent}%) · −₹{savings.toFixed(2)}</p>}<strong>Estimated total · ₹{(subtotal-savings).toFixed(2)}</strong></div>
}
function turnCue(instruction:string,type?:string,direction?:string){const text=(instruction+' '+(type??'')+' '+(direction??'')).toLowerCase();if(text.includes('u-turn')||text.includes('uturn'))return {icon:'↶',label:'Make a U-turn'};if(text.includes('left'))return {icon:'←',label:'Turn left'};if(text.includes('right'))return {icon:'→',label:'Turn right'};if(text.includes('arriv'))return {icon:'●',label:'Arrive'};if(text.includes('roundabout'))return {icon:'↻',label:'At the roundabout'};return {icon:'↑',label:'Straight ahead'}}
function nextRouteCue(route:any){const steps=route?.steps??[],turnIndex=steps.findIndex((step:any)=>{const label=turnCue(step.instruction??'',step.type,step.direction).label;return label==='Turn left'||label==='Turn right'||label==='Make a U-turn'});if(turnIndex>=0){const step=steps[turnIndex],cue=turnCue(step.instruction??'',step.type,step.direction),distance=steps.slice(0,turnIndex).reduce((sum:number,item:any)=>sum+(Number(item.distance)||0),0);return {...cue,distance:Math.round(distance||Number(step.distance)||0)}}
 const line=route?.line as number[][]|undefined;if(line&&line.length>2){const point=(p:number[])=>({lon:p[0],lat:p[1]}),segments=line.slice(1).map((p,i)=>metres(point(line[i]),point(p))),at=[0];for(const length of segments)at.push(at.at(-1)!+length);for(let i=1;i<line.length-1;i++){let before=i-1,after=i+1;while(before>0&&at[i]-at[before]<12)before--;while(after<line.length-1&&at[after]-at[i]<12)after++;if(at[i]-at[before]<5||at[after]-at[i]<5)continue;const incoming=bearingBetween(point(line[before]),point(line[i])),outgoing=bearingBetween(point(line[i]),point(line[after])),angle=((outgoing-incoming+540)%360)-180;if(Math.abs(angle)>=25&&at[i]>=5)return {icon:angle>0?'→':'←',label:angle>0?'Turn right':'Turn left',distance:Math.round(at[i])}}}
 if(route?.unavailable||!line||line.length<3)return {icon:'⌁',label:'Route directions unavailable',distance:0}
 return {icon:'↑',label:'Straight ahead',distance:Math.round(Number(route?.distance)||0)}}
function directionForHeading(degrees:number){return ["north","north-east","east","south-east","south","south-west","west","north-west"][Math.round(((degrees%360)+360)%360/45)%8]}
function bearingBetween(a:{lat:number;lon:number},b:{lat:number;lon:number}){const radians=Math.PI/180,lat1=a.lat*radians,lat2=b.lat*radians,dLon=(b.lon-a.lon)*radians,y=Math.sin(dLon)*Math.cos(lat2),x=Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(dLon);return (Math.atan2(y,x)/radians+360)%360}
export function Wallet() {
  const w = useData<any[]>("/wallet"),
    catalog = useData<VenueRecord[]>("/venues"),
    action=useAction(),
    [tab, setTab] = useState("Current");
  const past = tab === "Past";
  const entries = w.value?.filter(j=>["expired","used","cancelled"].includes(j.state)===past);
  return (
    <>
      <span className="eyebrow">
        <WalletIcon />
        YOUR COLLECTION
      </span>
      <h1>Reward <em>wallet</em></h1>
      <div className="chips">
        {["Current", "Past"].map((t) => (
          <button aria-pressed={tab === t} key={t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <Notice message={w.error||action.error} />
      {entries?.length === 0 && (
        <div className="slab">
          <Ticket />
          <h2>{past?"No past coupons yet":"Find your next walking reward"}</h2>
          <Link className="btn warm" to="/explore">
            Explore offers <ArrowRight />
          </Link>
        </div>
      )}
      <div className="walletGrid">
        {entries?.map(j=>(
          <div className="walletEntry" key={j.id}><Link className="walletPass" data-state={j.state}
            to={(["available","used"].includes(j.state)?"/reward/":"/journey/")+j.id}>
            <strong className="offerStamp">{j.deal}</strong>
            <div>
              <small className="passState">{j.state==='available'&&!j.arrivedAt?'Unlocked · reach restaurant':statusLabels[j.state]}</small>
              <h3>{catalog.value?.find(v=>v.id===j.venue)?.name ?? venues.find(v=>v.id===j.venue)?.name ?? j.venue}</h3>
              <span>{j.title}</span>
              <p><Footprints/> {j.targetKm} km walk</p>
              {['active','available'].includes(j.state)&&!j.arrivedAt && <progress aria-label="Walking progress" value={Math.min(j.distance,j.targetKm*1000)} max={j.targetKm*1000}/>}
              <small>{past?"Purchased "+couponTime(j.created):<>Purchased {couponTime(j.created)} · Valid until {couponTime(j.state==='active'?j.journeyExpiresAt??j.expires:j.state==='available'?j.expires:j.purchaseExpiresAt??j.expires)}</>}</small>
            </div>
            <ArrowRight/>
          </Link>{j.state==='available'&&!j.arrivedAt&&<Link className="textLink" to={'/journey/'+j.id}>Continue journey and view route <ArrowRight/></Link>}<button className="deleteCoupon" type="button" disabled={action.busy} aria-label={`Delete coupon for ${j.title}`} onClick={()=>{
            const cancelUnused=["reserved","active","available"].includes(j.state);
            if(!window.confirm(cancelUnused?"Delete this coupon? Its unused reservation will be cancelled and made available again.":"Delete this coupon from your wallet? Completed journey and restaurant records are retained."))return;
            void action.run(async()=>{await api(`/journeys/${j.id}/delete`,{});w.reload()});
          }}><Trash2 size={16}/> Delete</button></div>
        ))}
      </div>
      {!w.value && !w.error && <div className="skeleton" />}
    </>
  );
}
function distanceTo(line:number[][],point:{lat:number;lon:number}){
  return line.reduce((best,coord)=>Math.min(best,Math.hypot((coord[0]-point.lon)*85000,(coord[1]-point.lat)*111000)),Infinity)
}
function plannedRoutePayload(route:any){
  const line=route?.line as number[][]|undefined;
  const plannedRoute=line&&line.length>200?line.filter((_,i)=>i===0||i===line.length-1||i%(Math.ceil(line.length/198))===0):line;
  return {plannedRoute,plannedDistance:route?.distance};
}
type ReportSection={key:string;lat?:number;lon?:number}
function reportSegmentKey(part:{key:string;line:number[][]},sections:ReportSection[]){
  const located=sections.filter((s):s is ReportSection&{lat:number;lon:number}=>Number.isFinite(s.lat)&&Number.isFinite(s.lon))
  return located.sort((a,b)=>distanceTo(part.line,a)-distanceTo(part.line,b))[0]?.key??sections.at(-1)?.key??part.key
}
export function Journey() {
  const { id } = useParams(),
    path = "/journeys/" + id,
    d = useData(path),
    catalog = useData<VenueRecord[]>("/venues"),
    a = useAction(),
    nav = useNavigate(),
    lastReroute = useRef(0),
    sending = useRef(false),
    gpsQueue=useRef<any[]>([]),
    flushGps=useRef<()=>Promise<void>>(async()=>{}),
    lastBrowserFix=useRef<{lat:number;lon:number;time:number;accuracy:number}|null>(null),
    [routeError,setRouteError] = useState(""),
    [retry,retryRoute] = useState(0),
    [tick, setTick] = useState(Date.now()),
    [message, setMessage] = useState(""),
    [celebration,setCelebration]=useState(false),
    [route, setRoute] = useState<any>(),
    [position, setPosition] = useState<{ lat: number; lon: number }>(),
    [speedKmh,setSpeedKmh]=useState<number|null>(null),
    [heading, setHeading] = useState<number | null>(null),
    [orderQuantities, setOrderQuantities] = useState<Record<string, number>>({});
  const [selectedRoadSegment, setSelectedRoadSegment] = useState("");
  const [journeyTab, setJourneyTab] = useState<"progress"|"preorder"|"report"|"notifications">("progress");
  const [roadIssue, setRoadIssue] = useState("");
  const [roadReportMessage, setRoadReportMessage] = useState("");
  const [avoidSegment,setAvoidSegment]=useState("");
  const [preferShortest,setPreferShortest]=useState(false),
    [routeChoiceBusy,setRouteChoiceBusy]=useState(false),
    [routeChoiceMessage,setRouteChoiceMessage]=useState("");
  const [trackingMode,setTrackingMode]=useState<"PHONE"|"SMARTWATCH">("PHONE");
  const [watchPair,setWatchPair]=useState<{code:string;expiresAt:number}|null>(null);
  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => {
      clearInterval(timer);
    };
  }, [id]);
  const j = d.value,
    v =
      catalog.value?.find((v) => v.id === j?.venue) ??
      venues.find((v) => v.id === j?.venue);
  const hasReportArea=!!selectedRoadSegment;
  function selectRoadSegment(segment:string){setSelectedRoadSegment(segment);setRoadIssue(current=>current||'Safety issue')}
  async function chooseRoute(shortest:boolean){
    if(!v||!j||routeChoiceBusy)return;
    setRouteChoiceBusy(true);setRouteChoiceMessage("");
    try{
      const next=await api("/routes/preview",{venue:v.id,targetKm:Math.max(0,j.targetKm-j.distance/1000),from:origin,avoidSegment:shortest?undefined:avoidSegment,preferShortest:shortest});
      if(shortest&&!next.meetsTarget)throw Error("No qualifying shorter route is available right now.");
      if(shortest&&route?.distance&&next.distance>=route.distance-1)throw Error("The route service returned the same route; no shorter qualifying option was found.");
      if(j.state==="active"||j.state==="available"&&!j.arrivedAt)await api(path+"/navigation",{plannedRoute:next.line,plannedDistance:next.distance});
      setRoute(next);setPreferShortest(shortest);
      setRouteChoiceMessage(shortest?`Shortest qualifying route selected · ${(next.distance/1000).toFixed(2)} km.`:`Road rated route selected · ${(next.distance/1000).toFixed(2)} km.`);
    }catch(error){setRouteChoiceMessage((error as Error).message||"Could not update the route. Please try again.")}
    finally{setRouteChoiceBusy(false)}
  }
  useEffect(() => {
    if (!j?.order || !["reserved", "active", "available"].includes(j.state) || j.state === "available" && j.arrivedAt) return;
    const timer = setInterval(() => api(path).then(d.set).catch(e=>setMessage(e.message)), 10000);
    return () => clearInterval(timer);
  }, [j?.order, j?.state]);
  useEffect(()=>{if((j?.trackingSource!=="SMARTWATCH"&&trackingMode!=="SMARTWATCH")||!j||!['active','available'].includes(j.state)||j.arrivedAt)return;const timer=setInterval(()=>api(path).then(d.set).catch(()=>{}),5000);return()=>clearInterval(timer)},[path,j?.trackingSource,j?.state,j?.arrivedAt,trackingMode]);
  useEffect(() => {
    if (
      j &&
      ["reserved", "active", "available"].includes(j.state) &&
      tick >= j.expires
    )
      d.reload();
  }, [
    j?.expires,
    Math.floor(tick / 1000) >= Math.floor((j?.expires ?? Infinity) / 1000),
  ]);
  const [origin, setOrigin] = useState<{ lat: number; lon: number }>(() =>
    JSON.parse(
      sessionStorage.getItem("origin") ?? '{"lat":12.9674,"lon":77.6372}',
    ),
  );
  useEffect(() => {
    if (!v || j.mode !== "walk" || !["active", "reserved"].includes(j.state) && !(j.state === "available" && !j.arrivedAt))
      return;
    let active = true;
    setRouteError("");
      api("/routes/preview", { venue: v.id, targetKm: Math.max(0, j.targetKm - (j.distance / 1000)), from: origin, avoidSegment:preferShortest?undefined:avoidSegment, preferShortest })
      .then((r) => {
        if (active) setRoute(r);
      })
      .catch((e) => {
        if (active) setRouteError(e.message);
      });
    return () => {
      active = false;
    };
  }, [v?.id, j?.targetKm, j?.mode, origin, retry, avoidSegment,preferShortest]);
  async function start() {
    if(!j||!v)throw Error("Journey details are still loading.");
    if(trackingMode==="PHONE"&&!navigator.geolocation)throw Error("GPS is unavailable on this device.");
    const point=trackingMode==="PHONE"?await locate():origin;
    const currentRoute=await api("/routes/preview",{venue:v.id,targetKm:Math.max(0,j.targetKm-j.distance/1000),from:point,avoidSegment:preferShortest?undefined:avoidSegment,preferShortest});
    setOrigin(point);setRoute(currentRoute);
    const estimatedWalkingMinutes=currentRoute.durationSeconds?Math.max(1,Math.ceil(currentRoute.durationSeconds/60)):undefined;
    let started=await api(path+"/start",{...plannedRoutePayload(currentRoute),estimatedWalkingMinutes});
    let pendingPair:{code:string;expiresAt:number}|null=null;
    if(trackingMode==="SMARTWATCH"){
      try{pendingPair=await api<{code:string;expiresAt:number}>(path+"/watch/pair-code",{journeyId:j.id});setWatchPair(pendingPair);started=await api(path)}catch(error){setTrackingMode("PHONE");setMessage("Journey started with phone tracking. Watch pairing could not start: "+(error as Error).message)}
    }
    d.set(pendingPair?{...started,watchPairPending:true}:started);
  }
  async function disconnectWatch(){if(!j)return;d.set(await api(path+"/watch/disconnect",{}));setWatchPair(null);setTrackingMode("PHONE");setMessage("Switched to phone tracking. Keep this page open for browser GPS.")}
  async function pairActiveWatch(){if(!j)return;setTrackingMode("SMARTWATCH");try{setWatchPair(await api(path+"/watch/pair-code",{journeyId:j.id}));setMessage("Pair your Wear OS companion within five minutes. Phone GPS is paused while you pair.")}catch(error){setTrackingMode("PHONE");throw error}}
  async function cancelPendingWatchPair(){await api(path+"/watch/pair-cancel",{});setWatchPair(null);setTrackingMode("PHONE");setMessage("Phone tracking resumed. Keep this page open.")}
  async function simulateComplete(){
    if(!demo)throw Error("Journey simulation is only available in the demo workspace.");
    if(!j?.simulated)await api(path+"/simulate",plannedRoutePayload(route));
    d.set(await api(path+"/complete",{}));
    nav("/reward/"+id);
  }
  async function simulateArrival(){
    if(!j)throw Error("Journey details are still loading.");
    d.set(await api(path+"/simulate-arrival",{}));
    nav("/reward/"+id);
  }
  async function confirmRestaurantArrival(){
    let fix:any;
    if(!j?.simulated){
      if(!navigator.geolocation)throw Error("Location is needed to confirm you reached the restaurant.");
      fix=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,time:Date.now()}),e=>reject(Error(e.message||"Could not get your location.")),{enableHighAccuracy:true,timeout:12000,maximumAge:0}));
    }
    d.set(await api(path+"/complete",fix??{}));
  }
  useEffect(() => {
    if (!(j?.state === "active" || j?.state === "available" && !j.arrivedAt) || j.simulated || j.trackingSource==="SMARTWATCH"||trackingMode==="SMARTWATCH") return;
    if (!navigator.geolocation) {
      setMessage("GPS is unavailable on this device.");
      return;
    }
    let live = true;
    lastReroute.current = 0;
    lastBrowserFix.current=null;
    setMessage("Waiting for GPS…");
    const flush=async()=>{
      if(sending.current)return;
      sending.current=true;
      try{
        while(gpsQueue.current.length){
          const batch=gpsQueue.current.slice(0,24);
          const updated=await api(path+"/samples",{samples:batch});
          gpsQueue.current.splice(0,batch.length);
          if(live){if(j?.state==='active'&&updated.state==='available')setCelebration(true);d.set(updated);setMessage(updated.state==='available'?"Coupon unlocked! Find it in Coupons. Keep going to the restaurant or take another way there before the deadline.":"GPS synced ? uploads every 30 seconds");}
        }
      }finally{sending.current=false;}
    };
    flushGps.current=flush;
    const timer=setInterval(()=>{void flush().catch(e=>setMessage("GPS upload pending: "+e.message));},30000);
    const sendFix = (p: GeolocationPosition) => {
      if(!live)return;
      const fix={lat:p.coords.latitude,lon:p.coords.longitude,time:Math.round(p.timestamp),accuracy:p.coords.accuracy,speed:p.coords.speed!==null&&p.coords.speed>=0?p.coords.speed:undefined};
      setPosition(fix);
      const gpsHeading=p.coords.heading;
      if(gpsHeading!==null&&Number.isFinite(gpsHeading)&&gpsHeading>=0)setHeading(gpsHeading);
      const prior=lastBrowserFix.current;
      if(prior&&fix.time-prior.time<5000)return;
      if((gpsHeading===null||gpsHeading<0)&&prior&&prior.accuracy<=50&&fix.accuracy<=50&&metres(fix,prior)>=4)setHeading(bearingBetween(prior,fix));
      lastBrowserFix.current=fix;
      const dt=prior?(fix.time-prior.time)/1000:0;
      const speed=fix.speed??(prior&&dt>0&&dt<=60?metres(fix,prior)/dt:null);
      setSpeedKmh(speed===null?null:Math.round(speed*36)/10);
      if(j?.state==='active'||j?.state==='available'&&!j.arrivedAt)gpsQueue.current.push(fix);
      if(Date.now()-lastReroute.current>30000){lastReroute.current=Date.now();setOrigin(fix);}
    };
    const watch = navigator.geolocation.watchPosition(sendFix,
      error => setMessage(error.code === 1 ? "Allow location in browser settings and reload." : "Waiting for GPS…"),
      {enableHighAccuracy:true, timeout:12000, maximumAge:0});
    return () => {
      live = false;
      clearInterval(timer);
      void flush().catch(()=>{});
      navigator.geolocation.clearWatch(watch);
    };
  }, [path,j?.state,j?.simulated,j?.trackingSource,trackingMode]);
  return (
    <>
      {celebration&&<div className="arrivalCelebration" role="dialog" aria-modal="true" aria-labelledby="quota-celebration-title"><div className="arrivalCelebrationCard"><span aria-hidden="true">🎉</span><h2 id="quota-celebration-title">Walking goal complete!</h2><p>Your coupon is unlocked and saved in <Link to="/wallet" onClick={()=>setCelebration(false)}>Coupons</Link>.</p><p>Keep walking to the restaurant, or take another way there. Reach it before <strong>{couponTime(j?.journeyExpiresAt??j?.expires)}</strong> to use your coupon.</p><div className="actions"><Link className="btn warm" to={`/reward/${id}`} onClick={()=>setCelebration(false)}>View coupon</Link><button onClick={()=>setCelebration(false)}>Keep going</button></div></div></div>}
      <span className="eyebrow">
        <Footprints />
        YOUR JOURNEY
      </span>
      <h1>{v?.name ?? "Walking journey"}</h1>
      {j&&["active","available"].includes(j.state)&&<p className="couponCountdown" role="timer" aria-live="off">Coupon valid for <strong>{remainingTime(j.expires,tick)}</strong>{j.arrivedAt?" · redemption window":""}</p>}
      <nav className="journeyTabs" aria-label="Journey sections">
        {([["progress","Progress & map"],["preorder","Preorder"],["report","Report"],["notifications","Notifications"]] as const).map(([key,label])=><button key={key} type="button" className={journeyTab===key?"active":undefined} aria-current={journeyTab===key?"page":undefined} onClick={()=>setJourneyTab(key)}>{label}</button>)}
      </nav>
      <Notice message={d.error || a.error} />
      {journeyTab==="notifications"&&j&&['reserved','active','available'].includes(j.state)&&<NotificationSettings/>}
      {j && v && (
        <section className="slab">
          <span className="deal static">{j.state}</span>
          <h2>{j.title}</h2>
          {j.mode==="walk"&&["active","available"].includes(j.state)&&!j.arrivedAt&&<div className="journeyArrivalPrompt"><p>{j.state==="active"?<><strong>Arrival confirmation is available while your walk is being verified.</strong> {Math.max(0,Math.ceil(j.targetKm*1000-j.distance))} m walking goal remaining.</>:<><strong>Your coupon is unlocked.</strong> Keep this journey open for the route, preorder, road reports, and restaurant location sharing.</>}</p><button className="warm" type="button" disabled={a.busy||j.expires<=tick} onClick={()=>a.run(confirmRestaurantArrival)}>Reached the restaurant</button><button type="button" disabled={a.busy} onClick={()=>a.run(simulateArrival)}>Simulate arrival · testing</button></div>}
          <p>
            <MapPin /> {v.address} · {v.area}
          </p>
          {["reserved", "active"].includes(j.state) || j.state === "available" && !j.arrivedAt ? (
            <>
              {j.state === "reserved" && <>
                {j.mode==="walk"&&<section className="trackingMode" aria-label="Choose journey tracking"><h3>Choose how to track your walk</h3><label><input type="radio" name="tracking-mode" checked={trackingMode==="PHONE"} onChange={()=>setTrackingMode("PHONE")}/> Track with phone <small>Browser GPS · keep this tab visible</small></label><label className={!demo?"":"trackingDisabled"}><input type="radio" name="tracking-mode" disabled={demo} checked={trackingMode==="SMARTWATCH"} onChange={()=>setTrackingMode("SMARTWATCH")}/> Track with Wear OS smartwatch <small>{demo?"Available for signed-in journeys with the companion app installed":"Install the BeyondSteps Wear OS companion app; you can switch back to phone tracking anytime."}</small></label></section>}
                <h3>Walking route preview</h3>
                <p>{sessionStorage.getItem("origin") ? "From your last selected location" : "From the sample Indiranagar starting point"}. Distance tracking starts when you tap Start journey.</p>
              </>}
              {j.state === "active" && <div className="metrics">
                <div>
                  <small>ESTIMATED DISTANCE</small>
                  <strong>{Math.round(j.distance)} m</strong>
                  <small className="metric-source">GPS distance estimate</small>
                </div>
                <div>
                  <small>WALKING SPEED</small>
                  <strong>{speedKmh!==null?`${speedKmh.toFixed(1)} km/h`:'—'}</strong>
                  <small className="metric-source">current GPS estimate</small>
                </div>
                <div>
                  <small>GPS ACCURACY</small>
                  <strong>
                    {j.accuracy ? "±" + Math.round(j.accuracy) + " m" : "—"}
                  </strong>
                </div>
                <div>
                  <small>DISTANCE LEFT</small>
                    <strong>{Math.max(0, Math.round(j.targetKm * 1000 - j.distance))} m</strong>
                </div>
                <div>
                  <small>TIME SINCE RESERVATION</small>
                  <strong>
                    {Math.max(0, Math.floor((tick - j.created) / 60000))} min
                  </strong>
                </div>
              </div>}
              {route && (j.state === "active" || j.state === "available" && !j.arrivedAt) && (
                <>
                  <div className="navigation-banner" role="status">
                    {(()=>{const cue=nextRouteCue(route);return <><strong><b>{cue.icon}</b> {cue.label}</strong><span>{cue.distance?`${cue.distance} m to ${cue.label==='Straight ahead'?'destination':'turn'}`:'Follow the route'} · ETA {route.durationSeconds ? `${Math.max(1, Math.round(route.durationSeconds / 60))} min` : "updating"}</span></>})()}
                  </div>
                  {demo&&j.state==="active"&&j.mode==="walk"&&!j.simulated&&<button type="button" disabled={a.busy} onClick={()=>a.run(simulateComplete)}>Simulate completed journey</button>}
                  <div className="compass" aria-label="Walking direction"><Compass style={{transform:`rotate(${heading ?? 0}deg)`}} /> {heading === null ? "Walk a few metres to show direction" : `Walking ${directionForHeading(heading)} · ${Math.round(heading)}°`}</div>
                  {j.speedFlag && <p className="warning">High GPS speed estimate detected. Location speed can be inaccurate; please check that the route and distance look right.</p>}
                  <p>
                    {route.reason} {route.source} · {(route.distance / 1000).toFixed(2)} km
                    planned · {j.targetKm} km target{" "}
                    {route.meetsTarget ? "" : "Target route unavailable"}
                  </p>

                </>
              )}
              {routeError ? <p role="alert">{routeError} <button onClick={()=>retryRoute(n=>n+1)}>Retry route</button></p> : !route && <p>Finding a walking route…</p>}
              {journeyTab==="progress"&&j.mode==="walk"&&['reserved','active','available'].includes(j.state)&&<WalkProgress key={j.id} distance={j.distance} targetKm={j.targetKm} state={j.state==='available'?'active':j.state} simulated={j.simulated}/>}
              {(journeyTab==="progress"||journeyTab==="report")&&<Suspense fallback={<p>Loading map…</p>}>
                {journeyTab==="progress"&&<Link to="/roads" onClick={()=>sessionStorage.setItem("roadQuery",JSON.stringify({venue:v.id,from:origin,targetKm:Math.max(0,j.targetKm-j.distance/1000)}))}>Compare routes in Road Intelligence</Link>}
                <Atlas items={[v]} line={route?.line} position={j.state === "reserved" ? origin : position?{...position,heading}:undefined}
                  roadSegments={(route?.alternatives?.find((x:any)=>x.selected)?.parts ?? []).map((part:any)=>({
                    ...part,
                    reportKey:part.key,
                  }))}
                  selectedRoadSegment={selectedRoadSegment} onRoadSegmentSelect={selectRoadSegment}/>
              </Suspense>}
              {(j.state==="active"||j.state==="available"&&!j.arrivedAt)&&route?.reason?.includes("longer than the shortest qualifying route")&&!preferShortest&&<div className="routeChoice" role="status"><p>{route.reason} Amazon Location pedestrian route · {(route.distance/1000).toFixed(2)} km planned · {j.targetKm} km target</p><button type="button" disabled={routeChoiceBusy} onClick={()=>chooseRoute(true)}>{routeChoiceBusy?"Finding shortest route…":"Choose shortest qualifying route instead"}</button></div>}
              {(j.state==="active"||j.state==="available"&&!j.arrivedAt)&&avoidSegment&&!preferShortest&&<div className="routeChoice" role="status"><p>A road segment was reported unsafe. The current route avoids it and may be longer than the shortest route.</p><button type="button" disabled={routeChoiceBusy} onClick={()=>chooseRoute(true)}>{routeChoiceBusy?"Finding shortest route…":"Choose shortest qualifying route instead"}</button></div>}
              {(j.state==="active"||j.state==="available"&&!j.arrivedAt)&&preferShortest&&<div className="routeChoice" role="status"><p>{routeChoiceMessage||`Shortest qualifying route selected · ${(route?.distance/1000).toFixed(2)} km planned · ${j.targetKm} km target. This route may pass through the reported segment.`}</p><button type="button" disabled={routeChoiceBusy} onClick={()=>chooseRoute(false)}>{routeChoiceBusy?"Restoring route…":"Use road-rated route instead"}</button></div>}
              {routeChoiceMessage&&(!preferShortest||routeChoiceBusy)&&<p className="routeChoiceMessage" role="status">{routeChoiceMessage}</p>}
              {journeyTab === "report" && ["active","available"].includes(j.state) && !j.arrivedAt && j.mode === "walk" && <section className="slab">
                <h3>Report a road problem</h3>
                <p>Tap a highlighted road segment on the map, choose what you found, then submit. The report affects only that segment.</p>
                {!selectedRoadSegment ? <p role="status">Select a highlighted segment on the map.</p> : <p role="status">Selected road segment · {selectedRoadSegment.slice(0,10)}</p>}
                {demo&&<p className="demoReportHint">Demo mode · GPS verification is off. Select any route segment to report.</p>}
                <label>Problem<select value={roadIssue} onChange={e=>setRoadIssue(e.target.value)}>
                  <option value="">Choose a problem</option>
                  {['Insufficient lighting','Safety issue','Street dogs','Potholes','Broken footpath','Heavy traffic'].map(x=><option key={x}>{x}</option>)}
                </select></label>
                {!roadIssue&&<p role="status">Choose a problem to report.</p>}
                <button className="warm" disabled={a.busy||!selectedRoadSegment} onClick={()=>a.run(async()=>{
                  await api(path+"/feedback",{segment:selectedRoadSegment,issue:roadIssue||'Safety issue'});
                  setRoadReportMessage("Road problem reported. It will lower this segment’s score.");
                  const reportedSegment=selectedRoadSegment;
                  setAvoidSegment(reportedSegment);setPreferShortest(false);
                  setRoadIssue("");
                  setSelectedRoadSegment("");
                  const updatedRoute=await api("/routes/preview",{venue:v.id,targetKm:Math.max(0,j.targetKm-j.distance/1000),from:origin,avoidSegment:reportedSegment});
                  if(j.state==="active"||j.state==="available"&&!j.arrivedAt)await api(path+"/navigation",{plannedRoute:updatedRoute.line,plannedDistance:updatedRoute.distance});
                  setRoute(updatedRoute);
                  setRoadReportMessage(updatedRoute.reason?.includes("No alternate route")?"Road report saved. No alternate route is available, so the current route remains shown.":"Road report saved and route map updated to avoid the reported segment.");
                  d.reload();
                })}>{a.busy?"Submitting…":"Submit road report"}</button>
                {roadReportMessage&&<p role="status">{roadReportMessage}</p>}
                <Notice message={a.error}/>
              </section>}
              {j.state === "reserved" && <>
                {route && <p role="status">
                  {route.unavailable ? "Walking route unavailable. Straight-line estimate" : "Planned walk"} · {(route.distance/1000).toFixed(2)} km
                  {route.durationSeconds ? " · " + Math.ceil(route.durationSeconds/60) + " min" : ""} · {j.targetKm} km target
                  {!route.meetsTarget && " · Target route unavailable"}
                </p>}
                <div className="actions">
                  <button disabled={a.busy} onClick={()=>a.run(async()=>{
                    const point=await locate();
                    setRoute(undefined);
                    setOrigin(point);
                  })}>Preview from my location</button>
                    {demo&&<button type="button" disabled={a.busy} onClick={()=>a.run(simulateComplete)}>Simulate completed journey</button>}
                  <button className="warm" disabled={a.busy} onClick={()=>a.run(start)}>{trackingMode==="SMARTWATCH"?"Start & pair smartwatch":"Start journey with phone"}</button>
                </div>
              </>}
              {(j.trackingSource==="SMARTWATCH"||j.watchPairPending||watchPair)&&!j.arrivedAt&&<section className="watchTracking" aria-live="polite"><strong>⌚ {j.trackingSource==="SMARTWATCH"?j.watchLastSyncAt?"Smartwatch tracking active":"Smartwatch paired · start recording on watch":"Waiting for watch pairing"}</strong>{watchPair&&tick<watchPair.expiresAt&&<p>Open the Wear OS app and enter <b className="watchPairCode">{watchPair.code}</b>. Code expires in {Math.max(0,Math.ceil((watchPair.expiresAt-tick)/1000))} seconds.</p>}{j.trackingSource!=="SMARTWATCH"&&(!watchPair||tick>=watchPair.expiresAt)&&<button type="button" onClick={()=>a.run(async()=>setWatchPair(await api(path+"/watch/pair-code",{journeyId:j.id})))}>Generate pairing code</button>}<p>{j.trackingSource!=="SMARTWATCH"?"Your journey is ready. Pair the companion app and start the walk on your watch.":!j.watchLastSyncAt?"Start recording on the paired watch to begin syncing.":tick-j.watchLastSyncAt<60000?"Watch synchronized recently.":"Your watch has not synchronized recently. It may still be recording offline."} Progress updates from the server. {j.watchSteps!==undefined&&`Steps recorded: ${j.watchSteps.toLocaleString()}.`}</p>{j.trackingSource==="SMARTWATCH"?<button type="button" onClick={()=>a.run(disconnectWatch)}>Switch to phone tracking</button>:<button type="button" onClick={()=>a.run(cancelPendingWatchPair)}>Return to phone tracking</button>}</section>}
              {j.trackingSource==="PHONE"&&j.state==="active"&&!j.arrivedAt&&!demo&&!watchPair&&<p className="trackingSourceNote">Tracking with phone · keep this page open so browser GPS can record your walk. <button type="button" onClick={()=>a.run(pairActiveWatch)}>Pair a Wear OS watch</button></p>}
              {journeyTab === "preorder" && j.draft && <section className="slab">
                <h3>Saved preorder</h3>
                <p>Sent to the restaurant when you start walking.</p>
                {j.draft.map((item:any)=><p key={item.id}>{item.quantity} × {item.name} · ₹{item.price*item.quantity}</p>)}
                <PreorderTotals items={j.draft} discountPercent={j.preorderDiscountPercent??0}/>
              </section>}
              {journeyTab === "preorder" && j.order && (
                <section className="slab">
                  <h3>Preorder · {j.order.status === "Preparing" ? "Cooking started" : j.order.status === "Ready" ? "Cooking finished" : j.order.status}</h3>
                  <ul>{j.order.items.map((item: any) => <li key={item.id}>{item.name} × {item.quantity} · ₹{(item.price * item.quantity).toFixed(2)}</li>)}</ul>
                  <PreorderTotals items={j.order.items} discountPercent={j.preorderDiscountPercent??0}/>
                </section>
              )}
              {journeyTab === "preorder" && (!j.order || j.order.status==="Placed") && !j.arrivedAt && (
                <section className="menuList">
                  <h3>{j.order || j.draft ? "Add more items" : "Preorder dishes"}</h3>
                  <PreorderPicker menu={menuForVenue(v)} quantities={orderQuantities} setQuantities={setOrderQuantities} discountPercent={j.preorderDiscountPercent??0}/>
                  <button className="warm" disabled={a.busy || !Object.values(orderQuantities).some(Boolean)} onClick={() => a.run(async () => { const items=Object.entries(orderQuantities).filter(([,quantity])=>quantity>0).map(([id,quantity])=>({id,quantity})); d.set(await api(path+"/preorder",{items})); setOrderQuantities({}); })}>{j.state==="reserved"?"Save for journey":"Send preorder to restaurant"}</button>
                </section>
              )}
              {j.mode === "walk" && !j.arrivedAt && (
                <label>
                  <input
                    type="checkbox"
                    checked={!!j.share}
                    disabled={a.busy}
                    onChange={(e) => {
                      const share = e.target.checked;
                      a.run(async () =>
                        d.set(await api(path + "/sharing", { share })),
                      );
                    }}
                  />{" "}
                  Share location with restaurant
                </label>
              )}
              <p>{j.state==='active'?`Estimated walk at start: ${j.estimatedWalkingMinutes??'—'} min · Journey window ends ${couponTime(j.journeyExpiresAt??j.expires)}.`:j.state==='available'&&!j.arrivedAt?`Walking goal complete · Reach the restaurant by ${couponTime(j.expires)}.`:`Purchased ${couponTime(j.created)} · Valid until ${couponTime(j.state==='available'?j.expires:j.purchaseExpiresAt??j.expires)}.`} After verified arrival, you have 60 minutes to redeem. Journey progress is saved if your connection pauses.</p>
              {j.mode === "walk" && !j.arrivedAt && (
                <>
                  <p>{j.trackingSource==="SMARTWATCH"?"Your Wear OS watch records this journey with the screen off. You can lock your phone; progress updates when the watch synchronizes.":trackingMode==="SMARTWATCH"?"The journey is waiting for your Wear OS companion to pair. Keep the pairing code available on this page.":"Phone tracking uses browser GPS and shares foreground location readings for this journey. Keep this page open so the browser can record reliably."} The latest accepted location is cleared on completion or cancellation.</p>
                  {j.state === "active"&&j.distance<j.targetKm*1000&&<p>Keep walking until your verified {j.targetKm} km goal is complete. The coupon unlocks automatically; you can confirm restaurant arrival afterward.</p>}
                </>
              )}
              {demo&&j.state==="active"&&j.simulated&&<button className="warm" type="button" disabled={a.busy} onClick={()=>a.run(simulateComplete)}>Finish demo journey and open coupon</button>}
              <p role="status">{message}</p>
              <div className="actions">
                <button
                  disabled={a.busy}
                  onClick={() =>
                    a.run(async () => {

                      await api(path + "/cancel", {});
                      nav("/wallet");
                    })
                  }
                >
                  Cancel reservation
                </button>
              </div>
            </>
          ) : j.state==="reserved" && (j.purchaseExpiresAt??j.expires)>tick ? <section className="slab"><p>This coupon is still valid until {couponTime(j.purchaseExpiresAt??j.expires)}. You can try the walk again.</p><button className="warm" disabled={a.busy} onClick={()=>a.run(async()=>{d.set(await api(path+"/retry",{}))})}>Start this walk again</button></section> : (
            <Link
              className="btn"
              to={j.state === "available" ? "/reward/" + id : "/wallet"}
            >
              {j.state === "available" ? "Open coupon" : "Back to wallet"}
            </Link>
          )}
        </section>
      )}
    </>
  );
}
function WalkFeedback({journey,position}:{journey:any,position?:{lat:number,lon:number}}) {
  const [ratings,setRatings]=useState<Record<string,number>>({})
  const [photo,setPhoto]=useState<string>()
  const [photoError,setPhotoError]=useState("")
  async function attach(file?:File){
    setPhoto(undefined);setPhotoError("")
    if(!file)return
    try{
      const image=await createImageBitmap(file)
      const canvas=document.createElement("canvas"),scale=Math.min(1,400/Math.max(image.width,image.height))
      canvas.width=image.width*scale;canvas.height=image.height*scale
      canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height)
      image.close()
      const jpeg=canvas.toDataURL("image/jpeg",.6)
      if(jpeg.length>110000)throw Error()
      setPhoto(jpeg)
    }catch{setPhotoError("Could not attach this photo. Try a smaller image.")}
  }
  const [potholes,setPotholes]=useState(false)
  const [done,finish]=useState("")
  const action=useAction()
  function send(danger:boolean){
    action.run(async()=>{
      await api("/journeys/"+journey.id+"/feedback",{
        ...ratings,photo,potholes,danger
      })
      finish("Thanks for sharing your walk.")
    })
  }
  if(done||journey.reviewed)return <p role="status">{done||"Feedback received."}</p>
  return <section className="slab">
    <h3>How was your walk?</h3><p>Your ratings affect the overall score for your recorded route.</p>
    {journey.state==='used'&&<>
    <label>Optional road photo · visible to your account
      <input type="file" accept="image/*" onChange={e=>attach(e.target.files?.[0])}/>
    </label>
    {photo&&<img width="120" src={photo} alt="Attached road"/>}
    </>}

    {photoError&&<p role="alert">{photoError}</p>}
        {journey.state==='used'&&<button disabled={action.busy} onClick={()=>send(true)}>Report dangerous route</button>}
    <p>Optional ratings · 1 poor to 5 excellent</p>
    {Object.entries({surface:"Road quality",safety:"Safety",footpath:"Footpaths",lighting:"Lighting",traffic:"Traffic comfort"}).map(([key,label])=>
      <label key={key}>{label}
        <select value={ratings[key]??""} onChange={e=>{
          const next={...ratings}
          if(e.target.value)next[key]=Number(e.target.value)
          else delete next[key]
          setRatings(next)
        }}>
          <option value="">Skip</option>
          {[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}
        </select>
      </label>)}
    <label><input type="checkbox" checked={potholes} onChange={e=>setPotholes(e.target.checked)}/> Potholes or obstructions</label>
    <Notice message={action.error}/>
    <div className="actions">
      <button className="warm" disabled={action.busy||(!potholes&&!Object.keys(ratings).length)} onClick={()=>send(false)}>Send feedback</button>
      <button disabled={action.busy} onClick={()=>finish("Feedback skipped.")}>Skip for now</button>
    </div>
  </section>
}
export function Reward() {
  const { id } = useParams(),
    path = "/journeys/" + id,
    d = useData(path),
    catalog = useData<VenueRecord[]>("/venues"),
    a = useAction(),
    [code, setCode] = useState<any>(),
    [qr, setQr] = useState(""),
    [now, setNow] = useState(Date.now());
  async function reached(){
    let fix:any;
    if(!j?.simulated){if(!navigator.geolocation)throw Error('Location is needed to confirm you reached the restaurant.');fix=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,time:Date.now()}),e=>reject(Error(e.message||'Could not get your location.')), {enableHighAccuracy:true,timeout:12000,maximumAge:0}));}
    d.set(await api(path+'/complete',fix??{}));setCode(undefined);setQr('');
  }
  async function issue() {
    const c = await api(path + "/token", {});
    setCode(c);
    setQr(await QRCode.toDataURL(c.token, { width: 250, margin: 4 }));
  }
  useEffect(() => {
    setCode(undefined);
    setQr("");
    const t = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(
      () =>
        api(path)
          .then(d.set)
          .catch(() => {}),
      4000,
    );
    return () => {
      clearInterval(t);
      clearInterval(poll);
    };
  }, [id]);
  const j = d.value;
  return (
    <>
      <span className="eyebrow">
        <Ticket />
        REWARD WALLET
      </span>
      <h1>Your <em>coupon</em></h1>
      {j&&j.state==='available'&&!j.arrivedAt&&<Link className="btn" to={`/journey/${id}`}>Continue journey · view map, preorder and share location <ArrowRight/></Link>}
      <Notice message={a.error || d.error} />
      {j && (
        <div className="ticket rewardPass">
          <div className="passHead">
            <span>{catalog.value?.find(v=>v.id===j.venue)?.name ?? venues.find(v=>v.id===j.venue)?.name}</span>
            <h2>{j.deal}</h2>
            <strong>{j.title}</strong>
          </div>
          <p><Footprints/> {j.targetKm} km goal · {(j.distance/1000).toFixed(2)} km walked</p>
          {j.walkSession?.averageMovingSpeedKmh!==undefined && <p><Footprints/> Average walking speed: {j.walkSession.averageMovingSpeedKmh.toFixed(1)} km/h{j.verification?.simulated?' · simulated walk':''}</p>}
          {j.verification && <section className="walkVerification" aria-label="Walking verification assessment">
            <div className="verificationHead"><strong>{j.verification.status}</strong><span>{j.verification.simulated?"Risk score unavailable · simulated journey":`Risk assessment · ${j.verification.score}/100`}</span></div>
            <p>GPS is one signal. Your reward requires enough verified walking distance and a reliable fix near the restaurant.</p>
            <div className="verificationSignals">
              <span>Verified walking distance <b>{((j.verification.verifiedDistance??j.verifiedDistance??j.distance)/1000).toFixed(2)} km / {j.targetKm} km</b></span>
              <span>GPS quality <b>{Math.round((j.verification.signals.gpsQuality??0)*100)}%</b></span>
              <span>Movement consistency <b>{Math.round((j.verification.signals.speedConsistency??0)*100)}%</b></span>
              <span>Tracking continuity <b>{Math.round((j.verification.signals.continuity??0)*100)}%</b></span>
              <span>Restaurant arrival <b>{j.verification.destinationVerified?`Verified · ${j.verification.destinationDistanceM} m away`:`Not verified · ${j.verification.destinationDistanceM??'no fix'} m`}</b></span>
              <span>Accepted GPS updates <b>{j.verification.sampleCount}</b></span>
            </div>
            <ul>{(j.verification.findings??[]).map((finding:string,i:number)=><li key={i}>{finding}</li>)}</ul>
          </section>}
          <details className="couponTerms"><summary>Coupon terms</summary>
            <p>{j.terms.replace(" Counter pickup remains available as an accessible alternative.","")}</p>
          </details>
          {j.state==="available" && j.expires>now && <p>Coupon unlocked · reach the restaurant by {couponTime(j.journeyExpiresAt??j.expires)}. After you tap Reached, you have 60 minutes to redeem.</p>}
          {j.state==="available" && !j.arrivedAt && j.expires>now && <section className="slab"><h3>Keep going—you’re almost there</h3><p>Your {((j.verifiedDistance??j.distance)/1000).toFixed(2)} km walking effort unlocked this coupon. Continue on foot or use another way to reach the restaurant before {couponTime(j.journeyExpiresAt??j.expires)}.</p><button className="warm" disabled={a.busy} onClick={()=>a.run(reached)}>Reached the restaurant</button></section>}
          {j.arrivedAt&&j.verification&&<section className="walkVerification"><h3>Walk score: {j.verification.score}/100</h3><p>Based on {((j.verification.verifiedDistance??j.distance)/1000).toFixed(2)} km verified walking, movement consistency, GPS quality and tracking coverage.</p><p>{j.verification.status} · Restaurant arrival verified</p><WalkFeedback journey={j}/></section>}
          {j.state === "available" && j.expires > now && j.arrivedAt && j.simulated && !demo ? (
            <section className="slab simulatedArrivalNotice"><h3>Arrival simulation complete</h3><p>This test flow is marked as simulated. It cannot issue a live coupon redemption code.</p></section>
          ) : j.state === "available" && j.expires > now && j.arrivedAt ? (
            <>
              {code && code.expires > now ? (
                <>
                  <img src={qr} alt="One-time merchant redemption QR" />
                  <code>{code.token}</code>
                  <p>
                    Code expires in {Math.ceil((code.expires - now) / 1000)}{" "}
                    seconds.
                  </p>
                </>
              ) : (
                <p>
                  {code
                    ? "Code expired. Generate a fresh one."
                    : "Generate your two-minute code when staff are ready."}
                </p>
              )}
              <button
                className="warm"
                disabled={a.busy}
                onClick={() => a.run(issue)}
              >
                {code ? "Refresh code" : "Show redemption code"}
              </button>
            </>
          ) : j.state === "available" && !j.arrivedAt ? null : (
            <>
              <strong>
                {j.state === "used"
                  ? "Redeemed"
                  : j.state === "available"
                    ? "Expired"
                    : j.state}
              </strong>
              {j.state === "used" && <WalkFeedback journey={j}/> }
              {j.state === "used" && <div className="redemptionSuccess"><Sparkles /><h3>Healthy choice unlocked</h3><p>You walked there, supported a local restaurant, and earned this reward. That is a great choice.</p></div>}
            </>
          )}
        </div>
      )}
      <Link className="textLink" to="/wallet">
        Back to wallet <ArrowRight />
      </Link>
    </>
  );
}
export function Profile() {
  const w = useData<any[]>("/wallet"),
    a = useAction();
  return (
    <>
      <h1>Profile &amp; <em>privacy</em></h1>
      <NotificationSettings/>
      <section className="slab">
        <h2>{demo ? "Demo visitor" : "project account"}</h2>
        <p>
          GPS is optional. Leaving a journey screen stops tracking. You can
          erase the latest location reading and estimated distance for any of
          your journeys.
        </p>
        {w.value?.map((j) => (
          <div className="row" key={j.id}>
            <span>
              {j.title} · {j.distance} m
            </span>
            <button
              disabled={a.busy}
              onClick={() =>
                a.run(async () => {
                  await api("/journeys/" + j.id + "/erase", {});
                  w.reload();
                })
              }
            >
              Erase journey location
            </button>
          </div>
        ))}
        <Notice message={a.error || w.error} />
        {auth &&
          (demo ? (
            <button
              onClick={() =>
                a.run(async () => {
                  await auth!.signinRedirect();
                })
              }
            >
              Sign in with Cognito
            </button>
          ) : (
            <button
              onClick={() =>
                a.run(async () => {
                  await disableNotifications();
                  await auth!.removeUser();
                  sessionStorage.setItem("mode", "demo");
                  location.assign(
                    window.FROST!.domain +
                      "/logout?client_id=" +
                      encodeURIComponent(window.FROST!.client) +
                      "&logout_uri=" +
                      encodeURIComponent(location.origin + "/"),
                  );
                })
              }
            >
              Sign out
            </button>
          ))}
      </section>
    </>
  );
}
