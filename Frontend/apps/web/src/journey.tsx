import { Suspense, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import {
  ArrowRight,
  Footprints,
  MapPin,
  Sparkles,
  Ticket,
  Wallet as WalletIcon,
} from "lucide-react";
import { venues, menuForVenue, type VenueRecord } from "../../../packages/contracts/catalog";
import { api, auth, demo, useData, useAction } from "./client";
import { Atlas, Notice } from "./discover";
export function Wallet() {
  const w = useData<any[]>("/wallet"),
    catalog = useData<VenueRecord[]>("/venues"),
    [tab, setTab] = useState("Current");
  return (
    <>
      <span className="eyebrow">
        <WalletIcon />
        YOUR COLLECTION
      </span>
      <h1>Reward wallet</h1>
      <div className="chips">
        {["Current", "Past"].map((t) => (
          <button aria-pressed={tab === t} key={t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <Notice message={w.error} />
      {w.value?.length === 0 && (
        <div className="slab">
          <Ticket />
          <h2>Your first winter special awaits</h2>
          <Link className="btn warm" to="/explore">
            Explore offers <ArrowRight />
          </Link>
        </div>
      )}
      {w.value
        ?.filter(
          (j) =>
            ["expired", "used", "cancelled"].includes(j.state) ===
            (tab === "Past"),
        )
        .map((j) => (
          <Link
            className="row"
            key={j.id}
            to={
              (j.state === "available" || j.state === "used"
                ? "/reward/"
                : "/journey/") + j.id
            }
          >
            <div>
              <small>
                {catalog.value?.find((v) => v.id === j.venue)?.name ??
                  venues.find((v) => v.id === j.venue)?.name}
              </small>
              <h3>{j.title}</h3>
            </div>
            <span>
              {j.state} · {j.deal}
            </span>
            <ArrowRight />
          </Link>
        ))}
      {!w.value && !w.error && <div className="skeleton" />}
    </>
  );
}
export function Journey() {
  const { id } = useParams(),
    path = "/journeys/" + id,
    d = useData(path),
    catalog = useData<VenueRecord[]>("/venues"),
    a = useAction(),
    nav = useNavigate(),
    watch = useRef<number>(),
    lastReroute = useRef(0),
    sending = useRef(false),
    [tracking, setTracking] = useState(false),
    [tick, setTick] = useState(Date.now()),
    [message, setMessage] = useState(""),
    [route, setRoute] = useState<any>(),
    [position, setPosition] = useState<{ lat: number; lon: number }>(),
    [orderQuantities, setOrderQuantities] = useState<Record<string, number>>({});
  function stop() {
    if (watch.current !== undefined)
      navigator.geolocation.clearWatch(watch.current);
    watch.current = undefined;
    setTracking(false);
  }
  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 1000);
    const hide = () => {
      if (document.hidden) {
        stop();
        setMessage(
          "Tracking stopped when the page was hidden. Resume when ready.",
        );
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [id]);
  const j = d.value,
    v =
      catalog.value?.find((v) => v.id === j?.venue) ??
      venues.find((v) => v.id === j?.venue);
  useEffect(() => {
    if (!j?.order || !["reserved", "active"].includes(j.state)) return;
    const timer = setInterval(() => d.reload(), 10000);
    return () => clearInterval(timer);
  }, [j?.order, j?.state]);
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
    if (!v || j.mode !== "walk" || !["active", "reserved"].includes(j.state))
      return;
    let active = true;
    api("/routes/preview", { venue: v.id, targetKm: j.targetKm, from: origin })
      .then((r) => {
        if (active) setRoute(r);
      })
      .catch((e) => {
        if (active) setMessage(e.message);
      });
    return () => {
      active = false;
    };
  }, [v?.id, j?.targetKm, j?.mode, origin]);
  async function start() {
    stop();
    await api(path + "/start", {});
    d.reload();
    if (!navigator.geolocation)
      throw Error("GPS unavailable. Select counter pickup.");
    let first = true;
    const sendFix = async (p: GeolocationPosition) => {
      if (sending.current) return;
      sending.current = true;
      const fix = { lat: p.coords.latitude, lon: p.coords.longitude };
      setPosition(fix);
      if (first) {
        setOrigin(fix);
        first = false;
      }
      try {
        d.set(await api(path + "/samples", { samples: [{ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, time: p.timestamp }] }));
        // Recalculate from the latest accepted position periodically so the
        // displayed line, distance and next instruction follow the walker.
        if (v && Date.now() - lastReroute.current > 15000) {
          lastReroute.current = Date.now();
          api("/routes/preview", { venue: v.id, targetKm: j.targetKm, from: fix })
            .then(setRoute)
            .catch(() => undefined);
        }
        setMessage("Location reading received and verified.");
      } catch (e) {
        setMessage((e as Error).message);
      } finally {
        sending.current = false;
      }
    };
    setTracking(true);
    navigator.geolocation.getCurrentPosition(sendFix, () => setMessage("Waiting for a precise GPS fix…"), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    watch.current = navigator.geolocation.watchPosition(
      sendFix,
      () => {
        stop();
        setMessage(
          "Location unavailable. Resume GPS or choose counter pickup.",
        );
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }
  async function complete(counter: boolean) {
    stop();
    await api(path + "/complete", { mode: counter ? "counter" : "walk" });
    nav("/reward/" + id);
  }
  return (
    <>
      <span className="eyebrow">
        <Footprints />
        YOUR JOURNEY
      </span>
      <h1>{v?.name ?? "Winter journey"}</h1>
      <Notice message={d.error || a.error} />
      {j && v && (
        <section className="slab">
          <span className="deal static">{j.state}</span>
          <h2>{j.title}</h2>
          <p>
            <MapPin /> {v.address} · {v.area}
          </p>
          {["reserved", "active"].includes(j.state) ? (
            <>
              <div className="metrics">
                <div>
                  <small>ESTIMATED DISTANCE</small>
                  <strong>{route ? `${Math.round(route.distance)} m` : j.distance} m</strong>
                  {route && <small className="metric-source">planned</small>}
                </div>
                <div>
                  <small>GPS ACCURACY</small>
                  <strong>
                    {j.accuracy ? "±" + Math.round(j.accuracy) + " m" : "—"}
                  </strong>
                </div>
                <div>
                  <small>DISTANCE LEFT</small>
                  <strong>{j.distanceLeft === undefined ? "—" : `${Math.max(0, Math.round(j.distanceLeft))} m`}</strong>
                </div>
                <div>
                  <small>TIME SINCE RESERVATION</small>
                  <strong>
                    {Math.max(0, Math.floor((tick - j.created) / 60000))} min
                  </strong>
                </div>
              </div>
              {route && (
                <>
                  <div className="navigation-banner" role="status">
                    <strong>{route.steps?.[0]?.instruction ?? "Continue toward your destination"}</strong>
                    <span>{route.steps?.[0]?.distance ? `${Math.round(route.steps[0].distance)} m` : "Follow the blue route"} · ETA {route.durationSeconds ? `${Math.max(1, Math.round(route.durationSeconds / 60))} min` : "updating"}</span>
                  </div>
                  <p>
                    {route.source} · {(route.distance / 1000).toFixed(2)} km
                    planned · {j.targetKm} km target{" "}
                    {route.meetsTarget ? "" : "Target route unavailable"}
                  </p>
                  <Suspense fallback={<p>Loading map...</p>}>
                    <Atlas items={[v]} line={route.line} position={position} />
                  </Suspense>
                </>
              )}
              {j.order && (
                <section className="slab">
                  <h3>Preorder · {j.order.status === "Preparing" ? "Cooking started" : j.order.status === "Ready" ? "Cooking finished" : j.order.status}</h3>
                  <ul>{j.order.items.map((item: any) => <li key={item.id}>{item.name} × {item.quantity} · ₹{(item.price * item.quantity).toFixed(2)}</li>)}</ul>
                </section>
              )}
              {!j.order && v && (
                <section className="menuList">
                  <h3>Preorder while walking</h3>
                  <p>Choose dishes now and the restaurant will see your route and ETA.</p>
                  {menuForVenue(v).map((item) => {
                    const quantity = orderQuantities[item.id] ?? 0;
                    return <article className="row" key={item.id}><div><b>{item.name}</b><p>{item.description}</p><small>₹{item.price.toFixed(2)}</small></div><div className="quantity"><button type="button" disabled={!quantity} onClick={() => setOrderQuantities({...orderQuantities,[item.id]:Math.max(0,quantity-1)})}>−</button><strong>{quantity}</strong><button type="button" onClick={() => setOrderQuantities({...orderQuantities,[item.id]:Math.min(20,quantity+1)})}>+</button></div></article>;
                  })}
                  <button className="warm" disabled={a.busy || !Object.values(orderQuantities).some(Boolean)} onClick={() => a.run(async () => { const items=Object.entries(orderQuantities).filter(([,quantity])=>quantity>0).map(([id,quantity])=>({id,quantity})); d.set(await api(path+"/preorder",{items})); setOrderQuantities({}); })}>Send preorder to restaurant</button>
                </section>
              )}
              {j.mode === "walk" && (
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
              <p>
                Reservation expires at{" "}
                {new Date(j.expires).toLocaleTimeString()}. Counter pickup is
                available throughout.
              </p>
              {j.mode === "walk" && (
                <>
                  <p>
                    Starting GPS shares foreground location readings for this
                    journey. The latest accepted reading is cleared on
                    completion or cancellation. Keep this tab visible to record.
                  </p>
                  <div className="actions">
                    <button
                      disabled={a.busy}
                      onClick={() =>
                        a.run(
                          tracking
                            ? async () => {
                                stop();
                                d.set(await api(path + "/pause", {}));
                              }
                            : start,
                        )
                      }
                    >
                      {tracking ? "Pause GPS" : "Start GPS with consent"}
                    </button>
                    {demo && (
                      <button
                        disabled={a.busy}
                        onClick={() =>
                          a.run(async () => {
                            stop();
                            d.set(await api(path + "/simulate", {}));
                            setMessage("Simulated arrival at " + v.name + ".");
                          })
                        }
                      >
                        Simulate demo walk
                      </button>
                    )}
                    <button
                      disabled={a.busy}
                      className="warm"
                      onClick={() => a.run(() => complete(false))}
                    >
                      Confirm arrival
                    </button>
                  </div>
                </>
              )}
              <p role="status">{message}</p>
              <div className="actions">
                <button
                  disabled={a.busy}
                  className={j.mode === "counter" ? "warm" : ""}
                  onClick={() => a.run(() => complete(true))}
                >
                  Use counter pickup
                </button>
                <button
                  disabled={a.busy}
                  onClick={() =>
                    a.run(async () => {
                      stop();
                      await api(path + "/cancel", {});
                      nav("/wallet");
                    })
                  }
                >
                  Cancel reservation
                </button>
              </div>
            </>
          ) : (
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
export function Reward() {
  const { id } = useParams(),
    path = "/journeys/" + id,
    d = useData(path),
    catalog = useData<VenueRecord[]>("/venues"),
    a = useAction(),
    [code, setCode] = useState<any>(),
    [qr, setQr] = useState(""),
    [now, setNow] = useState(Date.now());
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
      <h1>Your café coupon</h1>
      <Notice message={a.error || d.error} />
      {j && (
        <div className="ticket">
          <small>
            {catalog.value?.find((v) => v.id === j.venue)?.name ??
              venues.find((v) => v.id === j.venue)?.name}
          </small>
          <h2>
            {j.deal} · {j.title}
          </h2>
          <p>{j.terms}</p>
          <p>
            {j.mode === "counter"
              ? "Present at the counter for staff confirmation."
              : "GPS arrival recorded. Present at the counter."}
          </p>
          {j.state === "available" && j.expires > now ? (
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
          ) : (
            <>
              <strong>
                {j.state === "used"
                  ? "Redeemed"
                  : j.state === "available"
                    ? "Expired"
                    : j.state}
              </strong>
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
      <h1>Profile &amp; privacy</h1>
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
