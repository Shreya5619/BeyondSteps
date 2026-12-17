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
function PreorderPicker({
  menu,
  quantities,
  setQuantities,
}: {
  menu: ReturnType<typeof menuForVenue>;
  quantities: Record<string, number>;
  setQuantities: (value: Record<string, number>) => void;
}) {
  return (
    <section className="menuList">
      <h2>Preorder dishes</h2>
      <p>Select quantities for the dishes you want ready when you arrive.</p>
      {menu.map((item) => {
        const quantity = quantities[item.id] ?? 0;
        return (
          <article className="row" key={item.id}>
            <div>
              <b>{item.name}</b>
              <p>{item.description}</p>
              <small>
                ₹{item.price.toFixed(2)} ·{" "}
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
          {o.deal}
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
          {v.food.toUpperCase()} <i /> {v.area}
        </small>
        <h3>
          {v.name}
          <ChevronRight size={20} />
        </h3>
        <p>{o.title}</p>
        <small>
          {v.rating ? `${v.rating} stars` : "New restaurant"} ·{" "}
          {(metres(v, origin()) / 1000).toFixed(1)} km · {v.diet.join(", ")}
        </small>
      </Link>
    </article>
  );
}
export function Home() {
  const [error, setError] = useState("");
  function enter(role: "customer" | "restaurant", signup: boolean) {
    if (!auth) {
      if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
        sessionStorage.setItem("mode", "demo");
        location.assign(
          role === "customer"
            ? "/explore"
            : signup
              ? "/merchant/signup"
              : "/merchant/dashboard",
        );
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
    <section className="slab">
      <span className="eyebrow">WELCOME TO BEYONDSTEPS</span>
      <h1>Good food, better walks.</h1>
      <p>
        Discover neighbourhood restaurants or bring your restaurant to the
        community.
      </p>
      <div className="accountChoices">
        <section>
          <h2>Customers</h2>
          <p>Find nearby restaurants, menus and walking rewards.</p>
          <div className="actions">
            <button className="warm" onClick={() => enter("customer", false)}>
              Sign in
            </button>
            <button onClick={() => enter("customer", true)}>
              Create account
            </button>
          </div>
          {!auth &&
            (location.hostname === "localhost" ||
              location.hostname === "127.0.0.1") && (
              <p>
                Local development uses the demo workspace; real accounts are
                available on the hosted site.
              </p>
            )}
        </section>
        <section>
          <h2>Restaurants</h2>
          <p>Register your restaurant, menu and promotions.</p>
          <div className="actions">
            <button className="warm" onClick={() => enter("restaurant", false)}>
              Sign in
            </button>
            <button onClick={() => enter("restaurant", true)}>
              Sign up your restaurant
            </button>
          </div>
          {!auth &&
            (location.hostname === "localhost" ||
              location.hostname === "127.0.0.1") && (
              <p>
                Local restaurant profiles are saved in the demo workspace.
                Photo uploads require the hosted app.
              </p>
            )}
        </section>
      </div>
      <Link className="textLink" to="/demo">
        Explore the demo
      </Link>
      <Notice message={error} />
    </section>
  );
}
const sample = { lat: 12.9674, lon: 77.6372 };
function origin() {
  const saved = sessionStorage.getItem("origin");
  return saved ? (JSON.parse(saved) as typeof sample) : sample;
}
async function locate() {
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
  const catalog = useData<VenueRecord[]>("/venues"),
    leaders = useData<{ name: string; distance: number }[]>("/leaderboard");
  const items = (catalog.value ?? [])
    .filter(
      (v) =>
        (diet === "All diets" || v.diet.includes(diet)) &&
        (area === "All neighbourhoods" || v.area === area) &&
        (food === "All" || food === v.food) &&
        (!step || v.stepFree) &&
        (!saved || localStorage.getItem("saved:" + v.id) === "yes") &&
        (v.name + " " + v.special + " " + v.food)
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        offers?.some((o) => o.venue === v.id),
    )
    .sort((a, b) =>
      sort === "Rating" ? b.rating - a.rating : metres(a, loc) - metres(b, loc),
    );
  return (
    <>
      <span className="eyebrow">
        <Compass size={16} /> BENGALURU FIELD GUIDE
      </span>
      <h1>Explore restaurants</h1>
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
        {["All", "Coffee", "Bakery", "Kitchen", "Restaurant"].map((x) => (
          <button
            className={food === x ? "active" : ""}
            key={x}
            onClick={() => setFood(x)}
          >
            {x}
          </button>
        ))}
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
          <Card key={v.id} v={v} o={offers!.find((o) => o.venue === v.id)!} />
        ))}
      </div>
      {offers && !items.length && (
        <p>No matching restaurants. Try another filter.</p>
      )}
      <section className="slab">
        <h2>Walking leaderboard</h2>
        <Notice message={leaders.error || catalog.error} />
        {leaders.value?.length === 0 && <p>No recorded walks yet.</p>}
        <ol>
          {leaders.value?.map((r) => (
            <li key={r.name}>
              {r.name} · {(r.distance / 1000).toFixed(2)} km
            </li>
          ))}
        </ol>
      </section>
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
    [mode, setMode] = useState("walk"),
    [preorder, setPreorder] = useState(false),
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
  // When the customer is beyond the largest walking tier, keep the choice
  // focused on the best available reward instead of showing a list where
  // every tier is disabled.
  const highest = options[options.length - 1];
  const beyondMaxKm = !!preview && !!highest && preview.distance > highest.targetKm * 1000;
  const displayOptions = beyondMaxKm && highest ? [highest] : options;
  // A straight-line fallback still gives the visitor a usable route when the
  // AWS provider is temporarily unavailable. The distance rule remains active.
  const eligible = (o: Offer) =>
    mode === "counter" || (beyondMaxKm && o.id === highest?.id) || (preview && o.targetKm * 1000 >= preview.distance);
  const recommended = options.find(eligible),
    offer =
      options.find((o) => o.id === selected && eligible(o)) ?? recommended;
  const menu = menuForVenue(v);
  return (
    <>
      <Link to="/explore">Back to restaurants</Link>
      <div className="detail">
        <div>
          <Photo v={v} />
          <h1>{v.name}</h1>
          <p>{v.description}</p>
          <p>
            {v.address} · {v.area}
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
          <button onClick={() => a.run(async () => setFrom(await locate()))}>
            Use my location
          </button>
          <PreorderPicker
            menu={menu}
            quantities={quantities}
            setQuantities={setQuantities}
          />
          {v.menuItems && v.menuItems.length > 0 && (
            <section className="menuList">
              <h2>Menu</h2>
              {v.menuItems.map((item) => (
                <article className="row" key={item.id}>
                  <div>
                    <b>{item.name}</b>
                    <p>{item.description}</p>
                    <small>
                      ₹{item.price.toFixed(2)} ·{" "}
                      {item.diet.join(", ") || "Dietary tags not specified"} ·
                      Allergens: {item.allergens || "Not listed"}
                    </small>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
        <section>
          <h2>Choose a coupon</h2>
          <label>
            Participation
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="walk">Walk</option>
              <option value="counter">Accessible counter pickup</option>
            </select>
          </label>
          <p>Longer walks add a detour to reach the selected distance.</p>
          {displayOptions.map((o) => (
            <label className="row" key={o.id}>
              <input
                type="radio"
                name="coupon"
                disabled={!eligible(o)}
                checked={offer?.id === o.id}
                onChange={() => select(o.id)}
              />
              <span>
                {o.targetKm} km · {o.deal} · {o.remaining} left today{" "}
                {o === recommended
                  ? " · Recommended"
                  : !eligible(o) && preview
                    ? " · Walking route exceeds this tier or is unavailable"
                    : ""}
              </span>
            </label>
          ))}
          {offer && (
            <>
              <p>{offer.terms}</p>
              <p>
                Valid until{" "}
                {new Date(
                  Math.min(Date.now() + 7200000, offer.end),
                ).toLocaleTimeString()}{" "}
                if reserved now.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={preorder}
                  onChange={(e) => setPreorder(e.target.checked)}
                />{" "}
                Preorder {v.special}
              </label>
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
                        preorder,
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
                {mode === "walk" ? "Start journey now" : "Reserve offer"}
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
