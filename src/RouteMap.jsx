import { useEffect, useRef } from "react";

// Animated technical route map drawn behind the tracking search. It is an
// illustration of example lanes, not live shipment data, so it only shows
// facts that are true of the lane itself (distance and initial bearing).
const HUBS = {
  LAX: [33.9, -118.4],
  ORD: [42, -87.9],
  JFK: [40.6, -73.8],
  GRU: [-23.4, -46.5],
  LHR: [51.5, -0.5],
  FRA: [50, 8.6],
  JNB: [-26.1, 28.2],
  DXB: [25.3, 55.4],
  SIN: [1.4, 104],
  HKG: [22.3, 113.9],
  NRT: [35.8, 140.4],
  SYD: [-33.9, 151.2],
};

const LANES = [
  ["LAX", "ORD"], ["ORD", "JFK"], ["JFK", "LHR"], ["LAX", "GRU"],
  ["JFK", "GRU"], ["GRU", "JNB"], ["LHR", "DXB"], ["DXB", "FRA"],
  ["JNB", "DXB"], ["DXB", "HKG"], ["HKG", "FRA"], ["DXB", "SIN"],
  ["SIN", "HKG"], ["HKG", "NRT"], ["SIN", "SYD"], ["NRT", "LHR"],
];

const ACCENT = "255, 92, 82";
const INK = "214, 232, 246";
const FONT = "ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace";
const SWEEP_SECONDS = 9;
const PULSE_SECONDS = 1.6;
const HOVER_RADIUS = 34;

const rad = (deg) => (deg * Math.PI) / 180;

function laneFacts([lat1, lon1], [lat2, lon2]) {
  const p1 = rad(lat1);
  const p2 = rad(lat2);
  const dl = rad(lon2 - lon1);
  const h =
    Math.sin((p2 - p1) / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const km = Math.round((2 * 6371 * Math.asin(Math.sqrt(h))) / 10) * 10;
  const bearing = Math.atan2(
    Math.sin(dl) * Math.cos(p2),
    Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl),
  );
  const deg = Math.round((bearing * 180) / Math.PI + 360) % 360;
  return `${km.toLocaleString("en-US")} KM · BRG ${String(deg).padStart(3, "0")}°`;
}

function pointOn({ a, c, b }, t) {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

function createScene() {
  const crafts = LANES.map(([from, to], i) => ({
    lane: i,
    from,
    to,
    t: (i * 0.37) % 1,
    facts: laneFacts(HUBS[from], HUBS[to]),
  }));
  return { w: 0, h: 0, hubs: {}, curves: [], crafts, pulses: [], sweep: 0.55, boost: 0 };
}

function layout(scene, w, h) {
  const padX = Math.min(56, w * 0.07);
  const top = 48;
  const bottom = 52;
  scene.w = w;
  scene.h = h;
  for (const [code, [lat, lon]] of Object.entries(HUBS)) {
    scene.hubs[code] = {
      x: padX + ((lon + 118.4) / 269.6) * (w - padX * 2),
      y: top + ((51.5 - lat) / 85.4) * (h - top - bottom),
    };
  }
  scene.curves = LANES.map(([from, to]) => {
    const a = scene.hubs[from];
    const b = scene.hubs[to];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - Math.min(length * 0.22, 90) };
    return { a, b, c, length: Math.max(length, 60) };
  });
}

function step(scene, dt, searching) {
  // Ease in and out of the faster "searching" pace.
  scene.boost += ((searching ? 1 : 0) - scene.boost) * Math.min(1, dt * 4);
  const pace = 1 + scene.boost * 3;
  scene.sweep = (scene.sweep + (dt * pace) / SWEEP_SECONDS) % 1;

  for (const craft of scene.crafts) {
    craft.t += (dt * pace * 26) / scene.curves[craft.lane].length;
    if (craft.t >= 1) {
      scene.pulses.push({ hub: craft.to, age: 0 });
      // Arrived: fly the return leg.
      [craft.from, craft.to] = [craft.to, craft.from];
      craft.facts = laneFacts(HUBS[craft.from], HUBS[craft.to]);
      craft.t = 0;
    }
  }
  for (const pulse of scene.pulses) pulse.age += dt / PULSE_SECONDS;
  scene.pulses = scene.pulses.filter((p) => p.age < 1);
}

function craftPoint(scene, craft, t) {
  const outbound = craft.from === LANES[craft.lane][0];
  return pointOn(scene.curves[craft.lane], outbound ? t : 1 - t);
}

function drawGrid(ctx, { w, h }) {
  const size = 40;
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(${INK}, 0.055)`;
  ctx.beginPath();
  for (let x = size + 0.5; x < w; x += size) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = size + 0.5; y < h; y += size) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
}

function drawSweep(ctx, { w, h, sweep }) {
  const x = sweep * (w + 160);
  const glow = ctx.createLinearGradient(x - 160, 0, x, 0);
  glow.addColorStop(0, `rgba(${INK}, 0)`);
  glow.addColorStop(1, `rgba(${INK}, 0.13)`);
  ctx.fillStyle = glow;
  ctx.fillRect(x - 160, 0, 160, h);
  ctx.fillStyle = `rgba(${INK}, 0.3)`;
  ctx.fillRect(x, 0, 1, h);
  return x;
}

function drawTag(ctx, scene, craft, point, placed, minX) {
  const title = `${craft.from} → ${craft.to}`;
  ctx.font = `600 11px ${FONT}`;
  const width = Math.ceil(Math.max(ctx.measureText(title).width, ctx.measureText(craft.facts).width)) + 18;
  const height = 38;
  const right = point.x + 16;
  const left = point.x - 16 - width;
  const above = point.y - 16 - height;
  const below = point.y + 16;
  const spot = [[right, above], [left, above], [right, below], [left, below]].find(
    ([sx, sy]) =>
      sx >= minX &&
      sx + width <= scene.w - 12 &&
      sy >= 40 &&
      sy + height <= scene.h - 40 &&
      !placed.some((r) => sx < r.x + r.w + 6 && sx + width + 6 > r.x && sy < r.y + r.h + 6 && sy + height + 6 > r.y),
  );
  if (!spot) return false;
  const [x, y] = spot;
  placed.push({ x, y, w: width, h: height });

  ctx.strokeStyle = `rgba(${ACCENT}, 0.75)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(point.x, point.y);
  ctx.lineTo(x < point.x ? x + width : x, y < point.y ? y + height : y);
  ctx.stroke();
  ctx.fillStyle = "rgba(9, 28, 45, 0.88)";
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = `rgba(${INK}, 0.4)`;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.fillStyle = `rgb(${ACCENT})`;
  ctx.fillRect(x, y, 2, height);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.fillText(title, x + 10, y + 15);
  ctx.fillStyle = `rgba(${INK}, 0.75)`;
  ctx.fillText(craft.facts, x + 10, y + 29);
  return true;
}

function draw(ctx, scene, pointer) {
  const { w, h, hubs, curves, crafts, pulses } = scene;
  ctx.clearRect(0, 0, w, h);
  drawGrid(ctx, scene);
  const sweepX = drawSweep(ctx, scene);

  let hovered = null;
  if (pointer) {
    let best = HOVER_RADIUS;
    for (const [code, p] of Object.entries(hubs)) {
      const d = Math.hypot(p.x - pointer.x, p.y - pointer.y);
      if (d < best) {
        best = d;
        hovered = code;
      }
    }
    ctx.fillStyle = `rgba(${INK}, 0.16)`;
    ctx.fillRect(Math.round(pointer.x), 0, 1, h);
    ctx.fillRect(0, Math.round(pointer.y), w, 1);
  }

  const active = (i) => hovered !== null && LANES[i].includes(hovered);
  curves.forEach(({ a, b, c }, i) => {
    ctx.setLineDash(active(i) ? [] : [2, 6]);
    ctx.lineWidth = active(i) ? 1.5 : 1;
    ctx.strokeStyle = active(i) ? `rgba(${ACCENT}, 0.85)` : `rgba(${INK}, 0.36)`;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  for (const { hub, age } of pulses) {
    ctx.strokeStyle = `rgba(${ACCENT}, ${0.8 * (1 - age)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hubs[hub].x, hubs[hub].y, 5 + age * 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.font = `600 11px ${FONT}`;
  for (const [code, p] of Object.entries(hubs)) {
    // Hubs light up as the sweep passes, then fade.
    const behind = sweepX - p.x;
    const lit = code === hovered ? 1 : behind > 0 && behind < 160 ? 1 - behind / 160 : 0;
    ctx.fillStyle = "#0c2436";
    ctx.strokeStyle = `rgba(${INK}, ${0.65 + lit * 0.35})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4 + lit * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const flip = p.x > w - 50;
    ctx.textAlign = flip ? "right" : "left";
    ctx.fillStyle = `rgba(${INK}, ${0.65 + lit * 0.35})`;
    ctx.fillText(code, p.x + (flip ? -10 : 10), p.y + 15);
  }

  const points = crafts.map((craft) => craftPoint(scene, craft, craft.t));
  crafts.forEach((craft, i) => {
    const tail = 44 / curves[craft.lane].length;
    let prev = points[i];
    for (let k = 1; k <= 8; k++) {
      const next = craftPoint(scene, craft, Math.max(0, craft.t - (tail * k) / 8));
      ctx.strokeStyle = `rgba(${ACCENT}, ${0.8 * (1 - k / 9)})`;
      ctx.lineWidth = 2.5 * (1 - k / 11);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      prev = next;
    }
    ctx.fillStyle = `rgba(${ACCENT}, 0.22)`;
    ctx.beginPath();
    ctx.arc(points[i].x, points[i].y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgb(${ACCENT})`;
    ctx.beginPath();
    ctx.arc(points[i].x, points[i].y, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Tags stay clear of the headline and search box. Narrow screens have no
  // free space beside them, so they get the map without tags.
  if (w < 900) return;
  // Hub markers and their labels are off limits to tags.
  const placed = Object.values(hubs).map((p) => ({ x: p.x - 6, y: p.y - 6, w: 40, h: 24 }));
  let tags = 0;
  const order = crafts.map((_, i) => i).sort((x, y) => active(crafts[y].lane) - active(crafts[x].lane));
  for (const i of order) {
    if (tags === 3) break;
    if (hovered && !active(crafts[i].lane)) continue;
    if (crafts[i].t < 0.06 || crafts[i].t > 0.94) continue;
    if (drawTag(ctx, scene, crafts[i], points[i], placed, w * 0.62)) tags += 1;
  }
}

export default function RouteMap({ searching = false }) {
  const canvasRef = useRef(null);
  const clockRef = useRef(null);
  const searchingRef = useRef(searching);

  useEffect(() => {
    searchingRef.current = searching;
  }, [searching]);

  useEffect(() => {
    const tick = () => {
      if (clockRef.current) clockRef.current.textContent = `${new Date().toISOString().slice(11, 19)} UTC`;
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    const area = canvas.parentElement.parentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scene = createScene();
    let pointer = null;
    let frame = 0;
    let last = 0;
    let visible = true;

    const loop = (now) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      step(scene, dt, searchingRef.current);
      draw(ctx, scene, pointer);
      frame = requestAnimationFrame(loop);
    };
    // Runs only while on screen; with reduced motion it shows a still map.
    const refresh = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!scene.w) return;
      if (visible && !motion.matches) frame = requestAnimationFrame(loop);
      else draw(ctx, scene, pointer);
    };

    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout(scene, w, h);
      refresh();
    });
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    const onMove = (e) => {
      if (e.pointerType === "touch") return;
      const box = canvas.getBoundingClientRect();
      pointer = { x: e.clientX - box.left, y: e.clientY - box.top };
      if (motion.matches) refresh();
    };
    const onLeave = () => {
      pointer = null;
      if (motion.matches) refresh();
    };

    resize.observe(canvas);
    onScreen.observe(canvas);
    area.addEventListener("pointermove", onMove);
    area.addEventListener("pointerleave", onLeave);
    motion.addEventListener("change", refresh);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      onScreen.disconnect();
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("pointerleave", onLeave);
      motion.removeEventListener("change", refresh);
    };
  }, []);

  return (
    <div className="tr-map" aria-hidden="true">
      <canvas ref={canvasRef} />
      <span className="tr-map-clock" ref={clockRef} />
      <span className="tr-map-note">Illustrative route map</span>
    </div>
  );
}
