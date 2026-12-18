import {RestaurantAssistant} from './assistant'
import {ArrowUpRight,Footprints as Walk,Utensils,TicketPercent} from "lucide-react";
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
}: {
  menu: ReturnType<typeof menuForVenue>;
  quantities: Record<string, number>;
  setQuantities: (value: Record<string, number>) => void;
}) {
  const [query,search]=useState(""), [diet,filter]=useState(""), [sort,order]=useState(""),
    [limit,show]=useState(8), [selectedOnly,toggle]=useState(false);
  const diets=[...new Set(menu.flatMap(item=>item.diet))];
  const picked=menu.filter(item=>quantities[item.id]>0);
  const count=picked.reduce((n,item)=>n+quantities[item.id],0);
  const subtotal=picked.reduce((n,item)=>n+item.price*quantities[item.id],0);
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
        <b>{count} {count===1?"item":"items"} · ₹{subtotal.toFixed(2)} before discount</b>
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
        <p>{o.title}</p>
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
  function enter(role: "customer" | "restaurant" | "admin", signup: boolean) {
    if (!auth) {
      if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
        sessionStorage.setItem("mode", "demo");
        location.assign(role === "customer" ? "/explore" : role === "admin" ? "/admin/roads" : signup ? "/merchant/signup" : "/merchant/dashboard");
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
  return (
    <>
      <div className="welcomeBar">
        <strong><img src="/icon.svg" width="40" height="40" alt=""/>BeyondSteps</strong>
        <a href="#how">How it works</a>
        <a href="#partners">For restaurants <ArrowUpRight/></a>
      </div>
      <div className="accountChoices welcome">
        <section>
          <small><Walk/> Walking rewards in Bengaluru</small>
          <h1>Walk to your<br/><em>next bite.</em></h1>
          <p>Find a neighbourhood restaurant, choose a walking distance and earn a discount when you arrive.</p>
          <div>
            <button onClick={()=>enter("customer",true)}>Create account <ArrowUpRight/></button>
            <button onClick={()=>enter("customer",false)}>Sign in</button>
          </div>
          <Notice message={error}/>
        </section>
        <img src="/art/walk.png" alt="A walker following a route to a leafy Bengaluru café"/>
        <div id="how">
          <h2>How it works</h2>
          <div>
            <article><Utensils/><h3>Pick a restaurant</h3>Browse nearby menus and choose a coupon for your walk.</article>
            <article><Walk/><h3>Follow your route</h3>Preview the path and start GPS tracking when you’re ready.</article>
            <article><TicketPercent/><h3>Enjoy your reward</h3>Meet the distance goal, confirm arrival and show your QR code.</article>
          </div>
        </div>
        <section id="partners">
          <h2>Run a restaurant?</h2>
          <p>Share your menu and offer walking rewards to people nearby.</p>
          <div>
            <button onClick={()=>enter("restaurant",true)}>Sign up your restaurant <ArrowUpRight/></button>
            <button onClick={()=>enter("restaurant",false)}>Sign in</button>
          </div>
          <Notice message={error}/>
        </section>
        <section><small>Admin</small><h2>Road Intelligence</h2><p>Review reported road segments and completed walking sessions.</p><button onClick={()=>{if(auth)enter("admin",false);else{sessionStorage.setItem("adminPreview","true");location.assign("/admin/roads")}}}>Open admin dashboard</button></section>
      </div>
    </>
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
        <Compass size={16} /> BENGALURU FIELD GUIDE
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
                {o === recommended && <em>Recommended</em>}
                {o.remaining <= 0 && <small>Sold out for today</small>}
              </span>
            </label>
          ))}
          {offer && (
            <>
              <details className="couponTerms"><summary>Coupon terms</summary><p>{offer.terms.replace(" Counter pickup remains available as an accessible alternative.","")}</p></details>
              <p className="validity">
                Valid until{" "}
                {new Date(
                  Math.min(Date.now() + 7200000, offer.end),
                ).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})} if bought now.
              </p>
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
