import React,{ Suspense, useEffect, useRef, useState } from "react";
import { useLocation, Link, useNavigate } from "react-router-dom";
import {
  ImagePlus,
  BarChart3,
  Store,
  Ticket,
  ScanLine,
  Settings,
  Copy,
  LocateFixed,
  Plus,
  Trash2,
  Sparkles,
} from "lucide-react";
import {
  menuForVenue,
  restaurantTypes,
  type MenuItem,
  type Offer,
  type VenueRecord,
} from "../../../packages/contracts/catalog";
import { api, demo, room, useData, useAction } from "./client";
import { Atlas, Notice } from "./discover";
import { parseMapLocation } from "./location";
import "./merchant-analytics.css";
type Stats = Offer & { used: number; reservations: number; arrivals: number; reservationTimes:number[]; startedTimes:number[]; completedTimes:number[]; redeemedTimes:number[]; preorders:number; placed:number; preparing:number; ready:number; sharedWalkers:number; totalWalkDistance:number; avgDistanceLeft:number };
function Redeem({ venue }: { venue: string }) {
  const [token, setToken] = useState(""),
    [preview, setPreview] = useState<any>(),
    [done, setDone] = useState(false),
    [redeemed, setRedeemed] = useState<any>(),
    a = useAction(),
    video = useRef<HTMLVideoElement>(null),
    ctrl = useRef<{ stop: () => void }>(),
    active = useRef(true),
    [camera, setCamera] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      ctrl.current?.stop();
    };
  }, []);
  function change(t: string) {
    setToken(t.toUpperCase());
    setPreview(null);
    setDone(false);
    setRedeemed(null);
  }
  return (
    <section className="slab">
      <h2>Redeem a coupon</h2>
      <p>
        Scan the visitor’s QR or enter their manual code. Check the offer before
        confirming collection.
      </p>
      <video ref={video} hidden={!camera} muted playsInline />
      <div className="actions">
        <button
          disabled={a.busy}
          onClick={() =>
            a.run(async () => {
              if (camera) {
                ctrl.current?.stop();
                setCamera(false);
                return;
              }
              const { BrowserQRCodeReader } = await import("@zxing/browser");
              setCamera(true);
              try {
                const controls =
                  await new BrowserQRCodeReader().decodeFromVideoDevice(
                    undefined,
                    video.current!,
                    (r, _e, c) => {
                      if (r && active.current) {
                        change(r.getText());
                        c.stop();
                        setCamera(false);
                      }
                    },
                  );
                ctrl.current = controls;
                if (!active.current) controls.stop();
              } catch {
                setCamera(false);
                throw Error("Camera unavailable. Enter the manual code below.");
              }
            })
          }
        >
          <ScanLine />
          {camera ? "Stop camera" : "Scan with camera"}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          a.run(async () => {
            setDone(false);
            setPreview(await api("/merchant/redeem/preview", { venue, token }));
          });
        }}
      >
        <label>
          Coupon code
          <input
            value={token}
            onChange={(e) => change(e.target.value)}
            required
            maxLength={24}
            autoComplete="off"
          />
        </label>
        <button disabled={a.busy}>Preview coupon</button>
      </form>
      {preview && !done && (
        <div>
          <h3>
            {preview.deal} · {preview.title}
          </h3>
          {preview.demo && <p className="demoJourneyNotice"><strong>DEMO COUPON</strong> · This journey was completed in the BeyondSteps prototype.</p>}
          <p>{preview.terms}</p>
          <button
            className="warm"
            disabled={a.busy}
            onClick={() =>
              a.run(async () => {
                await api("/merchant/redeem/confirm", { venue, token });
                setRedeemed(preview);
                setDone(true);
                setPreview(null);
              })
            }
          >
            Confirm redemption
          </button>
        </div>
      )}
      {done && redeemed && (
        <div className="redemptionSuccess" role="status">
          <Sparkles />
          <h3>Coupon redeemed successfully.</h3>
          <p>That walk powered a healthier, happier choice. Great job getting there on foot!</p>
          <small>{redeemed.title} · {redeemed.deal} applied</small>
          {redeemed.demo && <p><strong>DEMO COUPON</strong> · Prototype redemption recorded.</p>}
        </div>
      )}
      <Notice message={a.error} />
    </section>
  );
}
const midnight = (day:string) => Date.parse(day+"T00:00:00+05:30");
const dayMs=86400000;
function campaignState(o:Offer){
  if(o.end<=Date.now())return "Ended";
  if(o.status==="draft")return "Draft";
  if(o.status==="paused")return "Paused";
  if(o.start>Date.now())return "Scheduled";
  return o.remaining?"Active":"Sold out today";
}
function CouponResults({rows,demoView=false}:{rows:Stats[],demoView?:boolean}){
  return <section className={'couponResults'+(demoView?' demoCouponResults':'')}>
    <h2>Coupon performance</h2>
    <p>All-time results by campaign. Stock resets daily at midnight IST.</p>
    {rows.length===0 && <p>No campaigns yet.</p>}
    {rows.map(o=><article className="sampleLine" key={o.id}>
      <div className="sectionHead">
        <strong>{o.title} · {o.targetKm} km · {o.deal}</strong>
        <span className="passState">{campaignState(o)}</span>
      </div>
      <progress aria-label={o.title+" redemptions"} max={Math.max(1,o.reservations)} value={o.used}/>
      <b>{o.used} redeemed / {o.reservations} reserved · {o.reservations?Math.round(100*o.used/o.reservations)+"% conversion":"No reservations yet"}</b>
      <small>{o.arrivals} arrivals · {o.preorders} preorders · {o.remaining} of {o.capacity} left today</small>
    </article>)}
    <Link className="textLink" to="/merchant/campaigns">Manage promotional coupons →</Link>
  </section>
}
const date = (n: number) => new Date(n+19800000).toISOString().slice(0, 10);
const istKey=(n:number)=>new Date(n+19800000).toISOString().slice(0,10);
function DashboardAnalytics({rows,demoView=false}:{rows:Stats[],demoView?:boolean}){
  const now=Date.now(),today=istKey(now),monthKey=today.slice(0,7);
  const events={
    booked:rows.flatMap(r=>r.reservationTimes??[]),
    started:rows.flatMap(r=>r.startedTimes??[]),
    completed:rows.flatMap(r=>r.completedTimes??[]),
    redeemed:rows.flatMap(r=>r.redeemedTimes??[]),
  };
  const todayCounts=Object.fromEntries(Object.entries(events).map(([key,times])=>[key,times.filter(t=>istKey(t)===today).length])) as Record<keyof typeof events,number>;
  const dayBase=new Date(now+19800000);dayBase.setUTCHours(0,0,0,0);
  const week=Array.from({length:7},(_,i)=>{const d=new Date(dayBase);d.setUTCDate(d.getUTCDate()-(6-i));return {key:d.toISOString().slice(0,10),label:d.toLocaleDateString('en-IN',{weekday:'short',timeZone:'UTC'})}}).map(d=>({...d,booked:events.booked.filter(t=>istKey(t)===d.key).length,started:events.started.filter(t=>istKey(t)===d.key).length,completed:events.completed.filter(t=>istKey(t)===d.key).length,redeemed:events.redeemed.filter(t=>istKey(t)===d.key).length}));
  const monthBase=new Date(now+19800000);monthBase.setUTCDate(1);monthBase.setUTCHours(0,0,0,0);
  const months=Array.from({length:6},(_,i)=>{const d=new Date(monthBase);d.setUTCMonth(d.getUTCMonth()-(5-i));return {key:d.toISOString().slice(0,7),label:d.toLocaleDateString('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'})}}).map(m=>({...m,booked:events.booked.filter(t=>istKey(t).slice(0,7)===m.key).length,started:events.started.filter(t=>istKey(t).slice(0,7)===m.key).length,completed:events.completed.filter(t=>istKey(t).slice(0,7)===m.key).length,redeemed:events.redeemed.filter(t=>istKey(t).slice(0,7)===m.key).length}));
  const month=months.find(m=>m.key===monthKey)??{booked:0,started:0,completed:0,redeemed:0};
  const weekMax=Math.max(1,...week.flatMap(d=>[d.booked,d.started,d.completed,d.redeemed]));
  const monthMax=Math.max(1,...months.flatMap(m=>[m.booked,m.started,m.completed,m.redeemed]));
  const funnel=[['Coupons booked',todayCounts.booked,'booked'],['Started walking',todayCounts.started,'started'],['Walks completed',todayCounts.completed,'completed'],['Redeemed',todayCounts.redeemed,'redeemed']] as const;
  const legend=[['Booked','booked'],['Started','started'],['Completed','completed'],['Redeemed','redeemed']] as const;
  return <section className={'merchantAnalytics'+(demoView?' demoAnalytics':'')}>
    <div className="analyticsHeading"><div><span className="analyticsKicker">{demoView?'SAMPLE PERFORMANCE · IST':'LIVE PERFORMANCE · IST'}</span><h2>Today’s customer journey</h2><p>Track coupons from booking through arrival and redemption.</p></div><span className="livePill"><i/>{demoView?'Illustrative sample':'Updated every 15 sec'}</span></div>
    <div className="funnelMetrics">{funnel.map(([label,value,tone],i)=><article className={'funnelMetric '+tone} key={label}><small>{label}</small><strong>{value}</strong><span>{i===0?'Today':`${todayCounts.booked?Math.round(value*100/todayCounts.booked):0}% of today’s bookings`}</span></article>)}</div>
    <div className="analyticsGrid">
      <article className="analyticsPanel"><div className="analyticsPanelHead"><div><h3>Weekly coupon distribution</h3><p>Daily funnel activity · last 7 days</p></div><span className="chartRange">7 DAYS</span></div>
        <div className="chartLegend">{legend.map(([label,tone])=><span key={tone}><i className={tone}/>{label}</span>)}</div>
        <div className="groupedChart weeklyChart" role="img" aria-label="Coupons booked, started, completed, and redeemed each day over the last seven days">{week.map(d=><div className="chartGroup" key={d.key} title={`${d.key} · ${d.booked} booked · ${d.started} started · ${d.completed} completed · ${d.redeemed} redeemed`}><div className="chartBars">{legend.map(([,tone])=>{const n=d[tone as keyof typeof d] as number;return <i key={tone} className={tone} style={{height:`${Math.max(n?7:2,100*n/weekMax)}%`}}/>})}</div><small>{d.label}</small></div>)}</div>
      </article>
      <article className="analyticsPanel monthReport"><div className="analyticsPanelHead"><div><h3>Monthly report</h3><p>Month to date · {new Date(now+19800000).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})}</p></div><span className="chartRange">MTD</span></div>
        <div className="monthSummary"><div><small>Booked</small><strong>{month.booked}</strong></div><div><small>Completed</small><strong>{month.completed}</strong></div><div><small>Redeemed</small><strong>{month.redeemed}</strong></div></div>
        <div className="reportRates"><span>Walk completion <b>{month.booked?Math.round(month.completed*100/month.booked):0}%</b></span><span>Booking to redemption <b>{month.booked?Math.round(month.redeemed*100/month.booked):0}%</b></span></div>
        <p className="reportFootnote">Percentages compare this month’s events with bookings made this month.</p>
      </article>
      <article className="analyticsPanel monthTrend"><div className="analyticsPanelHead"><div><h3>Six month trend</h3><p>Bookings and outcomes by month</p></div><span className="chartRange">6 MONTHS</span></div>
        <div className="chartLegend">{legend.map(([label,tone])=><span key={tone}><i className={tone}/>{label}</span>)}</div>
        <div className="groupedChart monthlyChart" role="img" aria-label="Monthly booked, started, completed, and redeemed coupon totals over six months">{months.map(m=><div className="chartGroup" key={m.key} title={`${m.key} · ${m.booked} booked · ${m.started} started · ${m.completed} completed · ${m.redeemed} redeemed`}><div className="chartBars">{legend.map(([,tone])=>{const n=m[tone as keyof typeof m] as number;return <i key={tone} className={tone} style={{height:`${Math.max(n?7:2,100*n/monthMax)}%`}}/>})}</div><small>{m.label}</small></div>)}</div>
      </article>
    </div>
    <p className="analyticsFootnote">Booked = coupon reservations · Started = walks in progress or later stages · Completed = distance goal reached · Redeemed = coupon used. Older records without event timestamps use their booking date.</p>
  </section>
}
function Campaigns({
  venue,
  rows,
  reload,
}: {
  venue: string;
  rows: Stats[];
  reload: () => void;
}) {
  const blank = () => ({
    id: "",
    title: "",
    deal: "",
    terms: "",
    capacity: 20,
    targetKm: 1,
    validityDays: 7,
    preorderDiscountPercent: 0,
    start: date(Date.now()),
    end: date(Date.now() + 30 * 86400000),
    status: "active",
  });
  const editor=useRef<HTMLHeadingElement>(null);
  const [f, set] = useState(blank),
    [preview, setPreview] = useState(false),
    a = useAction();
  return (
    <section className="slab campaignEditor">
      <h2>Promotional coupons</h2>
      <p>Set daily stock and walking goals. Changes apply to new reservations only.</p>
      <button className="warm" onClick={()=>{set(blank());setPreview(false);editor.current?.scrollIntoView({block:"center"})}}>New campaign</button>
      {rows.map((o) => (
        <div className="row" key={o.id}>
          <span>
            <b>{o.title} · {o.targetKm} km · {o.deal}</b><br/>
            {campaignState(o)} · {o.remaining} / {o.capacity} left today{o.preorderDiscountPercent?<> · Extra {o.preorderDiscountPercent}% with preorder</>:null}<br/>
            <small>{o.start?date(o.start):"Always available"} – {date(o.end-1)} · {o.used} redeemed</small>
          </span>
          <button
            onClick={() => {
              set({ ...o, validityDays:o.validityDays??7, preorderDiscountPercent:o.preorderDiscountPercent??0, start: date(o.start), end: date(o.end-1) });
              editor.current?.scrollIntoView({block:"center"});
              setPreview(false);
            }}
          >
            Edit campaign
          </button>
          {o.end>Date.now() && <button disabled={a.busy} onClick={()=>a.run(async()=>{
            await api("/merchant/offers",{...o,venue,status:o.status==="active"?"paused":"active"});
            reload();
          })}>{o.status==="active"?"Pause":o.status==="draft"?"Publish":"Resume"}</button>}
        </div>
      ))}
      <h3 ref={editor}>{f.id ? "Edit campaign" : "Create campaign"}</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPreview(true);
        }}
      >
        {(["title", "deal", "terms", "capacity", "targetKm", "start", "end"] as const).map(
          (k) => (
            <label key={k}>
              {
                {
                  title: "Offer title",
                  deal: "Discount",
                  terms: "Offer terms",
                  capacity: "Daily coupon limit",
                  targetKm: "Walking distance target (km)",
                  start: "Start date (IST)",
                  end: "Last day (IST, inclusive)",
                }[k]
              }
              <input
                required
                type={
                    k === "capacity" || k === "targetKm"
                    ? "number"
                    : k === "start" || k === "end"
                      ? "date"
                      : "text"
                }
                min={k==="capacity"?1:k==="targetKm"?0.1:k==="end"?f.start:undefined}
                max={k==="capacity"?10000:k==="targetKm"?4:undefined}
                step={k==="targetKm"?0.1:undefined}
                minLength={k==="terms"?4:k==="title"?2:1}
                maxLength={k==="terms"?500:k==="title"?100:k==="deal"?40:undefined}
                placeholder={k==="deal"?"e.g. 15% off":undefined}
                value={f[k]}
                onChange={(e) => {
                  set({
                    ...f,
                    [k]:
                      k === "capacity" || k === "targetKm"
                        ? Number(e.target.value)
                        : e.target.value,
                  });
                  setPreview(false);
                }}
              />
            </label>
          ),
        )}
        <label>Coupon validity from purchase
          <select value={f.validityDays??7} onChange={e=>{set({...f,validityDays:Number(e.target.value)});setPreview(false)}}>
            {[1,3,7,14,30].map(days=><option key={days} value={days}>{days} days</option>)}
          </select>
          <small>Offer dates control when customers can reserve it. Coupon validity starts separately when each customer reserves.</small>
        </label>
        <label>Extra discount for preordering
          <select value={f.preorderDiscountPercent??0} onChange={e=>{set({...f,preorderDiscountPercent:Number(e.target.value)});setPreview(false)}}>
            {[0,5,10,15,20,25,30,35,40,45,50].map(percent=><option key={percent} value={percent}>{percent===0?"No extra discount":`${percent}% off preorder`}</option>)}
          </select>
          <small>Applied to menu items ordered before arrival, in addition to this coupon’s reward.</small>
        </label>
        <label>
          Status
          <select
            value={f.status}
            onChange={(e) => {
              set({ ...f, status: e.target.value });
              setPreview(false);
            }}
          >
            {["active", "draft", "paused"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button>Preview campaign</button>
      </form>
      {f.id && (
        <button
          disabled={a.busy}
          onClick={() =>
            a.run(async () => {
              if(!window.confirm("End this campaign for new reservations?"))return;
              await api("/merchant/offers/archive", { venue, id: f.id });
              set(blank());
              setPreview(false);
              reload();
            })
          }
        >
          End campaign
        </button>
      )}
      {preview && (
        <div>
          <h3>
            {f.title} · {f.deal}
          </h3>
          <p>
            {f.terms} · {f.targetKm} km · {f.capacity} coupons per day · Valid for {f.validityDays??7} days from purchase · {f.preorderDiscountPercent?`Extra ${f.preorderDiscountPercent}% with preorder · `:""}{f.status}
          </p>
          <button
            className="warm"
            disabled={a.busy}
            onClick={() =>
              a.run(async () => {
                await api("/merchant/offers", {
                  ...f,
                  id: f.id || undefined,
                  venue,
                  start: Math.max(0,midnight(f.start)),
                  end: midnight(f.end)+dayMs,
                });
                set(blank());
                setPreview(false);
                reload();
              })
            }
          >
            Save campaign
          </button>
        </div>
      )}
      <Notice message={a.error} />
    </section>
  );
}
function VenueSettings({ venue }: { venue: string }) {
  const d = useData("/merchant/settings?venue=" + venue),
    profile = useData<VenueRecord>("/venue/" + venue),
    a = useAction(),
    [saved, setSaved] = useState(false),
    [menu, setMenu] = useState<MenuItem[]>([]);
  useEffect(() => {
    if (profile.value) setMenu(menuForVenue(profile.value));
  }, [profile.value]);
  function updateMenuItem(index:number, patch:Partial<MenuItem>) {
    setMenu(items=>items.map((item,i)=>i===index?{...item,...patch}:item));
  }
  return (
    <section className="slab">
      <h2>Venue settings</h2>
      {d.value && profile.value && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            a.run(async () => {
              let imageKey:string|undefined;
              const photo=(e.currentTarget.elements.namedItem("photo") as HTMLInputElement)?.files?.[0];
              if(photo){if(photo.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(photo.type))throw Error("Choose a JPG, PNG or WebP image under 5 MB.");const encoded=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]??"");reader.onerror=()=>reject(Error("Could not read the selected image."));reader.readAsDataURL(photo)});imageKey=(await api<{imageKey:string}>("/merchant/photo",{contentType:photo.type,data:encoded})).imageKey;}
              await api("/merchant/profile", { venue, ...data, imageKey, lat:Number(data.lat), lon:Number(data.lon), stepFree:data.stepFree === "true", food:data.food });
              await api("/merchant/settings", { venue, hours:data.hours, access:data.access });
              setSaved(true);
            });
          }}
        >
          <label>Restaurant name<input required name="name" defaultValue={profile.value.name} /></label>
          <label>Description<textarea name="description" defaultValue={profile.value.description} /></label>
          <label>Restaurant image<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          <label>Area<input required name="area" defaultValue={profile.value.area} /></label>
          <label>Address<input required name="address" defaultValue={profile.value.address} /></label>
          <label>Latitude<input required type="number" step="any" name="lat" defaultValue={profile.value.lat} /></label>
          <label>Longitude<input required type="number" step="any" name="lon" defaultValue={profile.value.lon} /></label>
          <label>Food type<select name="food" defaultValue={profile.value.food}>{restaurantTypes.map(x=><option key={x}>{x}</option>)}</select></label>
          <label><input type="checkbox" name="stepFree" value="true" defaultChecked={profile.value.stepFree}/> Step-free entrance</label>
          <label>
            Opening hours
            <input required name="hours" defaultValue={d.value.hours} />
          </label>
          <label>
            Accessibility
            <input required name="access" defaultValue={d.value.access} />
          </label>
          <p>Venue staff access is assigned by the project administrator.</p>
          <button>Save settings</button>
          {saved && <p role="status">Settings saved.</p>}
        </form>
      )}
      {profile.value?.id.startsWith("restaurant-") && <form className="menuEditor merchantMenuEditor" onSubmit={e=>{e.preventDefault();a.run(async()=>{const updated=await api<VenueRecord>("/merchant/menu",{venue,menuItems:menu.map(item=>({...item,price:Number(item.price)}))});setMenu(menuForVenue(updated));profile.set(updated);setSaved(true)})}}>
        <h3>Edit restaurant menu</h3>
        <p>Changes appear in the customer restaurant guide and preorder menu.</p>
        {menu.map((item,index)=><fieldset className="menuItem" key={item.id}>
          <legend>Dish {index+1}</legend>
          <label>Dish name<input required minLength={2} maxLength={100} value={item.name} onChange={e=>updateMenuItem(index,{name:e.target.value})}/></label>
          <label>Dish description<textarea maxLength={300} value={item.description} onChange={e=>updateMenuItem(index,{description:e.target.value})}/></label>
          <label>Price (₹)<input required type="number" min="0" max="100000" step="0.01" value={item.price} onChange={e=>updateMenuItem(index,{price:Number(e.target.value)})}/></label>
          <label>Calories per serving<input type="number" min="1" max="5000" step="1" placeholder="Optional" value={item.calories??""} onChange={e=>updateMenuItem(index,{calories:e.target.value===""?undefined:Number(e.target.value)})}/></label>
          <label>Protein per serving (g)<input type="number" min="0" max="500" step="0.1" placeholder="Optional" value={item.proteinGrams??""} onChange={e=>updateMenuItem(index,{proteinGrams:e.target.value===""?undefined:Number(e.target.value)})}/></label>
          <label className="inlineCheck"><input type="checkbox" checked={!!item.isHot} onChange={e=>updateMenuItem(index,{isHot:e.target.checked})}/> Served hot</label>
          <label>Allergens<input maxLength={300} value={item.allergens} onChange={e=>updateMenuItem(index,{allergens:e.target.value})}/></label>
          <fieldset className="inlineCheck"><legend>Dietary options</legend>{(["Vegan","Vegetarian","Gluten-free"] as const).map(diet=><label key={diet}><input type="checkbox" checked={item.diet.includes(diet)} onChange={e=>updateMenuItem(index,{diet:e.target.checked?[...new Set([...item.diet,diet])]:item.diet.filter(x=>x!==diet)})}/>{diet}</label>)}</fieldset>
          <button type="button" disabled={menu.length===1} onClick={()=>setMenu(items=>items.filter((_,i)=>i!==index))}><Trash2/>Remove dish</button>
        </fieldset>)}
        <div className="actions"><button type="button" disabled={menu.length>=40} onClick={()=>setMenu(items=>[...items,{id:crypto.randomUUID(),name:"",description:"",price:0,diet:[],allergens:"",isHot:false}])}><Plus/>Add dish</button><button className="warm" disabled={a.busy}>{a.busy?"Saving menu…":"Save menu"}</button></div>
        {saved&&<p role="status">Restaurant changes saved.</p>}
        <Notice message={a.error}/>
      </form>}
      {profile.value && <button className="danger" type="button" onClick={()=>{if(confirm("Delete this restaurant and its offers?"))a.run(async()=>{await api("/merchant/profile/delete",{venue});location.href="/merchant/dashboard"})}}>Delete restaurant</button>}
      <Notice message={d.error || a.error} />
    </section>
  );
}
function Orders({ venue, overview=false }: { venue: string; overview?:boolean }) {
  const path = "/merchant/orders?venue=" + venue + (overview?"&shared=true":""),
    d = useData<any[]>(path),
    restaurant = useData<VenueRecord>("/venue/"+venue),
    a = useAction();
  useEffect(() => {
    if (!d.value) return;
    let current=true;
    const timer=setTimeout(()=>api(path)
      .then(data=>{if(current)d.set(data)})
      .catch(()=>{if(current)d.reload()}), 10000);
    return ()=>{current=false;clearTimeout(timer)};
  }, [path,d.value]);
  return (
    <section className="slab">
      <h2>{overview?"Shared walker locations":"Preorders and incoming walkers"}</h2>
      {overview && <p>Latest shared GPS readings · Updates every 10 seconds</p>}
      <Notice message={d.error || a.error} />
      {d.value?.length === 0 && <p>{overview?"No active walkers sharing location.":"No incoming orders or shared locations."}</p>}
      {d.value?.map((j) => {
        const next = j.order && (
          {
            Placed: "Preparing",
            Preparing: "Ready",
            Ready: "Collected",
          } as Record<string, string>
        )[j.order.status];
        const preorderSubtotal=j.order?.items.reduce((sum:number,item:any)=>sum+item.price*item.quantity,0)??0;
        const preorderPercent=j.order?.preorderDiscountPercent??0;
        const preorderSavings=Math.round(preorderSubtotal*preorderPercent)/100;
        return (
          <article className="row" key={j.id}>
            <div style={{width:"100%"}}>
              <b>{j.order ? j.order.items.map((item: any) => `${item.name} × ${item.quantity}`).join(", ") : "Incoming walker #"+j.id.slice(0,8)}</b>
              {j.order && <p>#{j.id.slice(0, 8)} · Cooking stage: <b>{j.order.status}</b> · {j.state}</p>}
              {j.order&&preorderPercent>0&&<p>Menu ₹{preorderSubtotal.toFixed(2)} · Preorder discount {preorderPercent}% (−₹{preorderSavings.toFixed(2)}) · Estimated total ₹{(preorderSubtotal-preorderSavings).toFixed(2)}</p>}
              {j.location && (
                <a
                  href={
                    "https://www.openstreetmap.org/?mlat=" +
                    j.location.lat +
                    "&mlon=" +
                    j.location.lon
                  }
                >
                  Last shared location ·{" "}
                  {new Date(j.location.time).toLocaleTimeString()}
                </a>
              )}
              {!j.location && j.locationShared && <p>Sharing is on. Waiting for a precise GPS reading from the walker; the restaurant is shown on the map in the meantime.</p>}
              {!j.locationShared && ["active","available"].includes(j.state) && <p>Location sharing is off.</p>}
              {j.locationShared && ["active","available"].includes(j.state) && <Suspense fallback={<p>Loading map…</p>}>
                <Atlas items={restaurant.value?[restaurant.value]:[]} line={j.location && !j.route?.unavailable?j.route?.line:undefined} position={j.location ?? undefined}/>
              </Suspense>}
              {j.etaMinutes && <p>Estimated arrival: {j.etaMinutes} minutes</p>}
            </div>
            {!overview && next && !["cancelled", "expired"].includes(j.state) && (
              <button
                disabled={a.busy}
                onClick={() =>
                  a.run(async () => {
                    await api("/merchant/orders", {
                      venue,
                      id: j.id,
                      status: next,
                    });
                    d.reload();
                  })
                }
              >
                {next === "Preparing" ? "Start cooking" : next === "Ready" ? "Cooking finished" : "Mark collected"}
              </button>
            )}
          </article>
        );
      })}
    </section>
  );
}
type MenuDraft = {
  name: string;
  description: string;
  price: string;
  diet: string[];
  allergens: string;
  calories: string;
  proteinGrams: string;
  isHot: boolean;
};
const blankDish = (): MenuDraft => ({
  name: "",
  description: "",
  price: "",
  diet: [],
  allergens: "",
  calories: "",
  proteinGrams: "",
  isHot: false,
});
async function demoCover(file:File) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const edge of [960,720,480]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width,bitmap.height));
      canvas.width = Math.max(1,Math.round(bitmap.width*scale));
      canvas.height = Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const data = canvas.toDataURL("image/webp",0.8);
      if (data.startsWith("data:image/webp;") && data.length<=180000) return data;
    }
    throw Error("Could not prepare the demo photo. Try a smaller image or a browser with WebP support.");
  } finally { bitmap.close(); }
}
export function RestaurantSignup() {
  const steps=["Profile","Location","Menu","Review"];
  const [step,setStep]=useState(0);
  const [issue,setIssue]=useState("");
  const stepTitle=useRef<HTMLHeadingElement>(null);
  function goTo(next:number){
    setIssue("");
    setStep(next);
    requestAnimationFrame(()=>stepTitle.current?.focus());
  }
  const [photoError,setPhotoError]=useState("");
  const navigate = useNavigate(),
    profile = useData<{ profiles: VenueRecord[] }>("/merchant/profile"),
    a = useAction(),
    [name, setName] = useState(""),
    [food, setFood] = useState("Restaurant"),
    [description, setDescription] = useState(""),
    [area, setArea] = useState("Indiranagar"),
    [address, setAddress] = useState(""),
    [hours, setHours] = useState("08:00-20:00"),
    [lat, setLat] = useState("12.9717"),
    [lon, setLon] = useState("77.6412"),
    [stepFree, setStepFree] = useState(true),
    [file, setFile] = useState<File>(),
    [menu, setMenu] = useState<MenuDraft[]>([blankDish()]);
  const [preview, setPreview] = useState(""),
    [mapLocation, setMapLocation] = useState(""),
    [locationMessage, setLocationMessage] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const registered = profile.value?.profiles ?? [];
  async function currentLocation() {
    if (!navigator.geolocation) {
      setLocationMessage("Location unavailable. Use a map link or enter coordinates below.");
      return;
    }
    setLocationMessage("Finding your location…");
    try {
      const { coords } = await new Promise<GeolocationPosition>((yes, no) =>
        navigator.geolocation.getCurrentPosition(yes, no, {
          enableHighAccuracy: true, maximumAge: 0, timeout: 12000,
        }),
      );
      setLat(String(coords.latitude));
      setLon(String(coords.longitude));
      setMapLocation("");
      setLocationMessage(`Coordinates filled from your device (±${Math.ceil(coords.accuracy)} m). Check the restaurant location before saving.`);
    } catch (error) {
      const reason = (error as GeolocationPositionError).code === 1
        ? "Location permission denied." : "Couldn’t get your location.";
      setLocationMessage(reason + " Use a map link or enter coordinates below.");
    }
  }
  function applyMapLocation() {
    const point = parseMapLocation(mapLocation);
    if (!point) {
      setLocationMessage(
        "Could not find coordinates. Paste a full Google Maps URL or type latitude, longitude below.",
      );
      return;
    }
    setLat(String(point.lat));
    setLon(String(point.lon));
    setLocationMessage("Coordinates filled from the map location.");
  }
  function updateDish(index: number, patch: Partial<MenuDraft>) {
    setMenu((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  }
  return (
    <section className="slab">
      <span className="eyebrow">
        <Store />
        RESTAURANT SIGNUP
      </span>
      <h1>Tell us about your <em>restaurant</em></h1>
      <p>Your profile and menu will appear in the customer restaurant guide.</p>

      <Notice message={profile.error} />
      {registered.length > 0 && (
        <section>
          <h2>Your restaurants</h2>
          {registered.map((v) => (
            <div className="row" key={v.id}>
              <span>
                {v.name} · {v.area}
              </span>
              <button
                type="button"
                onClick={() => {
                  sessionStorage.setItem("venue", v.id);
                  navigate("/merchant/dashboard");
                }}
              >
                Manage
              </button>
            </div>
          ))}
        </section>
      )}
      <ol className="signupSteps" aria-label="Onboarding progress">
        {steps.map((title,i)=><li key={title} aria-current={step===i?"step":undefined}>
          <span>{i<step?"✓":i+1}</span>{title}
        </li>)}
      </ol>
      <h2 ref={stepTitle} tabIndex={-1} className="stepTitle">{["Restaurant profile","Location and hours","Build your menu","Review your restaurant"][step]}</h2>
      <form
        className="restaurantForm"
        onInput={()=>setIssue("")}
        onSubmit={(event) => {
          event.preventDefault();
          if(a.busy)return;
          if(step===0){
            if(name.trim().length<2)return setIssue("Restaurant name must contain at least 2 characters.");
            if(!description.trim())return setIssue("Add a short restaurant description.");
            if(!demo&&!file)return setIssue("Choose a restaurant photo.");
          }
          if(step===1){
            if(area.trim().length<2)return setIssue("Neighbourhood must contain at least 2 characters.");
            if(address.trim().length<4)return setIssue("Street address must contain at least 4 characters. Include the street name.");
            if(!hours.trim())return setIssue("Enter opening hours, for example 08:00–20:00 or 24h.");
          }
          if(step===2){
            const invalid=menu.findIndex(item=>item.name.trim().length<2);
            if(invalid>=0)return setIssue("Item "+(invalid+1)+" needs a dish name of at least 2 characters.");
          }
          if(step<3)return goTo(step+1);
          a.run(async () => {
            if (!demo && !file) throw Error("Choose a restaurant photo.");
            if (file && (
              file.size > 5 * 1024 * 1024 ||
              !["image/jpeg", "image/png", "image/webp"].includes(file.type)
            ))
              throw Error("Choose a JPG, PNG or WebP image under 5 MB.");
            let imageKey: string | undefined;
            if (file && !demo) {
              const data = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () =>
                  resolve(String(reader.result).split(",")[1] ?? "");
                reader.onerror = () =>
                  reject(
                    reader.error ?? Error("Could not read the selected image."),
                  );
                reader.readAsDataURL(file);
              });
              imageKey = (
                await api<{ imageKey: string }>("/merchant/photo", {
                  contentType: file.type,
                  data,
                })
              ).imageKey;
            }
            const created = await api<VenueRecord>("/merchant/signup", {
              name,
              food,
              description,
              area,
              address,
              hours,
              lat: Number(lat),
              lon: Number(lon),
              stepFree,
              ...(file && demo ? {demoPhoto:await demoCover(file)} : {}),
              ...(imageKey ? { imageKey } : {}),
              menuItems: menu.map((item) => ({
                ...item,
                price: Number(item.price),
                calories:item.calories.trim()?Number(item.calories):undefined,
                proteinGrams:item.proteinGrams.trim()?Number(item.proteinGrams):undefined,
              })),
            });
            sessionStorage.setItem("venue", created.id);
            navigate("/merchant/dashboard");
          });
        }}
      >
        {step===0 && <>
        <div className="coverEditor">
          <strong>Restaurant photo {demo && "(optional)"}</strong>
          <label className="coverSelect">
            {preview && <img src={preview} alt="Restaurant photo preview" onError={()=>{
              setFile(undefined);setPhotoError("This photo could not be opened. Choose another image.");
            }}/>}
            <span><ImagePlus/> {file?"Replace photo":"Choose photo"}</span>
            <input type="file" aria-label="Restaurant photo" disabled={a.busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={event=>{
                const next=event.target.files?.[0];
                event.target.value="";
                if(!next)return;
                if(next.size>5*1024*1024 || !["image/jpeg","image/png","image/webp"].includes(next.type)){
                  setPhotoError("Choose a JPG, PNG or WebP up to 5 MB.");
                  return;
                }
                setPhotoError("");setFile(next);
              }}/>
          </label>
          <small>JPG, PNG or WebP · Up to 5 MB. Landscape photos work best.</small>
          {demo && <small>Saved in this demo workspace.</small>}
          {file && <button type="button" disabled={a.busy} onClick={()=>{setFile(undefined);setPhotoError("")}}><Trash2/> Remove photo</button>}
          <Notice message={photoError}/>
        </div>
        <div className="venueBasics">
        <label>
          Restaurant name
          <input
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Restaurant type
          <select value={food} onChange={e=>setFood(e.target.value)}>
            {restaurantTypes.map(type=><option key={type}>{type}</option>)}
          </select>
        </label>
        <label>
          About the restaurant
          <textarea
            required
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        </div>
        </>}
        {step===1 && <>
        <label>
          Neighbourhood
          <input
            required
            maxLength={80}
            list="restaurant-neighbourhoods"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
          <datalist id="restaurant-neighbourhoods">
            <option value="Indiranagar" />
            <option value="Koramangala" />
          </datalist>
        </label>
        <label>
          Street address
          <input
            required
            maxLength={200}
            placeholder="House number and street name"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <label>
          Opening hours
          <input
            required
            maxLength={100}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        </label>
        <label>
              Location
        </label>
        <button type="button" disabled={a.busy} onClick={() => a.run(currentLocation)}>
          <LocateFixed /> Use my current location
        </button>
        <p className="fieldHint">Use this while at the restaurant to fill in latitude and longitude.</p>
        {locationMessage && <p role="status">{locationMessage}</p>}
        <label>
          Google Maps link or coordinates
          <input
            value={mapLocation}
            onChange={(e) => setMapLocation(e.target.value)}
            placeholder="Paste a full Maps URL or type 12.9717, 77.6412"
          />
        </label>
        <p className="fieldHint">
          For the most accurate result, paste a link shared from the restaurant’s
          Google Maps pin; its pin coordinates are preferred over the map view
          center. Shortened links may not include coordinates. You can also type
          them directly in the fields below.
        </p>
        <button type="button" disabled={a.busy} onClick={applyMapLocation}>
          Fill coordinates from map
        </button>
        <div className="locationFields">
          <label>
            Latitude
            <input
              required
              type="number"
              min="-90"
              max="90"
              step="any"
              readOnly={a.busy}
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
          </label>
          <label>
            Longitude
            <input
              required
              type="number"
              min="-180"
              max="180"
              step="any"
              readOnly={a.busy}
              value={lon}
              onChange={(e) => setLon(e.target.value)}
            />
          </label>
        </div>
        <label className="inlineCheck">
          <input
            type="checkbox"
            checked={stepFree}
            onChange={(e) => setStepFree(e.target.checked)}
          />{" "}
          Step-free entrance
        </label>
        </>}
        {step===2 && <div className="menuEditor">
          <p>{menu.length} of 40 dishes · Include a name and price for each dish.</p>
          {menu.map((item, index) => (
            <fieldset className="menuItem" key={index}>
              <legend>Item {index + 1}</legend>
              <button
                type="button"
                disabled={menu.length===1}
                aria-label="Remove menu item"
                onClick={() =>
                  setMenu((current) =>
                    current.length > 1
                      ? current.filter((_, i) => i !== index)
                      : current,
                  )
                }
              >
                <Trash2 />
                Remove
              </button>
              <label>
                Item name
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={item.name}
                  onChange={(e) => updateDish(index, { name: e.target.value })}
                />
              </label>
              <label>
                Description
                <input
                  maxLength={300}
                  value={item.description}
                  onChange={(e) =>
                    updateDish(index, { description: e.target.value })
                  }
                />
              </label>
              <label>
                Price (INR)
                <input
                  required
                  type="number"
                  min="0"
                  max="100000"
                  step="0.01"
                  value={item.price}
                  onChange={(e) => updateDish(index, { price: e.target.value })}
                />
              </label>
              <label>Calories per serving<input type="number" min="1" max="5000" step="1" placeholder="Optional" value={item.calories} onChange={e=>updateDish(index,{calories:e.target.value})}/></label>
              <label>Protein per serving (g)<input type="number" min="0" max="500" step="0.1" placeholder="Optional" value={item.proteinGrams} onChange={e=>updateDish(index,{proteinGrams:e.target.value})}/></label>
              <label className="inlineCheck"><input type="checkbox" checked={item.isHot} onChange={e=>updateDish(index,{isHot:e.target.checked})}/> Served hot</label>
              <fieldset>
                <legend>Dietary information</legend>
                {["Vegan", "Vegetarian", "Gluten-free"].map((tag) => (
                  <label className="inlineCheck" key={tag}>
                    <input
                      type="checkbox"
                      checked={item.diet.includes(tag)}
                      onChange={(e) =>
                        updateDish(index, {
                          diet: e.target.checked
                            ? [...item.diet, tag]
                            : item.diet.filter((x) => x !== tag),
                        })
                      }
                    />
                    {tag}
                  </label>
                ))}
              </fieldset>
              <label>
                Allergens
                <input
                  maxLength={300}
                  placeholder="e.g. milk, peanuts"
                  value={item.allergens}
                  onChange={(e) =>
                    updateDish(index, { allergens: e.target.value })
                  }
                />
              </label>
            </fieldset>
          ))}
          <button
            type="button"
            disabled={menu.length>=40}
            onClick={() => setMenu((current) => [...current, blankDish()])}
          >
            <Plus />
            Add menu item
          </button>
        </div>}
        {step===3 && <div className="signupReview">
          {preview && <img src={preview} alt="Restaurant cover"/>}
          <h3>{name} · {food}</h3>
          <p>{description}</p>
          <p>{address}, {area} · {hours}</p>
          <p>{lat}, {lon} · {stepFree?"Step-free entrance":"Entrance has a step"}</p>
          <h3>Menu ({menu.length})</h3>
          {menu.map((item,i)=><div className="row" key={i}><strong>{item.name}</strong><span>₹{Number(item.price).toFixed(2)}</span></div>)}
        </div>}
        <Notice message={issue || (step===3?a.error:"")}/>
        <div className="stepActions">
          {step>0 && <button type="button" disabled={a.busy} onClick={()=>goTo(step-1)}>Back</button>}
          <button type="submit" key={step} className="warm" disabled={a.busy}>
            {step<3?"Continue to "+steps[step+1]:a.busy?"Saving restaurant...":"Create restaurant profile"}
          </button>
        </div>
      </form>
    </section>
  );
}
function SampleDashboard() {
  const now=Date.now(),day=86400000;
  const events=(count:number)=>Array.from({length:count},(_,i)=>now-Math.round(i*179/Math.max(1,count-1))*day-(i%12)*3600000);
  const rows:Stats[]=[
    {id:'sample-1km',venue:'demo-restaurant',title:'Everyday walk',deal:'5% off',terms:'Sample dashboard campaign',capacity:50,remaining:17,start:now-30*day,end:now+30*day,status:'active',targetKm:1,discountPercent:5,validityDays:7,used:31,reservations:43,arrivals:38,reservationTimes:events(43),startedTimes:events(39),completedTimes:events(35),redeemedTimes:events(31),preorders:24,placed:4,preparing:3,ready:2,sharedWalkers:2,totalWalkDistance:62400,avgDistanceLeft:0.42},
    {id:'sample-2km',venue:'demo-restaurant',title:'Neighbourhood explorer',deal:'7% off',terms:'Sample dashboard campaign',capacity:40,remaining:14,start:now-30*day,end:now+30*day,status:'active',targetKm:2,discountPercent:7,validityDays:7,used:18,reservations:29,arrivals:24,reservationTimes:events(29),startedTimes:events(26),completedTimes:events(22),redeemedTimes:events(18),preorders:13,placed:2,preparing:2,ready:1,sharedWalkers:1,totalWalkDistance:58100,avgDistanceLeft:0.58},
    {id:'sample-4km',venue:'demo-restaurant',title:'Long walk reward',deal:'10% off',terms:'Sample dashboard campaign',capacity:30,remaining:16,start:now-30*day,end:now+30*day,status:'active',targetKm:4,discountPercent:10,validityDays:7,used:10,reservations:19,arrivals:14,reservationTimes:events(19),startedTimes:events(17),completedTimes:events(15),redeemedTimes:events(10),preorders:8,placed:1,preparing:1,ready:1,sharedWalkers:1,totalWalkDistance:49600,avgDistanceLeft:0.76}
  ];
  const metrics=[['Reservations','91'],['GPS arrivals','76'],['Redemptions','59'],['Conversion','65%'],['Preorders','45'],['Cooking now','6'],['Ready for pickup','4'],['Shared live walkers','4'],['Distance walked','170.10 km']];
  const queue=[['#2041','Garden grain bowl × 2','Preparing','4 min'],['#2042','Pumpkin soup','Ready','2 min'],['#2043','Paneer bowl + salad','Placed','8 min']];
  return <section className="sampleDashboard" aria-label="Demo restaurant dashboard">
    <div className="sampleIntro"><img src="/art/soup.jpg" alt=""/><div><span className="eyebrow"><Sparkles/> DEMO DATA · READ ONLY</span><h2>Demo Restaurant</h2><p>Bengaluru · Sample restaurant profile</p><p>All dashboard activity below is illustrative sample data; nothing is saved or changed.</p></div></div>
    <section className="slab demoPerformance"><h2>Restaurant performance</h2><p>Sample customer funnel and campaign activity</p><DashboardAnalytics rows={rows} demoView/></section>
    <section className="slab"><h2>Restaurant activity</h2><div className="metrics">{metrics.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div></section>
    <section className="slab demoQueue"><h2>Shared walkers and preorder queue</h2><p>Sample live activity · no real customer data</p>{queue.map(([id,item,status,eta])=><article className="row" key={id}><div><strong>{id} · {item}</strong><p>{status} · Estimated walker arrival in {eta}</p></div><span className="demoStatus">{status}</span></article>)}</section>
    <CouponResults rows={rows} demoView/>
  </section>
}

export function Merchant() {
  const [venue, setVenue] = useState(sessionStorage.getItem("venue") ?? ""),
    [showSample,setShowSample] = useState(false),
    profiles = useData<{ profiles: VenueRecord[] }>("/merchant/profile"),
    page = useLocation().pathname.split("/")[2] ?? "dashboard",
    a = useAction(),
    [copied, setCopied] = useState(false),
    [requested, setRequested] = useState("");
  const available = profiles.value?.profiles ?? [],
    activeVenue = available.find(v=>v.id===venue)?.id ?? available[0]?.id ?? "",
    d = useData<Stats[]>(
      activeVenue && !showSample ? "/merchant/dashboard?venue=" + activeVenue : null,
    ),
    rows = d.value ?? [],
    total = rows.reduce((acc, x) => acc + x.reservations, 0),
    used = rows.reduce((acc, x) => acc + x.used, 0),
    preorders = rows.reduce((acc, x) => acc + x.preorders, 0),
    sharedWalkers = rows.reduce((acc, x) => acc + x.sharedWalkers, 0),
    walked = rows.reduce((acc, x) => acc + x.totalWalkDistance, 0),
    cooking = rows.reduce((acc, x) => acc + x.preparing, 0),
    ready = rows.reduce((acc, x) => acc + x.ready, 0),
    selected = available.find((v) => v.id === activeVenue);
  useEffect(() => {
    if (activeVenue && activeVenue !== venue) {
      setVenue(activeVenue);
      sessionStorage.setItem("venue", activeVenue);
    }
  }, [activeVenue, venue]);
  useEffect(() => {
    if (!activeVenue || showSample || page!=="dashboard") return;
    let current=true;
    const timer = setInterval(() => {
      api<Stats[]>("/merchant/dashboard?venue="+activeVenue)
        .then(data=>{if(current)d.set(data)})
        .catch(()=>{if(current)d.reload()});
    }, 15000);
    return () => {current=false;clearInterval(timer)};
  }, [activeVenue,showSample,page]);
  return (
    <>
      <span className="eyebrow"><Store/> Restaurant dashboard</span>
      <h1>{showSample ? "Demo dashboard" : selected?.name ?? "Restaurant dashboard"}</h1>
      <Notice message={profiles.error}/>
      <div className="filters venueSwitcher">
        {available.length > 0 && <label>
            Manage restaurant
            <select
              value={activeVenue}
              onChange={(e) => {
                setShowSample(false);
                setVenue(e.target.value);
                sessionStorage.setItem("venue", e.target.value);
              }}
            >
              {available.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>}
          <button type="button" aria-pressed={showSample} onClick={()=>setShowSample(!showSample)}>
            <Sparkles/> {showSample ? "Hide demo restaurant" : "Show demo restaurant"}
          </button>
          {demo && activeVenue && !showSample && (
            <button
              onClick={() =>
                a.run(async () => {
                  await navigator.clipboard.writeText(
                    location.origin + "/merchant/redeem#room=" + room,
                  );
                  setCopied(true);
                })
              }
            >
              <Copy />
              {copied ? "Counter link copied" : "Copy demo counter link"}
            </button>
          )}
        </div>
      {showSample ? <SampleDashboard/> : !activeVenue ? (
        profiles.value ? <section className="slab">
          <h2>No restaurant profiles yet</h2>
          <p>Register your first restaurant or explore the demo dashboard above.</p>
          <Link className="btn warm" to="/merchant/signup">Register a restaurant</Link>
        </section> : !profiles.error && <div className="skeleton"/>
      ) : <>
      <div className="chips">
        {[
          ["dashboard", "Overview", BarChart3],
          ["campaigns", "Promotional coupons", Ticket],
          ["orders", "Preorders", Store],
          ["redeem", "Redeem", ScanLine],
          ["settings", "Settings", Settings],
        ].map(([k, t, I]) => {
          const Icon = I as typeof Store;
          return (
            <Link
              key={String(k)}
              className={"btn " + (page === k ? "active" : "")}
              to={"/merchant/" + k}
            >
              <Icon />
              {String(t)}
            </Link>
          );
        })}
      </div>
      <Notice message={d.error || a.error} />
      {!demo && d.error?.includes("approved merchant") && (
        <section className="slab">
          <h2>Request venue access</h2>
          <p>
            Your project administrator verifies venue ownership before enabling
            staff access.
          </p>
          <button
            disabled={a.busy || requested === activeVenue}
            onClick={() =>
              a.run(async () => {
                await api("/merchant/request", { venue: activeVenue });
                setRequested(activeVenue);
              })
            }
          >
            {requested === activeVenue ? "Request received" : "Request access"}
          </button>
        </section>
      )}
      {d.value &&
        (page === "orders" ? (
          <Orders key={activeVenue} venue={activeVenue} />
        ) : page === "redeem" ? (
          <Redeem key={activeVenue} venue={activeVenue} />
        ) : page === "campaigns" ? (
          <Campaigns
            key={activeVenue}
            venue={activeVenue}
            rows={rows}
            reload={d.reload}
          />
        ) : page === "settings" ? (
          <VenueSettings key={activeVenue} venue={activeVenue} />
        ) : (
          <section className="slab">
            <h2>Restaurant performance</h2>
            <p>Live customer funnel and campaign results</p>
            <DashboardAnalytics rows={rows}/>
            <div className="metrics">
              {[
                ["Reservations", total],
                ["GPS arrivals", rows.reduce((s, r) => s + r.arrivals, 0)],
                ["Redemptions", used],
                [
                  "Conversion",
                  total ? Math.round((100 * used) / total) + "%" : "—",
                ],
                ["Preorders", preorders],
                ["Cooking now", cooking],
                ["Ready for pickup", ready],
                ["Shared live walkers", sharedWalkers],
                ["Distance walked", (walked / 1000).toFixed(2) + " km"],
              ].map(([t, n]) => (
                <div key={t}>
                  <small>{t}</small>
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
            <button onClick={d.reload}>Refresh analytics</button>
            <Orders key={activeVenue} venue={activeVenue} overview/>
            <CouponResults rows={rows}/>
          </section>
        ))}
      </>}
    </>
  );
}
