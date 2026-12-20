import {RestaurantAssistant} from './assistant'
import {ArrowUpRight,Footprints as Walk,Utensils,TicketPercent,Activity,Route,HeartPulse,Leaf,CloudSnow,MapPinned,Bell,Database,BrainCircuit,ShieldCheck,Repeat2,Watch} from "lucide-react";
import React, { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  ChevronRight,
  CloudSun,
  Compass,
  Footprints,
  MapPin,
  Search,
  SlidersHorizontal,
  Snowflake,
  Store,
  Ticket,
  Wind,
  Map as MapIcon,
  List,
  LocateFixed,
} from "lucide-react";
import {
  venues,
  restaurantTypes, restaurantType,
  menuForVenue,
  metres,
  type Offer,
  type Venue,
  type VenueRecord,
} from "../../../packages/contracts/catalog";
import { api, auth, demo, useData, useAction } from "./client";
export const Atlas = lazy(() => import("./map"));
export function Notice({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="notice">
      {message}
    </p>
  ) : null;
}
export function PreorderPicker({
  menu,
  quantities,
  setQuantities,
  discountPercent=0,
}: {
  menu: ReturnType<typeof menuForVenue>;
  quantities: Record<string, number>;
  setQuantities: (value: Record<string, number>) => void;
  discountPercent?: number;
}) {
  const [query,search]=useState(""), [diet,filter]=useState(""), [sort,order]=useState(""),
    [limit,show]=useState(8), [selectedOnly,toggle]=useState(false);
  const diets=[...new Set(menu.flatMap(item=>item.diet))];
  const picked=menu.filter(item=>quantities[item.id]>0);
  const count=picked.reduce((n,item)=>n+quantities[item.id],0);
  const subtotal=picked.reduce((n,item)=>n+item.price*quantities[item.id],0);
  const preorderSavings=Math.round(subtotal*discountPercent)/100;
  const results=(selectedOnly?picked:menu).filter(item=>
    (!diet||item.diet.some(tag=>tag===diet)) &&
    [item.name,item.description,...item.diet].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  if(sort)results.sort((a,b)=>sort==="low"?a.price-b.price:b.price-a.price);
  function reset(){search("");filter("");toggle(false);show(8)}
  return (
    <section className="dishPicker">
      <div className="dishTools">
        <label><Search/><input type="search" aria-label="Search dishes" placeholder="Search dishes or ingredients" value={query}
          onChange={e=>{search(e.target.value);show(8)}}/></label>
        <select aria-label="Sort dishes" value={sort} onChange={e=>order(e.target.value)}>
          <option value="">Menu order</option><option value="low">Lowest price</option><option value="high">Highest price</option>
        </select>
      </div>
      <div className="chips">
        {["",...diets].map(tag=><button key={tag} type="button" aria-pressed={diet===tag}
          onClick={()=>{filter(tag);show(8)}}>{tag||"All diets"}</button>)}
        <button type="button" aria-pressed={selectedOnly} onClick={()=>toggle(!selectedOnly)}>Selected ({picked.length})</button>
      </div>
      <small role="status">{results.length} of {menu.length} dishes</small>
      {!results.length && <p>No dishes match. <button type="button" onClick={reset}>Clear filters</button></p>}
      {results.slice(0,limit).map((item) => {
        const quantity = quantities[item.id] ?? 0;
        return (
          <article className="row" data-picked={quantity>0} key={item.id}>
            <div>
              <b>{item.name}</b> <strong>₹{item.price}</strong>
              <p>{item.description}</p>
              <small>
                {item.diet.join(", ") || "Dietary tags not specified"} ·
                Allergens: {item.allergens || "Not listed"}
              </small>
              {(item.calories!==undefined||item.proteinGrams!==undefined||item.isHot)&&<small>{item.isHot?"Served hot · ":""}{item.calories!==undefined?`${item.calories} kcal · `:""}{item.proteinGrams!==undefined?`${item.proteinGrams} g protein`:""}{item.nutritionEstimated?" · Estimated nutrition":""}</small>}
              {item.nutritionEstimated&&<small>Nutrition figures are prototype estimates per serving; confirm ingredients and allergens with the restaurant.</small>}
            </div>
            <div className="quantity">
              <button
                type="button"
                aria-label={"Decrease " + item.name}
                disabled={!quantity}
                onClick={() =>
                  setQuantities({
                    ...quantities,
                    [item.id]: Math.max(0, quantity - 1),
                  })
                }
              >
                −
              </button>
              <strong>{quantity}</strong>
              <button
                type="button"
                disabled={quantity>=20 || (!quantity && picked.length>=20)}
                aria-label={"Increase " + item.name}
                onClick={() =>
                  setQuantities({
                    ...quantities,
                    [item.id]: Math.min(20, quantity + 1),
                  })
                }
              >
                +
              </button>
            </div>
          </article>
        );
      })}
      {results.length>limit && <button type="button" onClick={()=>show(limit+8)}>Show more dishes</button>}
      {picked.length>=20 && <p>Maximum of 20 different dishes per order.</p>}
      {!!count && <div className="basket" role="status">
        <b>{count} {count===1?"item":"items"} · Menu ₹{subtotal.toFixed(2)}{discountPercent>0?<> · Preorder saves ₹{preorderSavings.toFixed(2)} · Total ₹{(subtotal-preorderSavings).toFixed(2)}</>:""}</b>
        <button type="button" onClick={()=>{reset();toggle(true)}}>Review items</button>
      </div>}
    </section>
  );
}
export const moneyDate = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function Photo({ v }: { v: VenueRecord }) {
  return (
    <img
      className="photo"
      src={v.imageUrl ?? "/art/" + v.art + ".jpg"}
      alt={v.special}
    />
  );
}
export function Card({ v, o }: { v: VenueRecord; o: Offer }) {
  const [saved, setSaved] = useState(
    localStorage.getItem("saved:" + v.id) === "yes",
  );
  return (
    <article className="card">
      <div className="cardImage">
        <Link to={"/venue/" + v.id}>
          <Photo v={v} />
        </Link>
        <span className="deal">
          <Ticket size={14} />
          {o.discountPercent > 0 ? `Up to ${o.discountPercent}% off` : o.deal}
        </span>
        {(o.preorderDiscountPercent??0)>0&&<small className="preorderPromo">Extra {o.preorderDiscountPercent}% with preorder</small>}
        <button
          className={"heart " + (saved ? "selected" : "")}
          aria-label={(saved ? "Unsave " : "Save ") + v.name}
          aria-pressed={saved}
          onClick={() => {
            localStorage.setItem("saved:" + v.id, saved ? "no" : "yes");
            setSaved(!saved);
          }}
        >
          <Bookmark size={17} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <Link className="cardBody" to={"/venue/" + v.id}>
        <small>
          {restaurantType(v.food).toUpperCase()} <i /> {v.area}
        </small>
        <h3>
          {v.name}
          <ChevronRight size={20} />
        </h3>
        <p>{v.description?.trim() || `${restaurantType(v.food)} in ${v.area}`}</p>
        <small>
          {v.rating ? `★ ${v.rating}` : "New restaurant"} ·{" "}
          {(metres(v, origin()) / 1000).toFixed(1)} km · {v.diet.join(", ")}
        </small>
      </Link>
    </article>
  );
}
export function Home() {
  const [error, setError] = useState("");
  const [dailyWalk, setDailyWalk] = useState(12);
  const [awsWorkflow, setAwsWorkflow] = useState("discover");
  function enter(role: "customer" | "restaurant", signup: boolean) {
    if (!auth) {
      if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
        sessionStorage.setItem("mode", "demo");
        location.assign(role === "customer" ? "/explore" : signup ? "/merchant/signup" : "/merchant/dashboard");
        return;
      }
      setError("Authentication is not configured.");
      return;
    }
    sessionStorage.setItem("authRole", role);
    sessionStorage.setItem("authIntent", signup ? "signup" : "signin");
    auth
      .signinRedirect(
        signup ? { extraQueryParams: { screen_hint: "signup" } } : {},
      )
      .catch((e) => setError(e.message));
  }
  // A transparent estimate for the demo: 5 km/h is a typical walking pace.
  const dailyKm = dailyWalk * 5 / 60;
  const weeklyKm = dailyKm * 7;
  const yearlyKm = dailyKm * 365;
  const workflows:Record<string,{label:string,summary:string,active:string[]}> = {
    discover:{label:"Discover",summary:"A person searches naturally for a place, diet or discount. Cognito protects the session, Lambda asks Bedrock to interpret intent, and Amazon Location can calculate the pedestrian route.",active:["app","auth","api","lambda","bedrock","location","data"]},
    walk:{label:"Walk & earn",summary:"Track the same server-controlled walk on your phone or a paired Wear OS watch. Place an optional preorder on the way; Lambda stores journey and order state while Location supplies pedestrian routes and arrival checks.",active:["app","auth","api","lambda","location","data"]},
    redeem:{label:"Redeem",summary:"After the distance goal is reached, the service issues a short-lived coupon token. The restaurant portal confirms the redemption and the transaction is persisted atomically.",active:["restaurant","auth","api","lambda","data","s3"]},
    analytics:{label:"Analytics",summary:"Merchant dashboards read journey, order and redemption records. Scheduled EventBridge events run expiry and notification jobs; CloudWatch records Lambda health.",active:["restaurant","api","lambda","data","events","sns","monitor"]}
  };
  const currentWorkflow=workflows[awsWorkflow];
  return (
    <div className="landingPage">
      <div className="welcomeBar"><strong><img src="/icon.svg" width="40" height="40" alt=""/>BeyondSteps</strong><nav><a href="#story">The idea</a><a href="#journey">How it works</a><a href="#features">Features</a><a href="#aws">AWS architecture</a><a href="#partners">For restaurants <ArrowUpRight/></a><a href="/admin/roads">Admin Dashboard <ArrowUpRight/></a></nav><button className="topSignIn" type="button" onClick={()=>enter("customer",false)}>Sign in</button></div>
      <section className="cinemaHero"><div className="heroAtmosphere"/><div className="heroDevice" aria-label="BeyondSteps customer dashboard preview"><div className="laptopScreen"><div className="laptopBar"><span>BeyondSteps</span><span>Explore&nbsp;&nbsp; Coupons&nbsp;&nbsp; Profile</span></div><div className="laptopContent"><small>GOOD MORNING · BENGALURU</small><b>Where will you walk today?</b><div className="laptopSearch">⌕ Search restaurants or dishes</div><div className="laptopCards"><div><img src="/art/coffee.jpg" alt=""/><strong>Bean There</strong><span>1.2 km · 10% off</span></div><div><img src="/art/bakery.jpg" alt=""/><strong>Daily Bread</strong><span>0.8 km · 15% off</span></div></div></div></div><div className="laptopBase"/></div><div className="heroCopy"><h1>Your next meal<br/><em>is a good walk away.</em></h1><p>Discover a local reward, track the same journey on your phone or Wear OS, and preorder while you walk, giving the restaurant time to prepare before you arrive.</p><div className="heroActions"><button onClick={()=>enter("customer",true)}>Start your next step <ArrowUpRight/></button><button onClick={()=>enter("customer",false)}>Sign in</button></div><div className="heroHighlights" aria-label="BeyondSteps features"><span><Watch/> Wear OS tracking</span><span><Utensils/> Preorder on the way</span><span><TicketPercent/> Local rewards</span></div><Notice message={error}/></div><div className="floatingCoupon couponOne"><TicketPercent/><b>10% off</b><span>Walk 1.2 km</span></div><div className="floatingCoupon couponTwo"><Walk/><b>+ 12 min outside</b><span>A small win, today</span></div><div className="pathLine" aria-hidden="true"/></section>
      <section className="quietProblem" id="story"><small>THE EVERYDAY PROBLEM</small><h2>Our days got easier.<br/><em>Our bodies got still.</em></h2><p>Long screens, short commutes and winter mornings quietly turn movement into something we postpone. The hardest part is rarely the workout. It is finding a reason to begin.</p><div className="problemNotes"><span><Activity/> Sedentary routines</span><span><CloudSnow/> Seasonal inertia</span><span><HeartPulse/> Motivation that fades</span></div></section>
      <section className="smallChanges"><div className="smallChangesCopy"><small>MEET BEYONDSTEPS</small><h2>Small steps.<br/><em>Extraordinary change.</em></h2><p className="sectionLead">A healthier life doesn’t begin with a marathon. It begins with a choice to move a little more than you did yesterday.</p><p>BeyondSteps turns everyday destinations into reasons to get moving. A coffee with a friend, a neighbourhood bakery, a warm meal on a chilly winter evening — every journey becomes an opportunity to move more, discover more and live better.</p><p className="closingThought"><strong>Because the little extra you walk today can make a big difference tomorrow.</strong></p></div><div className="habitOrb"><div><b>One extra step.</b><span>Take the longer route. Enjoy the fresh air.</span></div><div><b>One healthier habit.</b><span>Make movement part of your everyday life.</span></div><div><b>One rewarding journey.</b><span>Discover new places and unlock real-world rewards.</span></div></div></section>
      <section className="journeySection" id="journey"><div className="sectionIntro"><small>THE BEYONDSTEPS LOOP</small><h2>A walk that gives<br/><em>something back.</em></h2></div><div className="journeySteps"><article><i>01</i><Compass/><h3>Discover</h3><p>Find a nearby restaurant and choose a reward and walking goal that fits your day.</p></article><article><i>02</i><Route/><h3>Walk</h3><p>Follow the journey on your phone or pair a Wear OS watch to keep the same walk in sync.</p></article><article><i>03</i><Utensils/><h3>Preorder</h3><p>Choose dishes on the way. Preordering is optional and lets the restaurant prepare ahead.</p></article><article><i>04</i><TicketPercent/><h3>Arrive & enjoy</h3><p>Reach the walking goal, confirm arrival and redeem your local reward.</p></article></div></section>
      <section className="winterSection"><div className="winterImage"><img src="/art/ember-evening.jpg" alt="Warm evening light in a neighbourhood restaurant"/><span>THE SEASON CAN BE A REASON</span></div><div><small>WINTER, REIMAGINED</small><h2>Cold mornings.<br/><em>Warm rewards.</em></h2><p>Winter is not a reason to stop moving. It is a reason to make the destination warmer: a favourite bowl, a new café, a table waiting at the end of a crisp walk.</p><button onClick={()=>enter("customer",true)}>Find a warm reward <ArrowUpRight/></button></div></section>
      <section className="calculatorSection"><div><small>MAKE THE MATH FEEL SMALL</small><h2>What does “a little more” add up to?</h2><p>Move the slider. See how one everyday choice compounds over time. No pressure, no perfect streak—just a useful next step.</p><label className="walkSlider">Extra walking each day <strong>{dailyWalk} minutes</strong><input type="range" min="5" max="45" step="1" value={dailyWalk} onChange={e=>setDailyWalk(Number(e.target.value))}/><span><b>5 min</b><b>45 min</b></span></label><small className="calculationNote">Estimate based on a steady 5 km/h walking pace.</small></div><div className="calculatorResult"><span>At {dailyWalk} extra minutes a day</span><strong>{weeklyKm.toFixed(1)} km</strong><small>in one week</small><div><b>{yearlyKm.toFixed(0)} km</b><span>over one year</span></div><em>Small enough to start. Big enough to notice.</em></div></section>
  
      <section className="comparisonSection"><small>BEYOND THE STEP COUNTER</small><h2>Not another number<br/><em>to keep up with.</em></h2><div className="comparisonTable"><div className="comparisonHead"><span>Traditional step tracker</span><b>BeyondSteps</b></div><div><span>Counts movement after it happens</span><b>Gives movement a destination</b></div><div><span>One-size-fits-all goals</span><b>Choose a pace and reward that fits your day</b></div><div><span>Vehicle travel invalidates activity</span><b>Vehicle travel simply doesn't earn walking credit</b></div><div><span>Entire journey verification</span><b>Intelligent segment-based verification</b></div><div><span>Progress ends at a dashboard</span><b>Progress ends at a local business</b></div><div><span>Motivation is abstract</span><b>Motivation is a meal, a place, a habit</b></div></div></section>
      <section className="restaurantStory" id="partners"><div><small>THE LOCAL BUSINESS LOOP</small><h2>More walkers.<br/><em>More regulars.</em></h2><p>BeyondSteps gives restaurants a reason to be part of a healthier neighbourhood. Publish a walking challenge, share a menu or create a limited-time offer that brings nearby people through the door. Preorders let customers send an order while they walk, giving your team time to prepare ahead and serve arrivals more smoothly.</p><div className="heroActions"><button type="button" onClick={()=>enter("restaurant",true)}>Restaurant sign up <ArrowUpRight/></button><button type="button" className="restaurantSignIn" onClick={()=>enter("restaurant",false)}>Restaurant sign in</button></div></div><div className="restaurantSteps"><article><span>01</span><b>Invite the walk</b><p>Set a distance goal and offer that feels right for your business.</p></article><article><span>02</span><b>Plan for the arrival</b><p>Preorders help customers secure their meal while your team prepares ahead and serves them better.</p></article><article><span>03</span><b>Learn and grow</b><p>Use campaign, order and journey insights to understand what brings people back.</p></article></div></section>
      <section className="featureShowcase" id="features" aria-labelledby="featureHeading">
        <div className="featureHeading"><div><small>THE WHOLE EXPERIENCE</small><h2 id="featureHeading">More than a walk.<br/><em>A world of possibilities.</em></h2></div><p>From the first spark of curiosity to your next favourite place. Everything you need to make every step count.</p></div>
        <div className="coreFeatureGrid">
          <article className="coreFeature featureDiscovery"><span className="featureIcon"><Compass/></span><small>01 · FIND YOUR NEXT FAVOURITE</small><h3>Good places.<br/>Great reasons to go.</h3><p>Explore nearby restaurants, cafés and bakeries on a map or in a list. Filter by cuisine, diet, distance and accessibility.</p><div className="featureTags"><span>Nearby discoveries</span><span>Your preferences</span><span>Map & list</span></div></article>
          <article className="coreFeature featureAssistant"><span className="featureIcon"><BrainCircuit/></span><small>02 · ASK. DISCOVER. GO.</small><h3>A little help finding<br/>just the right place.</h3><p>Tell the AI assistant what you’re in the mood for and turn everyday requests into restaurant discoveries.</p><div className="featurePrompt">“Find a cosy café for my next walk.”<ArrowUpRight/></div></article>
          {[
            {Icon:Route, label:"03 · THE JOURNEY", title:"Beyond the shortest path.", copy:"Preview a pedestrian route, follow your walking journey and verify your arrival at the destination."},
            {Icon:TicketPercent, label:"04 · THE REWARD", title:"Steps worth celebrating.", copy:"Unlock real-world coupons when you reach a walking goal. Keep rewards in your wallet and redeem them at the counter."},
            {Icon:Utensils, label:"05 · PREORDER", title:"Order while you walk.", copy:"Choose dishes on the way. The restaurant can prepare ahead, and eligible offers can include an extra preorder discount."},
            {Icon:Watch, label:"06 · WEAR OS", title:"Keep the walk on your wrist.", copy:"Pair a Wear OS watch with your signed-in journey, follow progress and sync location samples to the same server-verified walk."},
            {Icon:Activity, label:"07 · YOUR PROGRESS", title:"Keep the momentum going.", copy:"Follow your progress and explore the leaderboard for another reason to make movement part of your day."},
            {Icon:Store, label:"08 · LOCAL BUSINESSES", title:"Turn walkers into regulars.", copy:"Manage menus, publish offers and walking challenges, confirm redemptions and explore campaign and journey insights."},
            {Icon:ShieldCheck, label:"09 · ROAD INTELLIGENCE", title:"See the streets more clearly.", copy:"Explore road signals and feedback in the Road Intelligence dashboard to understand the places people walk."},
            {Icon:Route, label:"10 · PAST ROUTES", title:"Review the journey, not just the number.", copy:"Administrators can inspect completed route trails alongside GPS quality, distance, speed and verification details."},
          ].map(({Icon,label,title,copy})=><article className="coreFeature" key={label}><span className="featureIcon"><Icon/></span><small>{label}</small><h3>{title}</h3><p>{copy}</p></article>)}
        </div>
        <div className="featureClosing"><span>A destination. A little movement. Something to look forward to.</span><button onClick={()=>enter("customer",true)}>Find your next step <ArrowUpRight/></button></div>
      </section>
<section className="awsSection" id="aws"><div className="sectionIntro"><small>IMPLEMENTED AWS ARCHITECTURE</small><h2>Every step, powered<br/><em>by intelligence.</em></h2><p>Explore the real path behind BeyondSteps. Select a workflow to see only its active data flow while the complete architecture remains visible.</p></div><div className="awsTabs" role="tablist" aria-label="AWS workflows">{Object.entries(workflows).map(([key,w])=><button key={key} role="tab" aria-selected={awsWorkflow===key} className={awsWorkflow===key?"active":""} onClick={()=>setAwsWorkflow(key)}>{w.label}</button>)}</div><div className="awsWorkflowNote" role="status"><b>{currentWorkflow.label}</b><span>{currentWorkflow.summary}</span></div><div className="awsCloudBoundary"><span className="cloudLabel">AWS CLOUD · BEYONDSTEPS REGION</span><div className="awsFlow"><div className="awsFlowRow"><div className={'awsBox appBox '+(currentWorkflow.active.includes("app")?"isActive":"isDim")}><b>BeyondSteps clients</b><span>Web app + Wear OS companion</span></div><i>→</i><div className={'awsBox '+(currentWorkflow.active.includes("auth")?"isActive":"isDim")}><b>Amazon Cognito</b><span>OIDC + PKCE identity</span></div><i>→</i><div className={'awsBox '+(currentWorkflow.active.includes("api")?"isActive":"isDim")}><b>API Gateway</b><span>JWT-protected HTTP API</span></div><i>→</i><div className={'awsBox lambdaBox '+(currentWorkflow.active.includes("lambda")?"isActive":"isDim")}><b>AWS Lambda</b><span>Transaction and journey engine</span></div></div><div className="awsBranches"><article className={currentWorkflow.active.includes("data")?"isActive":"isDim"}><Database/><b>DynamoDB</b><span>Operational state: offers, journeys, inventory, tokens and road signals.</span><small>IMPLEMENTED</small></article><article className={currentWorkflow.active.includes("location")?"isActive":"isDim"}><MapPinned/><b>Amazon Location</b><span>Browser maps and pedestrian route calculations with arrival signals.</span><small>IMPLEMENTED</small></article><article className={currentWorkflow.active.includes("bedrock")?"isActive":"isDim"}><BrainCircuit/><b>Amazon Bedrock</b><span>Nova-powered interpretation of restaurant discovery requests.</span><small>IMPLEMENTED</small></article><article className={currentWorkflow.active.includes("events")?"isActive":"isDim"}><Bell/><b>EventBridge + Web Push</b><span>Scheduled expiry, campaign and re-engagement notifications.</span><small>IMPLEMENTED</small></article><article className={currentWorkflow.active.includes("s3")?"isActive":"isDim"}><Leaf/><b>Amazon S3</b><span>Encrypted restaurant photo storage with signed access.</span><small>IMPLEMENTED</small></article><article className={currentWorkflow.active.includes("monitor")?"isActive":"isDim"}><Activity/><b>CloudWatch</b><span>Lambda logs and invocation-failure alarm.</span><small>IMPLEMENTED</small></article></div></div></div><p className="awsBoundaryNote"><span/> Unselected services stay visible but dimmed. No planned integrations are shown as live.</p></section>
      <section className="impactSection"><div><small>WHY IT MATTERS</small><h2>A healthier habit can<br/><em>move a whole neighbourhood</em></h2></div><div className="impactGrid"><article><HeartPulse/><b>Social</b><span>Make daily movement approachable, joyful and shared.</span></article><article><Leaf/><b>Environmental</b><span>Make short local trips more walkable before reaching for a vehicle.</span></article><article><Utensils/><b>Local business</b><span>Help independent restaurants earn attention from nearby walkers.</span></article></div></section>
      <section className="closingSection"><small>YOUR NEXT STEP IS ALREADY HERE</small><h2>Your healthier tomorrow<br/>starts with <em>your next step.</em></h2><p>Choose a small walk. Let the rest unfold.</p><button onClick={()=>enter("customer",true)}>Begin with BeyondSteps <ArrowUpRight/></button><Notice message={error}/></section>
      <section className="adminLink"><small>Road intelligence and project tools</small><button onClick={()=>{if(auth){auth.getUser().then(user=>{if(user&&!user.expired){sessionStorage.setItem("mode","live");location.assign("/admin/roads")}else{sessionStorage.setItem("adminPreview","true");location.assign("/admin/roads")}}).catch(()=>{sessionStorage.setItem("adminPreview","true");location.assign("/admin/roads")})}else{sessionStorage.setItem("mode","demo");location.assign("/admin/roads")}}}>Open Admin Dashboard</button></section>
    </div>
  );
}
const sample = { lat: 12.9674, lon: 77.6372 };
function origin() {
  const saved = sessionStorage.getItem("origin");
  return saved ? (JSON.parse(saved) as typeof sample) : sample;
}
export async function locate() {
  const p = await new Promise<GeolocationPosition>((yes, no) =>
    navigator.geolocation.getCurrentPosition(yes, no, { timeout: 12000 }),
  );
  const point = { lat: p.coords.latitude, lon: p.coords.longitude };
  sessionStorage.setItem("origin", JSON.stringify(point));
  return point;
}
export function Explore() {
  const [area, setArea] = useState("All neighbourhoods"),
    [food, setFood] = useState("All"),
    [query, setQuery] = useState(""),
    [step, setStep] = useState(false),
    [saved, setSaved] = useState(false),
    [map, setMap] = useState(true),
    [loc, setLoc] = useState(origin),
    [sort, setSort] = useState("Distance"),
    [diet, setDiet] = useState("All diets"),
    [msg, setMsg] = useState("");
  useEffect(() => {
    if (!navigator.geolocation) return;
    let active = true;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!active) return;
        const point = { lat: p.coords.latitude, lon: p.coords.longitude };
        sessionStorage.setItem("origin", JSON.stringify(point));
        setLoc(point);
        setMsg("Showing restaurants near your current location.");
      },
      () => {
        if (active)
          setMsg(
            "Location permission was not granted. Showing the sample starting point.",
          );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    );
    return () => {
      active = false;
    };
  }, []);
  const { value: offers, error } = useData<Offer[]>("/offers");
  const c = useData("/conditions?area=" + encodeURIComponent(area));
  const catalog = useData<VenueRecord[]>("/venues");
  const bestOffers = new Map<string,Offer>();
  for(const offer of offers ?? []){
    const best=bestOffers.get(offer.venue);
    if(!best || offer.discountPercent > best.discountPercent) bestOffers.set(offer.venue,offer);
  }
  const items = (catalog.value ?? [])
    .filter(
      (v) =>
        (diet === "All diets" || v.diet.includes(diet)) &&
        (area === "All neighbourhoods" || v.area === area) &&
        (food === "All" || food === restaurantType(v.food)) &&
        (!step || v.stepFree) &&
        (!saved || localStorage.getItem("saved:" + v.id) === "yes") &&
        (v.name + " " + v.special + " " + v.food + " " + restaurantType(v.food))
          .toLowerCase().replaceAll("é","e")
          .includes(query.toLowerCase().replaceAll("é","e")) &&
        bestOffers.has(v.id),
    )
    .sort((a, b) =>
      sort === "Rating" ? b.rating - a.rating : metres(a, loc) - metres(b, loc),
    );
  return (
    <>
      <span className="eyebrow">
        <Compass size={16} /> FIELD GUIDE
      </span>
      <h1>Explore <em>restaurants</em></h1>
      <RestaurantAssistant/>
      <div className="filters">
        <label className="search">
          <Search />
          <input
            aria-label="Search restaurants"
            placeholder="Search restaurants or dishes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Neighbourhood"
          value={area}
          onChange={(e) => setArea(e.target.value)}
        >
          {[
            "All neighbourhoods",
            ...Array.from(
              new Set((catalog.value ?? []).map((v) => v.area)),
            ).sort(),
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button onClick={() => setMap(!map)}>
          {map ? <List /> : <MapIcon />}
          {map ? "List" : "Map"}
        </button>
        <button
          onClick={() =>
            navigator.geolocation
              ? navigator.geolocation.getCurrentPosition(
                  (p) => {
                    const point = {
                      lat: p.coords.latitude,
                      lon: p.coords.longitude,
                    };
                    sessionStorage.setItem("origin", JSON.stringify(point));
                    setLoc(point);
                    setMsg("Sorted by approximate proximity.");
                  },
                  () =>
                    setMsg(
                      "Location unavailable. Choose a neighbourhood above.",
                    ),
                )
              : setMsg("Choose a neighbourhood above.")
          }
        >
          <LocateFixed />
          Near me
        </button>
      </div>
      <div className="chips">
        <label>
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {["Distance", "Rating"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Diet
          <select value={diet} onChange={(e) => setDiet(e.target.value)}>
            {["All diets", "Vegan", "Vegetarian", "Gluten-free"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="categoryFilter">
          Type
          <select aria-label="Restaurant type" value={food} onChange={(e) => setFood(e.target.value)}>
            {["All", ...restaurantTypes].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <button aria-pressed={step} onClick={() => setStep(!step)}>
          <SlidersHorizontal />
          Step-free
        </button>
        <button aria-pressed={saved} onClick={() => setSaved(!saved)}>
          <Bookmark />
          Saved
        </button>
      </div>
      <p>
        {msg ||
          (!sessionStorage.getItem("origin")
            ? "Distances from the sample Indiranagar starting point. Use Near me for your location."
            : "Distances from your last selected location.")}
      </p>
      <p>
        {area === "All neighbourhoods" ? "All neighbourhoods" : area} ·{" "}
        {c.value?.temp ?? "—"}°C · AQI {c.value?.aqi ?? "—"} ·{" "}
        {c.value?.source ?? "Loading conditions"}{" "}
        {c.value?.time && new Date(c.value.time).toLocaleString()}{" "}
        {c.value?.stale && "· stale"}
      </p>
      <Notice message={error} />
      {map && (
        <Suspense fallback={<div className="skeleton" />}>
          <Atlas items={items} position={loc} />
        </Suspense>
      )}
      <div className="cards">
        {items.map((v) => (
          <Card key={v.id} v={v} o={bestOffers.get(v.id)!} />
        ))}
      </div>
      {offers && !items.length && (
        <p>No matching restaurants. Try another filter.</p>
      )}
      <Notice message={catalog.error}/>
    </>
  );
}
export function Detail() {
  const { id } = useParams(),
    nav = useNavigate(),
    venue = useData<VenueRecord>("/venue/" + id),
    v = venue.value,
    offers = useData<Offer[]>("/offers"),
    a = useAction();
  const [from, setFrom] = useState(origin),
    [preview, setPreview] = useState<any>(),
    [error, setError] = useState(""),
    [selected, select] = useState(""),
    mode = "walk",
    [share, setShare] = useState(false),
    [quantities, setQuantities] = useState<Record<string, number>>({});
  React.useEffect(() => {
    let current = true;
    setPreview(undefined);
    setError("");
    api("/routes/preview", { venue: id, from })
      .then((p) => {
        if (current) setPreview(p);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [id, from]);
  if (!v)
    return venue.error ? (
      <>
        <h1>Restaurant unavailable</h1>
        <Notice message={venue.error} />
      </>
    ) : (
      <div className="skeleton" />
    );
  const options = (offers.value ?? [])
    .filter((o) => o.venue === id)
    .sort((a, b) => a.targetKm - b.targetKm);
  const availableOptions = options.filter((o) => o.remaining > 0);
  // Recommend the closest walking goal that covers the estimated route;
  // if none does, recommend the longest available walk reward.
  const recommended = availableOptions.find((o) => !preview || o.targetKm * 1000 >= preview.distance)
    ?? availableOptions[availableOptions.length - 1];
  const offer = availableOptions.find((o) => o.id === selected) ?? recommended;
  const menu = menuForVenue(v);
  return (
    <>
      <Link className="textLink" to="/explore">← Back to restaurants</Link>
      <div className="venueIntro">
          <Photo v={v} />
          <div><span className="eyebrow"><Utensils/> {restaurantType(v.food)} · {v.area}</span>
          <h1>{v.name}</h1>
          <p>{v.description}</p>
          <p>
            <MapPin/> {v.address}
          </p>
          <p>
            {v.hours ?? "08:00-20:00"} ·{" "}
            {v.rating ? `${v.rating} stars` : "New restaurant"} ·{" "}
            {v.diet.join(", ")}
          </p>
          <p>
            {preview
              ? (preview.distance / 1000).toFixed(2) + " km · " + preview.source
              : "Checking distance..."}
          </p>
          <p>
            {sessionStorage.getItem("origin")
              ? "From your selected location"
              : "From the sample Indiranagar starting point"}
          </p>
          </div>
      </div>
      <div className="detail venueMenu">
        <div>
          <span className="eyebrow">Optional preorder</span>
          <h2>On the menu</h2>
          <a className="textLink" href="#coupons">Jump to coupons ↓</a>
          <p>Buy a coupon to save your dishes. Your order goes to the kitchen when you start your walk.</p>
          <PreorderPicker
            menu={menu}
            quantities={quantities}
            setQuantities={setQuantities}
            discountPercent={offer?.preorderDiscountPercent??0}
          />
    
        </div>
        <section id="coupons">
          <span className="eyebrow"><Ticket/> Walking rewards</span>
          <h2>Choose a coupon</h2>

          <p>Choose your walking goal. Longer routes may include a detour.</p>
          {options.map((o) => (
            <label className={`couponChoice${o.remaining <= 0 ? " soldOut" : ""}${recommended?.id === o.id ? " recommended" : ""}`} key={o.id}>
              <input
                type="radio"
                name="coupon"
                disabled={o.remaining <= 0}
                checked={offer?.id === o.id}
                onChange={() => select(o.id)}
              />
              <strong className="offerStamp">{o.deal}</strong>
              <span className="goal">
                <b><Footprints/> {o.targetKm} km walk</b>
                <small>{o.remaining} left today</small>
                {(o.preorderDiscountPercent??0)>0&&<small>Extra {o.preorderDiscountPercent}% off with preorder</small>}
                {o === recommended && <em>Recommended</em>}
                {o.remaining <= 0 && <small>Sold out for today</small>}
              </span>
            </label>
          ))}
          {offer && (
            <>
              <details className="couponTerms"><summary>Coupon terms</summary><p>{offer.terms.replace(" Counter pickup remains available as an accessible alternative.","")}</p></details>
              <p className="validity">Valid for {offer.validityDays??7} days from purchase. Start your walk within this period; a separate journey window is calculated when you begin.</p>
              {mode === "walk" && (
                <label>
                  <input
                    type="checkbox"
                    checked={share}
                    onChange={(e) => setShare(e.target.checked)}
                  />{" "}
                  Share my current location with {v.name} during the walk
                </label>
              )}
              <button
                className="warm"
                disabled={a.busy}
                onClick={() =>
                  a.run(async () => {
                    const key = "reserve:" + offer.id + mode;
                    const token =
                      sessionStorage.getItem(key) ?? crypto.randomUUID();
                    sessionStorage.setItem(key, token);
                    const preorderItems = Object.entries(quantities)
                      .filter(([, quantity]) => quantity > 0)
                      .map(([item, quantity]) => ({ id: item, quantity }));
                    const j = await api(
                      "/journeys",
                      {
                        offer: offer.id,
                        mode,
                        preorder: preorderItems.length>0,
                        preorderItems,
                        share: share && mode === "walk",
                      },
                      token,
                    );
                    sessionStorage.removeItem(key);
                    nav("/journey/" + j.id);
                  })
                }
              >
                Buy coupon
              </button>
            </>
          )}
          {!offer && <p>No active coupons for this restaurant yet.</p>}
          <Notice message={error || offers.error || venue.error || a.error} />
        </section>
      </div>
    </>
  );
}
