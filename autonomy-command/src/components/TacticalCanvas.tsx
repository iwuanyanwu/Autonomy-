import { useEffect, useRef } from "react";
import {
  BASE_RADIUS,
  BLOCKADE_RADIUS,
  COLORS,
  DOMAINS,
  DOMAIN_ORDER,
  EW_CHARGE_NEEDED,
  EW_RANGE,
  HOLD_RADIUS,
  SITE_LABELS,
  WORLD,
} from "@/data/campaignData";
import { CALL_IN } from "@/engine/simulation";
import type { Domain, MissionSim, Vec, Zone } from "@/types/game";

export type TapMode = "WAYPOINT" | "FIGHTER" | "DESTROYER";

interface Props {
  sim: MissionSim;
  domain: Domain;
  onTick: (dt: number) => void;
  onTap: (p: Vec) => void;
}

const BEAM = 0.4;
const FONT = '"JetBrains Mono", ui-monospace, monospace';
const HOLD_PHASES = ["CAPTURE", "HOLD", "BLOCKADE", "DEFEND"];

function polyPath(ctx: CanvasRenderingContext2D, pts: Vec[]) {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  u: number,
  color: string,
  size = 9,
  align: CanvasTextAlign = "center",
) {
  ctx.font = `700 ${size * u}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3 * u;
  ctx.strokeStyle = COLORS.bg;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function zoneBox(
  ctx: CanvasRenderingContext2D,
  z: Zone,
  color: string,
  text: string,
  u: number,
  dashed: boolean,
  fill: number,
) {
  ctx.save();
  ctx.globalAlpha = fill;
  ctx.fillStyle = color;
  ctx.fillRect(z.x, z.y, z.w, z.h);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5 * u;
  ctx.setLineDash(dashed ? [7 * u, 5 * u] : []);
  ctx.strokeRect(z.x, z.y, z.w, z.h);
  ctx.restore();
  label(ctx, text, z.x + z.w / 2, z.y + 9 * u, u, color, 8);
}

/** Draws one frame. `u` is the number of map units per CSS pixel, so text stays readable. */
function drawScene(
  ctx: CanvasRenderingContext2D,
  sim: MissionSim,
  selected: Domain,
  t: number,
  u: number,
) {
  const map = sim.map;
  const o = sim.objective;
  ctx.save();
  if (sim.shake > 0) {
    ctx.translate((Math.random() - 0.5) * sim.shake * 16, (Math.random() - 0.5) * sim.shake * 16);
  }

  // Water and grid
  ctx.fillStyle = COLORS.water;
  ctx.fillRect(-30, -30, WORLD + 60, WORLD + 60);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = u;
  ctx.beginPath();
  for (let i = 0; i <= WORLD; i += 100) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, WORLD);
    ctx.moveTo(0, i);
    ctx.lineTo(WORLD, i);
  }
  ctx.stroke();

  // Land
  for (const l of map.land) {
    polyPath(ctx, l.points);
    ctx.fillStyle = COLORS.land;
    ctx.fill();
    ctx.strokeStyle = COLORS.landEdge;
    ctx.lineWidth = 2 * u;
    ctx.stroke();
  }
  // Lakes and rivers
  for (const l of map.lakes) {
    polyPath(ctx, l.points);
    ctx.fillStyle = COLORS.water;
    ctx.fill();
    ctx.strokeStyle = COLORS.landEdge;
    ctx.lineWidth = 1.5 * u;
    ctx.stroke();
  }
  // Ridges: hatched, they block radar line of sight
  for (const r of map.ridges) {
    ctx.save();
    polyPath(ctx, r.points);
    ctx.fillStyle = COLORS.ridge;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = COLORS.landEdge;
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    for (let i = -WORLD; i < WORLD; i += 12) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i + WORLD, WORLD);
    }
    ctx.stroke();
    ctx.restore();
    const first = r.points[0];
    if (first) label(ctx, "RIDGE", first.x + 40, first.y - 8 * u, u, COLORS.dim, 7);
  }

  // Place names
  for (const lb of map.labels) {
    const color =
      lb.kind === "sea" ? COLORS.seaName : lb.kind === "land" ? COLORS.landName : COLORS.town;
    const size = lb.kind === "town" ? 7 : 8;
    ctx.save();
    if (lb.kind !== "town") ctx.globalAlpha = 0.85;
    label(ctx, lb.text, lb.x, lb.y, u, color, size);
    ctx.restore();
  }

  // Own radar sweep from home base
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = COLORS.base;
  ctx.beginPath();
  ctx.moveTo(map.base.x, map.base.y);
  ctx.arc(map.base.x, map.base.y, 1500, t * 0.5, t * 0.5 + 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Zones (each is an array now)
  if (map.channel) zoneBox(ctx, map.channel, COLORS.sub, "CHANNEL", u, true, 0.05);
  map.corridor.forEach((z) =>
    zoneBox(ctx, z, COLORS.corridor, "SUPPLY", u, false, sim.phase === "RESUPPLY" ? 0.22 : 0.1),
  );
  map.extraction.forEach((z) =>
    zoneBox(ctx, z, COLORS.base, "EXTRACT", u, true, sim.phase === "EXTRACT" ? 0.2 : 0.06),
  );

  // Base
  ctx.save();
  ctx.strokeStyle = COLORS.base;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = u;
  ctx.setLineDash([4 * u, 4 * u]);
  ctx.beginPath();
  ctx.arc(map.base.x, map.base.y, BASE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = COLORS.base;
  ctx.beginPath();
  ctx.arc(map.base.x, map.base.y, Math.max(12, 7 * u), 0, Math.PI * 2);
  ctx.fill();
  label(ctx, "BASE", map.base.x, map.base.y + Math.max(12, 7 * u) + 8 * u, u, COLORS.base, 8);

  // Hold / capture ring
  if (HOLD_PHASES.includes(sim.phase) && sim.holdNeeded > 0) {
    const radius = sim.phase === "BLOCKADE" ? BLOCKADE_RADIUS : HOLD_RADIUS;
    ctx.save();
    ctx.strokeStyle = COLORS.corridor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2 * u;
    ctx.setLineDash([6 * u, 6 * u]);
    ctx.beginPath();
    ctx.arc(o.x, o.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const pct = Math.min(1, sim.hold / sim.holdNeeded);
    ctx.save();
    ctx.strokeStyle = COLORS.base;
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.arc(o.x, o.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();
    ctx.restore();
  }

  // Objective
  if (o.discovered) {
    const dead = o.hp <= 0;
    const r = Math.max(20, 11 * u);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.strokeStyle = dead ? COLORS.dim : COLORS.corridor;
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    if (!dead) {
      ctx.rotate(t * 0.6);
      ctx.strokeStyle = COLORS.sam;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
        ctx.lineTo(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5);
      }
      ctx.stroke();
      ctx.fillStyle = COLORS.sam;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    label(
      ctx,
      dead ? `${o.label} DESTROYED` : `${o.label} ${o.hp}/${o.maxHp}`,
      Math.min(WORLD - 90 * u, Math.max(90 * u, o.x)),
      o.y - r - 10 * u,
      u,
      dead ? COLORS.dim : COLORS.corridor,
      8,
    );
  } else {
    const i = sim.mission.index;
    const cx = o.x + ((i * 37) % 60) - 30;
    const cy = o.y + ((i * 53) % 60) - 30;
    ctx.save();
    ctx.strokeStyle = COLORS.corridor;
    ctx.globalAlpha = 0.5 + 0.25 * Math.sin(t * 2);
    ctx.lineWidth = 1.5 * u;
    ctx.setLineDash([3 * u, 6 * u]);
    ctx.beginPath();
    ctx.arc(cx, cy, 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    label(ctx, "OBJECTIVE SOMEWHERE HERE", Math.min(WORLD - 95 * u, Math.max(95 * u, cx)), cy, u, COLORS.corridor, 7);
  }

  // Enemy sites
  for (const s of sim.sites) {
    if (!s.discovered) continue;
    const icon = Math.max(11, 6 * u);
    if (!s.alive) {
      ctx.strokeStyle = COLORS.dim;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(s.x - icon, s.y - icon);
      ctx.lineTo(s.x + icon, s.y + icon);
      ctx.moveTo(s.x + icon, s.y - icon);
      ctx.lineTo(s.x - icon, s.y + icon);
      ctx.stroke();
      continue;
    }
    const jammed = s.suppressed > 0;
    const color = jammed ? COLORS.corridor : COLORS.sam;
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.45 + 0.3 * Math.sin(t * 3 + s.x);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * u;
    ctx.setLineDash([8 * u, 6 * u]);
    ctx.lineDashOffset = -t * 14 * u;
    ctx.stroke();
    ctx.restore();
    if (s.behavior === "RADAR" && !jammed) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = COLORS.sam;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.arc(s.x, s.y, s.radius, s.angle - BEAM, s.angle + BEAM);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (s.behavior === "SONAR" && !jammed) {
      ctx.save();
      ctx.strokeStyle = COLORS.samDark;
      ctx.lineWidth = u;
      const p = (t * 0.5 + s.y * 0.01) % 1;
      ctx.globalAlpha = 0.5 * (1 - p);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * p, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    if (s.behavior === "RADAR") {
      ctx.moveTo(s.x, s.y - icon);
      ctx.lineTo(s.x + icon, s.y + icon * 0.8);
      ctx.lineTo(s.x - icon, s.y + icon * 0.8);
    } else if (s.behavior === "NODE") {
      ctx.moveTo(s.x, s.y - icon * 1.2);
      ctx.lineTo(s.x + icon * 1.2, s.y);
      ctx.lineTo(s.x, s.y + icon * 1.2);
      ctx.lineTo(s.x - icon * 1.2, s.y);
    } else {
      ctx.arc(s.x, s.y, icon * 0.8, 0, Math.PI * 2);
    }
    ctx.closePath();
    ctx.fill();
    const name = s.channelNet ? "CHANNEL SONAR NET" : SITE_LABELS[s.kind];
    label(
      ctx,
      jammed ? `${name} JAMMED ${Math.ceil(s.suppressed)}s` : name,
      Math.min(WORLD - 70 * u, Math.max(70 * u, s.x)),
      s.y + icon + 9 * u,
      u,
      color,
      7,
    );
    if (s.priority && !sim.ew.spent && sim.phase !== "RECON") {
      ctx.save();
      ctx.strokeStyle = COLORS.air;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.5 * u;
      ctx.setLineDash([3 * u, 5 * u]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, EW_RANGE, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const pct = Math.round((sim.ew.charge / EW_CHARGE_NEEDED) * 100);
      label(ctx, `EW RANGE: HOLD DRONES INSIDE · ${pct}%`, Math.min(WORLD - 110 * u, s.x), s.y - icon - 12 * u, u, COLORS.air, 7);
    }
    const target = s.trackId ? sim.units.find((x) => x.id === s.trackId) : undefined;
    if (target && target.alive) {
      ctx.save();
      ctx.strokeStyle = COLORS.sam;
      ctx.lineWidth = (1 + 2 * s.lock) * u;
      ctx.setLineDash([4 * u, 4 * u]);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(target.x, target.y, Math.max(22, 13 * u), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.lock);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Queued call-ins
  for (const c of sim.pendingCallIns) {
    const spec = CALL_IN[c.kind];
    ctx.save();
    ctx.strokeStyle = COLORS.corridor;
    ctx.lineWidth = 1.5 * u;
    ctx.setLineDash([5 * u, 4 * u]);
    ctx.beginPath();
    ctx.arc(c.x, c.y, spec.area, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(c.x - 14 * u, c.y);
    ctx.lineTo(c.x + 14 * u, c.y);
    ctx.moveTo(c.x, c.y - 14 * u);
    ctx.lineTo(c.x, c.y + 14 * u);
    ctx.stroke();
    ctx.restore();
    label(ctx, spec.label, c.x, c.y - spec.area - 8 * u, u, COLORS.corridor, 7);
  }

  // Routes
  for (const d of DOMAIN_ORDER) {
    const route = sim.routes[d];
    if (route.length === 0) continue;
    const lead = sim.units.find((x) => x.domain === d && x.alive && !x.extracted);
    if (!lead) continue;
    const color = DOMAINS[d].color;
    const from = sim.running || sim.finished ? lead.wpIndex : 0;
    ctx.save();
    ctx.globalAlpha = d === selected ? 1 : 0.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * u;
    ctx.setLineDash([6 * u, 5 * u]);
    ctx.beginPath();
    ctx.moveTo(lead.x, lead.y);
    for (let i = from; i < route.length; i++) {
      const w = route[i];
      if (w) ctx.lineTo(w.x, w.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    route.forEach((w, i) => {
      if (i < from) return;
      ctx.fillStyle = COLORS.bg;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 8 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = `700 ${9 * u}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(String(i + 1), w.x, w.y + 0.5 * u);
    });
    ctx.restore();
  }

  // Units
  for (const unit of sim.units) {
    if (!unit.alive || unit.extracted) continue;
    const spec = DOMAINS[unit.domain];
    const size = Math.max(14, 8 * u);
    if (unit.domain === selected && !sim.running) {
      ctx.save();
      ctx.strokeStyle = spec.color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = u;
      ctx.setLineDash([2 * u, 5 * u]);
      ctx.beginPath();
      ctx.arc(unit.x, unit.y, spec.sensor, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(unit.x, unit.y);
    ctx.rotate(unit.heading);
    ctx.fillStyle = spec.color;
    ctx.strokeStyle = spec.color;
    if (unit.domain === "AIR") {
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.8, size * 0.7);
      ctx.lineTo(-size * 0.4, 0);
      ctx.lineTo(-size * 0.8, -size * 0.7);
      ctx.closePath();
      ctx.fill();
    } else if (unit.domain === "WATER") {
      ctx.lineCap = "round";
      ctx.lineWidth = size * 0.75;
      ctx.beginPath();
      ctx.moveTo(-size * 0.7, 0);
      ctx.lineTo(size * 0.7, 0);
      ctx.stroke();
    } else if (unit.domain === "TROOPS") {
      // A small figure: head and body, so troops read differently from rovers.
      ctx.beginPath();
      ctx.arc(0, -size * 0.45, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = size * 0.35;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.1);
      ctx.lineTo(0, size * 0.55);
      ctx.moveTo(-size * 0.45, size * 0.15);
      ctx.lineTo(size * 0.45, size * 0.15);
      ctx.stroke();
    } else {
      ctx.fillRect(-size * 0.7, -size * 0.7, size * 1.4, size * 1.4);
    }
    ctx.restore();
    if (unit.detected > 0) {
      ctx.strokeStyle = COLORS.sam;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(unit.x, unit.y, size * 1.6 + 3 * Math.sin(t * 14), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Battery bar
    const bw = size * 2;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(unit.x - bw / 2, unit.y + size + 3 * u, bw, 3 * u);
    ctx.fillStyle = unit.battery > 50 ? COLORS.base : unit.battery > 25 ? COLORS.corridor : COLORS.sam;
    ctx.fillRect(unit.x - bw / 2, unit.y + size + 3 * u, (bw * Math.max(0, unit.battery)) / 100, 3 * u);
    if (unit.reload > 0) label(ctx, "RELOADING", unit.x, unit.y - size - 8 * u, u, COLORS.corridor, 7);
    else if (unit.slot === 0) {
      label(ctx, spec.callsign, Math.max(34 * u, unit.x), unit.y - size - 8 * u, u, spec.color, 7);
    }
  }

  // Interceptors
  for (const i of sim.interceptors) {
    if (i.spawnDelay > 0) continue;
    const size = Math.max(13, 7 * u);
    ctx.save();
    ctx.translate(i.x, i.y);
    ctx.rotate(i.heading);
    ctx.fillStyle = COLORS.sam;
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size, size * 0.6);
    ctx.lineTo(-size, -size * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    label(ctx, "INTERCEPTOR", Math.min(WORLD - 50 * u, i.x), i.y - size - 8 * u, u, COLORS.sam, 7);
  }

  // Projectiles
  for (const p of sim.projectiles) {
    const color = p.hostile
      ? COLORS.sam
      : p.kind === "TORPEDO"
        ? COLORS.sub
        : p.area > 0
          ? COLORS.corridor
          : COLORS.text;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * u;
    ctx.lineCap = "round";
    for (let i = 1; i < p.trail.length; i++) {
      const a = p.trail[i - 1];
      const b = p.trail[i];
      if (!a || !b) continue;
      ctx.globalAlpha = (i / p.trail.length) * 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = "butt";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (p.area > 0 ? 5 : 3) * u, 0, Math.PI * 2);
    ctx.fill();
  }

  // Effects
  for (const e of sim.effects) {
    const p = e.age / e.life;
    ctx.save();
    if (e.kind === "explosion") {
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.fillStyle = "#ff9d3c";
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (0.25 + 0.75 * p), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff4d6";
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * 0.35 * (1 - p), 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === "smoke") {
      ctx.globalAlpha = (1 - p) * 0.4;
      ctx.fillStyle = "#8b949e";
      ctx.beginPath();
      ctx.arc(e.x + p * 12, e.y - p * 40, e.size * (0.5 + p), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = e.kind === "ping" ? COLORS.base : COLORS.sub;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * p, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function TacticalCanvas({ sim, domain, onTick, onTap }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ sim, domain, onTick });
  latest.current = { sim, domain, onTick };

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;
    let size = 300;
    let dpr = 1;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      size = Math.max(160, Math.floor(Math.min(r.width, r.height)));
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const cur = latest.current;
      cur.onTick(dt);
      const k = (size * dpr) / WORLD;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawScene(ctx, cur.sim, cur.domain, now / 1000, WORLD / size);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={wrapRef} className="flex h-full w-full items-center justify-center overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="tactical-map"
        aria-label="Tactical map. Tap to plot waypoints."
        className="block touch-none cursor-crosshair border border-border select-none"
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (r.width <= 0) return;
          e.preventDefault();
          onTap({
            x: ((e.clientX - r.left) / r.width) * WORLD,
            y: ((e.clientY - r.top) / r.height) * WORLD,
          });
        }}
      />
    </div>
  );
}
