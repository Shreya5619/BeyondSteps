import { useEffect, useRef, useState } from "react";
import { useLocation, Link, useNavigate } from "react-router-dom";
import {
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
  venues,
  type Offer,
  type VenueRecord,
} from "../../../packages/contracts/catalog";
import { api, demo, room, useData, useAction } from "./client";
import { Atlas, Notice } from "./discover";
import { parseMapLocation } from "./location";
type Stats = Offer & { used: number; reservations: number; arrivals: number; preorders:number; placed:number; preparing:number; ready:number; sharedWalkers:number; totalWalkDistance:number; avgDistanceLeft:number };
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
        </div>
      )}
      <Notice message={a.error} />
    </section>
  );
}
const date = (n: number) => new Date(n).toISOString().slice(0, 10);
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
    start: date(Date.now()),
    end: date(Date.now() + 30 * 86400000),
    status: "active",
  });
  const [f, set] = useState(blank),
    [preview, setPreview] = useState(false),
    a = useAction();
  return (
    <section className="slab">
      <h2>Campaigns</h2>
      {rows.map((o) => (
        <div className="row" key={o.id}>
          <span>
            {o.targetKm} km · {o.deal} · {o.title} · {o.status} · {o.remaining}{" "}
            left
          </span>
          <button
            onClick={() => {
              set({ ...o, start: date(o.start), end: date(o.end) });
              setPreview(false);
            }}
          >
            Edit campaign
          </button>
        </div>
      ))}
      <h3>{f.id ? "Edit campaign" : "Create campaign"}</h3>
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
                  capacity: "Total inventory",
                  targetKm: "Walking distance target (km)",
                  start: "Start date (UTC)",
                  end: "End date (UTC, exclusive)",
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
                value={f[k]}
                onChange={(e) => {
                  set({
                    ...f,
                    [k]:
                      k === "capacity"
                        ? Number(e.target.value)
                        : e.target.value,
                  });
                  setPreview(false);
                }}
              />
            </label>
          ),
        )}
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
            {f.terms} · {f.capacity} coupons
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
                  start: Date.parse(f.start),
                  end: Date.parse(f.end),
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
    a = useAction(),
    [saved, setSaved] = useState(false);
  return (
    <section className="slab">
      <h2>Venue settings</h2>
      {d.value && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            a.run(async () => {
              await api("/merchant/settings", { venue, ...data });
              setSaved(true);
            });
          }}
        >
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
      <Notice message={d.error || a.error} />
    </section>
  );
}
function Orders({ venue }: { venue: string }) {
  const path = "/merchant/orders?venue=" + venue,
    d = useData<any[]>(path),
    profiles = useData<VenueRecord[]>("/venues"),
    a = useAction();
  useEffect(() => {
    const timer = setInterval(
      () =>
        api(path)
          .then(d.set)
          .catch(() => {}),
      10000,
    );
    return () => clearInterval(timer);
  }, [path]);
  return (
    <section className="slab">
      <h2>Preorders and incoming walkers</h2>
      <Notice message={d.error || a.error} />
      {d.value?.length === 0 && <p>No incoming orders or shared locations.</p>}
      {d.value?.map((j) => {
        const next = j.order && (
          {
            Placed: "Preparing",
            Preparing: "Ready",
            Ready: "Collected",
          } as Record<string, string>
        )[j.order.status];
        return (
          <article className="row" key={j.id}>
            <div>
              <b>{j.order ? j.order.items.map((item: any) => `${item.name} × ${item.quantity}`).join(", ") : "Incoming walker"}</b>
              {j.order && <p>#{j.id.slice(0, 8)} · Cooking stage: <b>{j.order.status}</b> · {j.state}</p>}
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
              {!j.location && j.order && <p>Live map unavailable until the customer enables “Share location with restaurant”.</p>}
              {j.route?.line && <Atlas items={profiles.value?.filter(v => v.id === venue) ?? []} line={j.route.line} position={j.location ?? undefined} />}
              {j.etaMinutes && <p>Estimated arrival: {j.etaMinutes} minutes</p>}
            </div>
            {next && !["cancelled", "expired"].includes(j.state) && (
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
};
const blankDish = (): MenuDraft => ({
  name: "",
  description: "",
  price: "",
  diet: [],
  allergens: "",
});
export function RestaurantSignup() {
  const navigate = useNavigate(),
    profile = useData<{ profiles: VenueRecord[] }>("/merchant/profile"),
    a = useAction(),
    [name, setName] = useState(""),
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
    const p = await new Promise<GeolocationPosition>((yes, no) =>
      navigator.geolocation.getCurrentPosition(yes, no, { timeout: 12000 }),
    );
    setLat(String(p.coords.latitude));
    setLon(String(p.coords.longitude));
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
      {demo && (
        <p>
          Local profiles are saved in this demo workspace. Restaurant photo
          uploads are available on the hosted app.
        </p>
      )}
      <Notice message={profile.error || a.error} />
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
      <form
        className="restaurantForm"
        onSubmit={(event) => {
          event.preventDefault();
          a.run(async () => {
            if (!demo && !file) throw Error("Choose a restaurant photo.");
            if (file && !demo && (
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
              description,
              area,
              address,
              hours,
              lat: Number(lat),
              lon: Number(lon),
              stepFree,
              ...(imageKey ? { imageKey } : {}),
              menuItems: menu.map((item) => ({
                ...item,
                price: Number(item.price),
              })),
            });
            sessionStorage.setItem("venue", created.id);
            navigate("/merchant/dashboard");
          });
        }}
      >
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
          About the restaurant
          <textarea
            required
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {!demo && (
          <label>
            Restaurant photo
            <input
              required
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
        )}
        {preview && !demo && (
          <img
            className="restaurantPreview"
            src={preview}
            alt="Restaurant photo preview"
          />
        )}
        <label>
          Neighbourhood
          <input
            required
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
        <button type="button" onClick={applyMapLocation}>
          Fill coordinates from map
        </button>
        {locationMessage && <p role="status">{locationMessage}</p>}
        <div className="locationFields">
          <label>
            Latitude
            <input
              required
              type="number"
              min="-90"
              max="90"
              step="any"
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
              value={lon}
              onChange={(e) => setLon(e.target.value)}
            />
          </label>
          <button type="button" onClick={() => a.run(currentLocation)}>
            <LocateFixed />
            Use my location
          </button>
        </div>
        <label className="inlineCheck">
          <input
            type="checkbox"
            checked={stepFree}
            onChange={(e) => setStepFree(e.target.checked)}
          />{" "}
          Step-free entrance
        </label>
        <div className="menuEditor">
          <h2>Menu items</h2>
          {menu.map((item, index) => (
            <fieldset className="menuItem" key={index}>
              <legend>Item {index + 1}</legend>
              <button
                type="button"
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
            onClick={() => setMenu((current) => [...current, blankDish()])}
          >
            <Plus />
            Add menu item
          </button>
        </div>
        <button className="warm" disabled={a.busy}>
          {a.busy ? "Saving restaurant..." : "Create restaurant profile"}
        </button>
      </form>
    </section>
  );
}
export function Merchant() {
  const [venue, setVenue] = useState(
      sessionStorage.getItem("venue") ?? (demo ? "ember" : ""),
    ),
    catalog = useData<VenueRecord[]>("/venues"),
    profiles = useData<{ profiles: VenueRecord[] }>(
      demo ? null : "/merchant/profile",
    ),
    page = useLocation().pathname.split("/")[2] ?? "dashboard",
    a = useAction(),
    [copied, setCopied] = useState(false),
    [requested, setRequested] = useState("");
  const owned = profiles.value?.profiles ?? [],
    available = demo ? catalog.value ?? venues : owned,
    activeVenue = demo
      ? venue
      : profiles.value
        ? owned.some((v) => v.id === venue)
          ? venue
          : (owned[0]?.id ??
            (available.some((v) => v.id === venue)
              ? venue
              : (available[0]?.id ?? "")))
        : "",
    d = useData<Stats[]>(
      activeVenue ? "/merchant/dashboard?venue=" + activeVenue : null,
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
    if (!activeVenue) return;
    const timer = setInterval(() => d.reload(), 15000);
    return () => clearInterval(timer);
  }, [activeVenue]);
  return (
    <>
      <span className="eyebrow">
        <Store />
        RESTAURANT PORTAL
      </span>
      <span className="eyebrow"><Store/> Restaurant dashboard</span>
      <h1>{selected?.name ?? "Restaurant dashboard"}</h1>
      {!demo && profiles.value?.profiles.length === 0 && (
        <section className="slab">
          <h2>No restaurant profiles yet</h2>
          <p>Register your first restaurant to manage its menu and offers.</p>
          <Link className="btn warm" to="/merchant/signup">
            Register a restaurant
          </Link>
        </section>
      )}
      {available.length > 0 && (
        <div className="filters">
          <label>
            Manage restaurant
            <select
              value={activeVenue}
              onChange={(e) => {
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
          </label>
          {demo && (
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
      )}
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
            <h2>Campaign performance</h2>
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
            {rows.map((o) => (
              <div className="row" key={o.id}>
                <b>{o.title}</b>
                <span>
                  {o.used} redeemed / {o.reservations} reserved
                </span>
                <progress max={Math.max(1, o.reservations)} value={o.used} />
              </div>
            ))}
            <button onClick={d.reload}>Refresh analytics</button>
          </section>
        ))}
    </>
  );
}
