import { useEffect, useRef, useState } from "react";
import { DivIcon, DomEvent, LatLngBounds, Marker, Polyline, type LatLngTuple, type Layer, type Map as LeafletMap } from "leaflet";
import { useMap } from "react-leaflet";
import { renderToStaticMarkup } from "react-dom/server";
import { MdFlight, MdFlightLand } from "react-icons/md";
import { useLocale } from "../hooks/useLocale";
import { useShortcuts } from "../hooks/useShortcuts";
import type { Place } from "../hooks/usePlaces";

// "Next destination" (bottom right, or the N key): picks a random place, draws a curved
// flight route to it, flies a little plane along it, lands, and opens the place's popup.
// Every trip is counted, so pressing it again and again becomes a small world tour.

const keyOf = (p: Place) => p.coords.join(); // same key MapPage uses to open a popup

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// great-circle distance in km
const distanceKm = ([lat1, lng1]: LatLngTuple, [lat2, lng2]: LatLngTuple) => {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
};

// a curved route like on airline maps: a bezier that bows toward the nearer pole
const arc = ([la1, lo1]: LatLngTuple, [la2, lo2]: LatLngTuple, steps = 96): LatLngTuple[] => {
  const len = Math.hypot(la2 - la1, lo2 - lo1) || 1;
  let [pLa, pLo] = [(lo2 - lo1) / len, -(la2 - la1) / len]; // unit perpendicular
  if (pLa < 0 !== (la1 + la2) / 2 < 0) [pLa, pLo] = [-pLa, -pLo];
  const bend = len * 0.22;
  const cLa = clamp((la1 + la2) / 2 + pLa * bend, -80, 80);
  const cLo = (lo1 + lo2) / 2 + pLo * bend;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return [u * u * la1 + 2 * u * t * cLa + t * t * la2, u * u * lo1 + 2 * u * t * cLo + t * t * lo2];
  });
};

// plane + its shadow on the ground; NextDestination moves them with CSS variables (map.css)
const PLANE_SVG = renderToStaticMarkup(<MdFlight />);
const PLANE_ICON = new DivIcon({
  className: "trip-plane",
  html: `<span class="trip-shadow">${PLANE_SVG}</span><span class="trip-glyph">${PLANE_SVG}</span>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
});

type Toast = { title: string; text?: string };

// the map holds still while the plane is in the air
const lock = (map: LeafletMap, on: boolean) =>
  [map.dragging, map.scrollWheelZoom, map.doubleClickZoom, map.touchZoom, map.boxZoom, map.keyboard].forEach(
    (handler) => (on ? handler?.disable() : handler?.enable()),
  );

// this browser session's travels (sessionStorage): every route flown stays on the map as a
// faint dashed arc, also after visiting another page; a new tab or browser starts clean
type Session = { count: number; km: number; routes: [LatLngTuple, LatLngTuple][]; seen: string[] };
const STORE = "destinero-trips";
const MAX_ROUTES = 60; // oldest routes drop off after this many

const loadSession = (): Session => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
    if (Array.isArray(saved?.routes) && Array.isArray(saved?.seen)) return saved;
  } catch {}
  return { count: 0, km: 0, routes: [], seen: [] };
};

const pastRoute = (from: LatLngTuple, to: LatLngTuple) =>
  new Polyline(arc(from, to), { className: "trip-past", interactive: false });

const saveSession = (session: Session) => {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(session));
  } catch {}
};

export default function NextDestination({
  places,
  startKey,
  onArrive,
}: {
  places: Place[]; // the places currently shown on the map (legend filters apply)
  startKey?: string; // place the map opened on, the first trip leaves from there
  onArrive: (key: string) => void; // opens the place's popup
}) {
  const map = useMap();
  const { t, locale } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [flying, setFlying] = useState<string | null>(null); // name of the place we're flying to
  const [toast, setToast] = useState<Toast | null>(null);

  const here = useRef<string | undefined>(startKey); // where the last trip landed
  const [saved] = useState(loadSession);
  const session = useRef(saved);
  const seen = useRef(new Set(saved.seen)); // no repeats until every place was visited

  // everything a trip puts on the map, so an unmount mid-flight cleans up
  const alive = useRef(true);
  const layers = useRef(new Set<Layer>());
  const timers = useRef(new Set<number>());
  const frame = useRef(0);

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  const drawPast = (from: LatLngTuple, to: LatLngTuple) => layers.current.add(pastRoute(from, to).addTo(map));

  const sleep = (ms: number) => new Promise<void>((resolve) => later(resolve, ms));

  // flyTo / flyToBounds end with moveend; the timeout covers a move that never starts
  const settle = (seconds: number) =>
    Promise.race([new Promise<void>((resolve) => map.once("moveend", () => resolve())), sleep(seconds * 1000 + 400)]);

  useEffect(() => {
    alive.current = true;
    if (ref.current) {
      DomEvent.disableClickPropagation(ref.current);
      DomEvent.disableScrollPropagation(ref.current);
    }
    const placed = layers.current;
    session.current.routes.forEach(([from, to]) => placed.add(pastRoute(from, to).addTo(map)));
    const pending = timers.current;
    return () => {
      alive.current = false;
      cancelAnimationFrame(frame.current);
      pending.forEach(clearTimeout);
      placed.forEach((layer) => layer.remove());
      lock(map, false);
    };
  }, [map]);

  const showToast = (next: Toast) => {
    setToast(next);
    later(() => setToast((current) => (current === next ? null : current)), 7500);
  };

  const pick = () => {
    const pool = places.filter((p) => keyOf(p) !== here.current);
    if (!pool.length) return null;
    let fresh = pool.filter((p) => !seen.current.has(keyOf(p)));
    if (!fresh.length) {
      seen.current.clear(); // toured them all: start a new round
      fresh = pool;
    }
    const place = fresh[Math.floor(Math.random() * fresh.length)];
    seen.current.add(keyOf(place));
    return place;
  };

  const fly = async () => {
    if (flying) return;
    const dest = pick();
    if (!dest) return showToast({ title: t("trip.none") });

    // leave from the last place we landed on if it's still in view, else from the middle of the screen
    const last = places.find((p) => keyOf(p) === here.current);
    const center = map.getCenter();
    const from: LatLngTuple =
      last && map.getBounds().contains(last.coords) ? last.coords : [center.lat, center.lng];
    const to = dest.coords;
    const km = distanceKm(from, to);

    setFlying(dest.name);
    setToast(null);
    map.closePopup();
    lock(map, true);

    try {
      if (reducedMotion()) {
        map.setView(to, 7, { animate: false });
        drawPast(from, to);
      } else {
        // 1. pull back so the whole route fits on screen
        const route = arc(from, to);
        map.flyToBounds(new LatLngBounds(route), { padding: [80, 80], maxZoom: 7, duration: 1.1 });
        await settle(1.1);
        if (!alive.current) return;

        // 2. dashed route, then the plane draws a solid trail along it
        const dashed = new Polyline(route, { className: "trip-route", interactive: false }).addTo(map);
        const trail = new Polyline([from], { className: "trip-trail", interactive: false }).addTo(map);
        const plane = new Marker(from, { icon: PLANE_ICON, interactive: false, keyboard: false, zIndexOffset: 5000 }).addTo(map);
        [dashed, trail, plane].forEach((layer) => layers.current.add(layer));
        const el = plane.getElement();

        const ms = clamp(1500 + km * 0.22, 1800, 4200);
        await new Promise<void>((resolve) => {
          const start = performance.now();
          const step = (now: number) => {
            if (!alive.current) return resolve();
            // the first frame's timestamp can be a hair before `start`: never let progress go below 0
            const progress = clamp((now - start) / ms, 0, 1);
            const f = ease(progress) * (route.length - 1);
            const i = clamp(Math.floor(f), 0, route.length - 2);
            const [a, b] = [route[i], route[i + 1]];
            const pos: LatLngTuple = [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)];
            plane.setLatLng(pos);
            trail.setLatLngs([...route.slice(0, i + 1), pos]);

            // nose along the route (on screen), climbs mid-way and comes down to land
            const pa = map.latLngToContainerPoint(a);
            const pb = map.latLngToContainerPoint(b);
            const angle = (Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180) / Math.PI + 90;
            el?.style.setProperty("--angle", `${angle}deg`);
            el?.style.setProperty("--lift", String(Math.sin(Math.PI * progress)));

            if (progress < 1) frame.current = requestAnimationFrame(step);
            else resolve();
          };
          frame.current = requestAnimationFrame(step);
        });
        if (!alive.current) return;

        // 3. touch down: plane and trail fade, the route stays as a past trip, zoom in on the place
        el?.classList.add("is-landed");
        dashed.getElement()?.classList.replace("trip-route", "trip-past");
        trail.getElement()?.classList.add("is-fading");
        later(() => [trail, plane].forEach((layer) => (layer.remove(), layers.current.delete(layer))), 1600);

        const zoom = Math.max(map.getZoom(), 7);
        // aim a bit lower so the popup above the pin fits (same as useFlyTo)
        const aim = map.unproject(map.project(to, zoom).subtract([0, 120]), zoom);
        map.flyTo(aim, zoom, { duration: 1.3 });
        await settle(1.3);
        if (!alive.current) return;
      }

      here.current = keyOf(dest);
      onArrive(keyOf(dest));
      const trips = session.current;
      trips.count += 1;
      trips.km += km;
      trips.routes = [...trips.routes, [from, to] as [LatLngTuple, LatLngTuple]].slice(-MAX_ROUTES);
      trips.seen = [...seen.current];
      saveSession(trips);

      const n = (value: number) => Math.round(value).toLocaleString(locale);
      showToast({
        title: t("trip.landed", { name: dest.name }),
        text: t("trip.stats", { km: n(km), trip: trips.count, total: n(trips.km) }),
      });
    } finally {
      if (alive.current) {
        lock(map, false);
        setFlying(null);
      }
    }
  };

  useShortcuts({ n: () => void fly() });

  return (
    <div ref={ref} className="trip">
      {toast && (
        <div className="trip-toast" role="status" key={toast.title + toast.text}>
          <MdFlightLand className="trip-toast-icon" />
          <span>
            <b>{toast.title}</b>
            {toast.text && <small>{toast.text}</small>}
          </span>
        </div>
      )}
      <button
        type="button"
        className={`trip-button ${flying ? "is-flying" : ""}`}
        onClick={() => void fly()}
        disabled={!!flying}
        title={`${t("trip.next")} (N)`}
        aria-keyshortcuts="n"
      >
        <MdFlight className="trip-button-icon" />
        <span className="trip-button-label">{flying ? t("trip.flying", { name: flying }) : t("trip.next")}</span>
      </button>
    </div>
  );
}
