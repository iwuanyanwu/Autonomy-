import {
  BASE_RADIUS,
  BASE_SPEED,
  BLOCKADE_RADIUS,
  DOMAINS,
  DOMAIN_ORDER,
  EW_CHARGE_NEEDED,
  EW_RANGE,
  EW_WINDOW,
  EXTRACT_WINDOW,
  GAUNTLET_CLOCK,
  HOLD_RADIUS,
  IDLE_DRAIN,
  MAX_PHASE_TIME,
  MAX_WAYPOINTS,
  PHASE_LIBRARY,
  QUIET_FACTOR,
  SITE_LABELS,
  STARTING_STANDING,
  TROOP_SIGNATURE,
  WORLD,
  getFaction,
} from "@/data/campaignData";
import { MISSION_COUNT, getMission } from "@/data/missions";
import type {
  CallInKind,
  CampaignState,
  ChoiceId,
  Domain,
  FactionId,
  LogLevel,
  MissionMap,
  MissionSim,
  PhaseId,
  PhaseReport,
  Projectile,
  ProjectileKind,
  Site,
  SiteBehavior,
  SoundId,
  Unit,
  Vec,
  Zone,
} from "@/types/game";

/* ------------------------------------------------------------------ */
/* Tuning                                                              */
/* ------------------------------------------------------------------ */

const SWEEP_SPEED = 1.8;
const BEAM_WIDTH = 0.4;
const IDLE_END = 1.5;
const RELOAD_TIME = 3;
const UNIT_COOLDOWN = 2;
const SITE_COOLDOWN = 4;
const LOCK_TIME: Record<SiteBehavior, number> = { RADAR: 1.6, BATTERY: 2, SONAR: 1.5, NODE: 0 };
const HUNTS: Record<SiteBehavior, Domain[]> = {
  RADAR: ["AIR"],
  BATTERY: ["LAND", "TROOPS"],
  SONAR: ["WATER"],
  NODE: [],
};
const HOSTILE_SHOT: Record<SiteBehavior, { kind: ProjectileKind; speed: number; pk: number }> = {
  RADAR: { kind: "SAM", speed: 230, pk: 0.6 },
  BATTERY: { kind: "SHELL", speed: 260, pk: 0.5 },
  SONAR: { kind: "ENEMY_TORPEDO", speed: 120, pk: 0.75 },
  NODE: { kind: "SAM", speed: 0, pk: 0 },
};
export const CALL_IN: Record<
  CallInKind,
  { kind: ProjectileKind; speed: number; area: number; damage: number; label: string }
> = {
  FIGHTER: { kind: "JET", speed: 300, area: 70, damage: 2, label: "FIGHTER SORTIE" },
  DESTROYER: { kind: "CRUISE", speed: 220, area: 95, damage: 3, label: "DESTROYER STRIKE" },
};

/** Phases in which a unit will shoot on its own. */
const WEAPONS_FREE: PhaseId[] = ["SEAD", "STRIKE", "ASSAULT"];
/** Phases that are won by standing on (or covering) the objective. */
const HOLD_PHASES: PhaseId[] = ["CAPTURE", "HOLD", "BLOCKADE", "DEFEND"];

/* ------------------------------------------------------------------ */
/* Geometry and domain locking                                         */
/* ------------------------------------------------------------------ */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

export function pointInPoly(p: Vec, pts: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (!a || !b) continue;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export const isLand = (map: MissionMap, p: Vec) =>
  map.land.some((l) => pointInPoly(p, l.points)) &&
  !map.lakes.some((l) => pointInPoly(p, l.points));
const inRidge = (map: MissionMap, p: Vec) => map.ridges.some((l) => pointInPoly(p, l.points));
export const inZone = (z: Zone, p: Vec) =>
  p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;

function alongSegment(a: Vec, b: Vec, test: (p: Vec) => boolean): boolean {
  const steps = Math.max(1, Math.ceil(dist(a.x, a.y, b.x, b.y) / 6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (test({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return true;
  }
  return false;
}

/** Ridges block radar and gun line of sight. */
export const hasLineOfSight = (map: MissionMap, a: Vec, b: Vec) =>
  !alongSegment(a, b, (p) => inRidge(map, p));

/** Strict domain lock: subs stay in water, rovers and troops stay on land, drones go anywhere. */
export function terrainOk(map: MissionMap, domain: Domain, p: Vec): boolean {
  if (p.x < 0 || p.y < 0 || p.x > WORLD || p.y > WORLD) return false;
  if (domain === "AIR") return true;
  return domain === "WATER" ? !isLand(map, p) : isLand(map, p);
}

export const pathOk = (map: MissionMap, domain: Domain, a: Vec, b: Vec) =>
  domain === "AIR" || !alongSegment(a, b, (p) => !terrainOk(map, domain, p));

/* ------------------------------------------------------------------ */
/* Campaign                                                            */
/* ------------------------------------------------------------------ */

const zeroDomains = (): Record<Domain, number> => ({ AIR: 0, WATER: 0, LAND: 0, TROOPS: 0 });

export function newCampaign(factionId: FactionId): CampaignState {
  const f = getFaction(factionId);
  return {
    factionId,
    missionIndex: 0,
    pool: { ...f.pool },
    lostTotal: zeroDomains(),
    sorties: f.sorties,
    destroyers: f.destroyers,
    standing: STARTING_STANDING,
    alert: 0,
    attempts: 0,
    carry: { AIR: [], WATER: [], LAND: [], TROOPS: [] },
  };
}

/** Whether the commander can still field the current mission. */
export function campaignViable(c: CampaignState): boolean {
  if (c.standing <= 0 || c.missionIndex >= MISSION_COUNT) return false;
  const mission = getMission(c.factionId, c.missionIndex);
  if (!mission.domains.some((d) => c.pool[d] > 0)) return false;
  return mission.requiredDomains.every((d) => c.pool[d] > 0);
}

function say(sim: MissionSim, level: LogLevel, text: string, sound?: SoundId) {
  sim.events.push(sound ? { level, text, sound } : { level, text });
}

function relocateMobile(sim: MissionSim): boolean {
  let moved = false;
  for (const s of sim.sites) {
    if (!s.alive || s.alt.length === 0) continue;
    const slot = s.altIndex % s.alt.length;
    const next = s.alt[slot];
    if (!next) continue;
    s.alt[slot] = { x: s.x, y: s.y };
    s.x = next.x;
    s.y = next.y;
    s.altIndex++;
    s.discovered = false;
    s.trackId = null;
    s.track = 0;
    moved = true;
  }
  return moved;
}

export function createMission(
  campaign: CampaignState,
  choice: ChoiceId,
  seed: number = Date.now(),
): MissionSim {
  const mission = getMission(campaign.factionId, campaign.missionIndex);
  const faction = getFaction(campaign.factionId);
  const map = mission.map;
  const rng = mulberry32(seed);
  const mods = { stealth: choice === "STEALTH", wide: choice === "REJECT", blind: false };
  const widen = mods.wide ? 1.25 : 1;

  const sites: Site[] = map.sites.map((d) => ({
    id: d.id,
    kind: d.priority ? faction.ewPriority : d.kind,
    behavior: d.behavior,
    x: d.x,
    y: d.y,
    radius: d.radius,
    angle: rng() * Math.PI * 2,
    alive: true,
    discovered: false,
    suppressed: 0,
    alt: (d.alt ?? []).map((v) => ({ ...v })),
    altIndex: 0,
    priority: d.priority ?? false,
    channelNet: d.channelNet ?? false,
    lock: 0,
    track: 0,
    trackId: null,
    cooldown: 0,
    alerted: false,
    incoming: 0,
  }));

  const units: Unit[] = [];
  for (const domain of DOMAIN_ORDER) {
    const spec = DOMAINS[domain];
    const at = map.launch[domain];
    if (!at || !mission.domains.includes(domain)) continue;
    const count = Math.min(spec.fielded, campaign.pool[domain]);
    const maxAmmo =
      mods.stealth && domain !== "WATER" ? Math.max(1, spec.maxAmmo - 1) : spec.maxAmmo;
    for (let slot = 0; slot < count; slot++) {
      units.push({
        id: `${domain}-${slot}`,
        domain,
        callsign: `${spec.callsign} ${slot + 1}`,
        slot,
        x: at.x + slot * 26,
        y: at.y + slot * 10,
        heading: -Math.PI / 2,
        alive: true,
        extracted: false,
        battery: 100,
        ammo: maxAmmo,
        maxAmmo,
        wpIndex: 0,
        delay: 0,
        cooldown: 0,
        detected: 0,
        resupplied: false,
        reload: 0,
        lowWarned: false,
      });
    }
  }

  const firstPhase = mission.phases[0] ?? "RECON";

  const sim: MissionSim = {
    campaign,
    mission,
    map,
    gauntlet: mission.gauntlet,
    phaseIndex: 0,
    phase: firstPhase,
    units,
    sites,
    objective: {
      x: map.objective.x,
      y: map.objective.y,
      hp: mission.objectiveHp,
      maxHp: mission.objectiveHp,
      label: mission.objectiveLabel,
      discovered: false,
      torpedoOnly: mission.torpedoOnly,
      incoming: 0,
    },
    projectiles: [],
    effects: [],
    interceptors: [],
    routes: { AIR: [], WATER: [], LAND: [], TROOPS: [] },
    pendingCallIns: [],
    time: 0,
    running: false,
    finished: false,
    idle: 0,
    alert: mods.wide ? Math.max(0, campaign.alert - 1) : campaign.alert,
    alertEvents: 0,
    interceptorScrambled: false,
    relocatePending: false,
    shake: 0,
    subQuiet: true,
    extractWindow: EXTRACT_WINDOW * widen,
    clock: mission.gauntlet ? GAUNTLET_CLOCK * widen : null,
    clockExpired: false,
    ew: { charge: 0, spent: false },
    mods,
    events: [],
    nextId: 1,
    phaseLost: zeroDomains(),
    missionLost: zeroDomains(),
    phaseSpent: { sorties: 0, destroyers: 0 },
    missionSpent: { sorties: 0, destroyers: 0 },
    hold: 0,
    holdNeeded: mission.holdSeconds,
    defendTimer: 0,
    rng,
  };

  say(
    sim,
    "info",
    `MISSION ${mission.index + 1} · ${mission.objectiveLabel}. Phase 1/${mission.phases.length} ${firstPhase}.`,
    "phase",
  );
  if (campaign.attempts > 0) {
    say(sim, "warn", `Attempt ${campaign.attempts + 1}: the enemy remembers the last raid. Radar coverage is wider.`);
    if (campaign.alert > 0 && relocateMobile(sim)) {
      say(sim, "warn", "Mobile batteries relocated before you arrived. Old recon is useless.");
    }
  }
  if (choice === "REJECT") {
    campaign.standing = Math.max(0, campaign.standing - 1);
    say(sim, "warn", `Order rejected. Alternate approach: timing windows widened. Command standing ${campaign.standing}/${STARTING_STANDING}.`);
  }
  if (choice === "STEALTH") {
    say(sim, "info", "Stealth profile: enemy detection range -20%. Every unit except the sub carries one weapon fewer.");
  }
  if (choice === "AIR_SUPPORT" && campaign.sorties > 0) {
    campaign.sorties--;
    sim.missionSpent.sorties++;
    let best: Site | null = null;
    let bestD = Infinity;
    for (const s of sites) {
      if (s.behavior !== "RADAR") continue;
      const d = dist(s.x, s.y, map.objective.x, map.objective.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best) {
      best.alive = false;
      best.discovered = true;
      say(sim, "good", `Pre-launch fighter sweep destroyed a ${SITE_LABELS[best.kind]}. Sorties left: ${campaign.sorties}.`);
    }
  }
  if (units.length === 0) say(sim, "alert", "No assets left to field.");
  return sim;
}

/* ------------------------------------------------------------------ */
/* Planning                                                            */
/* ------------------------------------------------------------------ */

const active = (u: Unit) => u.alive && !u.extracted;

export function validateWaypoint(sim: MissionSim, domain: Domain, p: Vec): string | null {
  const spec = DOMAINS[domain];
  if (sim.running || sim.finished) return "Phase is executing. Wait for it to finish.";
  const units = sim.units.filter((u) => u.domain === domain && active(u));
  if (units.length === 0) return `${spec.label} OFFLINE: none in the field.`;
  const route = sim.routes[domain];
  if (route.length >= MAX_WAYPOINTS) return `Waypoint limit (${MAX_WAYPOINTS}) reached for ${spec.label}.`;
  if (!terrainOk(sim.map, domain, p)) {
    if (domain === "WATER") return "DOMAIN LOCK: UUV SUB cannot leave the water. Tap a water zone.";
    if (domain !== "AIR") return `DOMAIN LOCK: ${spec.label} cannot enter water. Tap a land zone.`;
    return "Outside the theater.";
  }
  const prev = route[route.length - 1];
  const starts: Vec[] = prev ? [prev] : units;
  if (starts.some((s) => !pathOk(sim.map, domain, s, p))) {
    return domain === "WATER"
      ? "DOMAIN LOCK: that leg crosses land. Plot the sub around it."
      : "DOMAIN LOCK: that leg crosses water. Plot a route around it.";
  }
  return null;
}

export function addWaypoint(sim: MissionSim, domain: Domain, p: Vec): string | null {
  const err = validateWaypoint(sim, domain, p);
  if (err) return err;
  sim.routes[domain].push({ x: Math.round(p.x), y: Math.round(p.y) });
  return null;
}

export function clearRoute(sim: MissionSim, domain: Domain) {
  if (!sim.running) sim.routes[domain] = [];
}

export function queueCallIn(sim: MissionSim, kind: CallInKind, p: Vec): string | null {
  if (sim.running || sim.finished) return "Phase is executing. Wait for it to finish.";
  if (!WEAPONS_FREE.includes(sim.phase)) {
    return "Manned support is only released during SEAD, STRIKE and ASSAULT.";
  }
  const c = sim.campaign;
  if (kind === "FIGHTER") {
    if (c.sorties <= 0) return "No fighter sorties left in the campaign.";
    c.sorties--;
    sim.phaseSpent.sorties++;
    sim.missionSpent.sorties++;
  } else {
    if (c.destroyers <= 0) return "No destroyer strikes left in the campaign.";
    c.destroyers--;
    sim.phaseSpent.destroyers++;
    sim.missionSpent.destroyers++;
  }
  sim.pendingCallIns.push({ kind, x: p.x, y: p.y });
  return null;
}

/** Cancels queued call-ins that have not launched yet and refunds them. */
export function cancelCallIns(sim: MissionSim) {
  if (sim.running) return;
  for (const c of sim.pendingCallIns) {
    if (c.kind === "FIGHTER") {
      sim.campaign.sorties++;
      sim.phaseSpent.sorties--;
      sim.missionSpent.sorties--;
    } else {
      sim.campaign.destroyers++;
      sim.phaseSpent.destroyers--;
      sim.missionSpent.destroyers--;
    }
  }
  sim.pendingCallIns = [];
}

export function executePhase(sim: MissionSim): string | null {
  if (sim.running) return "Phase already executing.";
  if (sim.finished) return "Phase complete. Review the debrief.";
  for (const u of sim.units) {
    u.wpIndex = 0;
    u.delay = sim.routes[u.domain].length > 0 ? u.slot * 0.9 : 0;
    u.reload = 0;
  }
  for (const c of sim.pendingCallIns) {
    const spec = CALL_IN[c.kind];
    const from = c.kind === "FIGHTER" ? sim.map.base : sim.map.seaEdge;
    sim.projectiles.push({
      id: sim.nextId++,
      kind: spec.kind,
      hostile: false,
      x: from.x,
      y: from.y,
      tx: c.x,
      ty: c.y,
      speed: spec.speed,
      life: 30,
      pk: 1,
      damage: spec.damage,
      area: spec.area,
      targetUnit: null,
      targetSite: null,
      targetObjective: false,
      trail: [],
    });
    say(sim, "info", `${spec.label} inbound.`, "launch");
  }
  sim.pendingCallIns = [];
  sim.time = 0;
  sim.idle = 0;
  sim.running = true;
  say(sim, "info", `EXECUTING ${sim.phase}.`, "select");
  return null;
}

/* ------------------------------------------------------------------ */
/* Execution                                                           */
/* ------------------------------------------------------------------ */

function killUnit(sim: MissionSim, u: Unit, reason: string) {
  if (!u.alive) return;
  u.alive = false;
  const c = sim.campaign;
  c.pool[u.domain] = Math.max(0, c.pool[u.domain] - 1);
  c.lostTotal[u.domain]++;
  sim.phaseLost[u.domain]++;
  sim.missionLost[u.domain]++;
  sim.effects.push({ kind: "explosion", x: u.x, y: u.y, age: 0, life: 0.9, size: 34 });
  sim.effects.push({ kind: "smoke", x: u.x, y: u.y, age: 0, life: 2.4, size: 26 });
  sim.shake = 1;
  say(sim, "alert", `${u.callsign} LOST: ${reason}. ${DOMAINS[u.domain].label} pool now ${c.pool[u.domain]}.`, "explosion");
}

function raiseAlert(sim: MissionSim) {
  sim.alert = Math.min(3, sim.alert + 1);
  sim.alertEvents++;
  sim.relocatePending = true;
  if (sim.alertEvents >= 2 && !sim.interceptorScrambled) {
    sim.interceptorScrambled = true;
    const s = sim.map.interceptorSpawn;
    sim.interceptors.push({ x: s.x, y: s.y, heading: Math.PI, life: 20, cooldown: 1, spawnDelay: 2.5 });
    say(sim, "alert", "Enemy network alerted: interceptors scrambling.", "alarm");
  }
}

function detectRadius(sim: MissionSim, s: Site): number {
  return s.radius * (sim.mods.stealth ? 0.8 : 1) * (sim.campaign.attempts > 0 ? 1.1 : 1);
}

function fire(
  sim: MissionSim,
  from: Vec,
  to: Vec,
  shot: { kind: ProjectileKind; speed: number; pk: number },
  extra: Partial<Projectile>,
) {
  sim.projectiles.push({
    id: sim.nextId++,
    kind: shot.kind,
    hostile: false,
    x: from.x,
    y: from.y,
    tx: to.x,
    ty: to.y,
    speed: shot.speed,
    life: 9,
    pk: shot.pk,
    damage: 1,
    area: 0,
    targetUnit: null,
    targetSite: null,
    targetObjective: false,
    trail: [],
    ...extra,
  });
}

function moveUnits(sim: MissionSim, dt: number) {
  for (const u of sim.units) {
    if (!active(u)) continue;
    u.cooldown = Math.max(0, u.cooldown - dt);
    u.detected = Math.max(0, u.detected - dt);
    u.battery -= IDLE_DRAIN * dt;
    const spec = DOMAINS[u.domain];
    const route = sim.routes[u.domain];
    if (u.delay > 0) {
      u.delay -= dt;
    } else {
      const wp = route[u.wpIndex];
      if (wp) {
        const tx = u.domain === "AIR" ? wp.x + u.slot * 26 : wp.x;
        const ty = u.domain === "AIR" ? wp.y + u.slot * 10 : wp.y;
        const d = dist(u.x, u.y, tx, ty);
        const quiet = u.domain === "WATER" && sim.subQuiet;
        const step = BASE_SPEED * spec.speed * (quiet ? QUIET_FACTOR : 1) * dt;
        if (d <= step) {
          u.battery -= d * spec.drainPerPx;
          u.x = tx;
          u.y = ty;
          u.wpIndex++;
        } else {
          const nx = u.x + ((tx - u.x) / d) * step;
          const ny = u.y + ((ty - u.y) / d) * step;
          if (!terrainOk(sim.map, u.domain, { x: nx, y: ny })) {
            u.wpIndex = route.length;
            say(sim, "warn", `${u.callsign} halted: domain lock.`, "buzz");
          } else {
            u.heading = Math.atan2(ty - u.y, tx - u.x);
            u.x = nx;
            u.y = ny;
            u.battery -= step * spec.drainPerPx;
          }
        }
      }
    }
    if (u.battery <= 25 && !u.lowWarned) {
      u.lowWarned = true;
      say(sim, "warn", `${u.callsign} battery low (${Math.max(0, Math.round(u.battery))}%). Resupply soon.`, "buzz");
    }
    if (u.battery <= 0) {
      u.battery = 0;
      killUnit(sim, u, "battery exhausted");
    }
  }
}

const moving = (sim: MissionSim, u: Unit) =>
  active(u) && (u.delay > 0 || u.wpIndex < sim.routes[u.domain].length) && sim.routes[u.domain].length > 0;

function sense(sim: MissionSim) {
  const o = sim.objective;
  for (const u of sim.units) {
    if (!active(u)) continue;
    const range = DOMAINS[u.domain].sensor;
    for (const s of sim.sites) {
      if (s.discovered || dist(u.x, u.y, s.x, s.y) > range) continue;
      s.discovered = true;
      sim.effects.push({ kind: "ping", x: s.x, y: s.y, age: 0, life: 1.2, size: 60 });
      say(sim, "info", `${u.callsign} mapped a ${SITE_LABELS[s.kind]}${s.alive ? "" : " (destroyed)"}.`, "ping");
    }
    if (!o.discovered && dist(u.x, u.y, o.x, o.y) <= range) {
      o.discovered = true;
      sim.effects.push({ kind: "ping", x: o.x, y: o.y, age: 0, life: 1.6, size: 90 });
      say(sim, "good", `${u.callsign} located the primary objective: ${o.label}.`, "ping");
    }
  }
}

function resupply(sim: MissionSim, dt: number): boolean {
  let reloading = false;
  for (const u of sim.units) {
    if (!active(u) || moving(sim, u)) continue;
    const needs = u.battery < 99 || u.ammo < u.maxAmmo;
    const inSupply =
      sim.map.corridor.some((z) => inZone(z, u)) ||
      dist(u.x, u.y, sim.map.base.x, sim.map.base.y) <= BASE_RADIUS;
    if (!needs || !inSupply) {
      u.reload = 0;
      continue;
    }
    reloading = true;
    u.reload += dt;
    if (u.reload >= RELOAD_TIME) {
      u.reload = 0;
      u.battery = 100;
      u.ammo = u.maxAmmo;
      u.resupplied = true;
      u.lowWarned = false;
      say(sim, "good", `${u.callsign} resupplied: battery 100%, ${DOMAINS[u.domain].weapon} x${u.maxAmmo}.`, "click");
    }
  }
  return reloading;
}

function electronicWarfare(sim: MissionSim, dt: number): boolean {
  if (!sim.gauntlet || sim.ew.spent || sim.phase === "RECON") return false;
  const node = sim.sites.find((s) => s.priority);
  if (!node || !node.alive) return false;
  const inRange = sim.units.filter(
    (u) => active(u) && u.domain === "AIR" && dist(u.x, u.y, node.x, node.y) <= EW_RANGE,
  ).length;
  if (inRange === 0) return false;
  sim.ew.charge += inRange * dt;
  if (sim.ew.charge >= EW_CHARGE_NEEDED) {
    sim.ew.charge = EW_CHARGE_NEEDED;
    sim.ew.spent = true;
    node.suppressed = EW_WINDOW * (sim.mods.wide ? 1.25 : 1);
    node.discovered = true;
    say(sim, "good", `EW BARRAGE: ${SITE_LABELS[node.kind]} jammed for ${Math.round(node.suppressed)}s. Pods burned out.`, "phase");
    return false;
  }
  return true;
}

function hostileSites(sim: MissionSim, dt: number) {
  const node = sim.sites.find((s) => s.priority);
  const nodeActive = !!node && node.alive && node.suppressed <= 0;
  const lockScale = (sim.mods.blind ? 0.7 : 1) * (sim.mods.wide ? 1.3 : 1);
  for (const s of sim.sites) {
    if (!s.alive) continue;
    if (s.behavior === "RADAR") s.angle = (s.angle + SWEEP_SPEED * dt) % (Math.PI * 2);
    s.cooldown = Math.max(0, s.cooldown - dt);
    if (s.suppressed > 0) {
      s.suppressed -= dt;
      if (s.suppressed <= 0) {
        s.suppressed = 0;
        say(sim, "warn", `${SITE_LABELS[s.kind]} is back online. The jam has expired.`, "alarm");
      }
      continue;
    }
    const hunts = HUNTS[s.behavior];
    if (hunts.length === 0) continue;
    if (s.channelNet && sim.gauntlet && sim.objective.hp <= 0) continue;
    const radius = detectRadius(sim, s);
    let target: Unit | null = null;
    for (const u of sim.units) {
      if (!active(u) || !hunts.includes(u.domain)) continue;
      const seen = u.domain === "TROOPS" ? radius * TROOP_SIGNATURE : radius;
      if (dist(u.x, u.y, s.x, s.y) > seen) continue;
      if (s.behavior === "SONAR") {
        const loud = moving(sim, u) && u.delay <= 0 && !sim.subQuiet;
        if (!loud && !(s.channelNet && nodeActive)) continue;
      } else {
        if (!hasLineOfSight(sim.map, s, u)) continue;
        if (s.behavior === "RADAR" && s.trackId !== u.id) {
          const bearing = Math.atan2(u.y - s.y, u.x - s.x);
          let diff = Math.abs(bearing - s.angle) % (Math.PI * 2);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff > BEAM_WIDTH) continue;
        }
      }
      if (!target || u.id === s.trackId) target = u;
    }
    if (!target) {
      s.trackId = null;
      s.track = 0;
      s.lock = 0;
      continue;
    }
    const lockTime = LOCK_TIME[s.behavior] * lockScale;
    if (s.trackId !== target.id) {
      s.trackId = target.id;
      s.track = 0;
      s.discovered = true;
      say(sim, "alert", `${SITE_LABELS[s.kind]} is tracking ${target.callsign}. Lock-on building.`, "alarm");
      if (!s.alerted) {
        s.alerted = true;
        raiseAlert(sim);
      }
    }
    target.detected = 0.6;
    s.track += dt;
    s.lock = Math.min(1, s.track / lockTime);
    if (s.track >= lockTime && s.cooldown <= 0) {
      const shot = HOSTILE_SHOT[s.behavior];
      fire(sim, s, target, { ...shot, pk: shot.pk + (sim.mods.blind ? 0.15 : 0) }, {
        hostile: true,
        targetUnit: target.id,
      });
      s.cooldown = SITE_COOLDOWN;
      s.track = lockTime * 0.4;
      say(sim, "alert", `${SITE_LABELS[s.kind]} fired on ${target.callsign}!`, "launch");
    }
  }
}

/** During DEFEND, live sites in range of the objective shell it. */
function defendPressure(sim: MissionSim, dt: number) {
  if (sim.phase !== "DEFEND") return;
  const o = sim.objective;
  if (o.hp <= 0) return;
  sim.defendTimer += dt;
  if (sim.defendTimer < 4) return;
  sim.defendTimer = 0;
  let hits = 0;
  for (const s of sim.sites) {
    if (!s.alive || s.suppressed > 0) continue;
    if (dist(s.x, s.y, o.x, o.y) > s.radius) continue;
    hits++;
  }
  if (hits === 0) return;
  o.hp = Math.max(0, o.hp - hits);
  o.discovered = true;
  sim.effects.push({ kind: "explosion", x: o.x, y: o.y, age: 0, life: 0.9, size: 40 });
  sim.shake = Math.max(sim.shake, 0.6);
  say(
    sim,
    "alert",
    hits > 0 && o.hp > 0
      ? `Enemy guns shelling ${o.label}. Integrity ${o.hp}/${o.maxHp}.`
      : `${o.label} has been flattened. The position is lost.`,
    "explosion",
  );
}

function interceptors(sim: MissionSim, dt: number) {
  for (const i of sim.interceptors) {
    if (i.spawnDelay > 0) {
      i.spawnDelay -= dt;
      continue;
    }
    i.life -= dt;
    i.cooldown = Math.max(0, i.cooldown - dt);
    let prey: Unit | null = null;
    let best = Infinity;
    for (const u of sim.units) {
      if (!active(u) || u.domain !== "AIR") continue;
      const d = dist(u.x, u.y, i.x, i.y);
      if (d < best) {
        best = d;
        prey = u;
      }
    }
    const goal: Vec = prey ?? sim.map.interceptorSpawn;
    const d = dist(i.x, i.y, goal.x, goal.y);
    if (d > 60) {
      i.heading = Math.atan2(goal.y - i.y, goal.x - i.x);
      i.x += Math.cos(i.heading) * 115 * dt;
      i.y += Math.sin(i.heading) * 115 * dt;
    }
    if (prey && best < 120 && i.cooldown <= 0) {
      fire(sim, i, prey, { kind: "SAM", speed: 260, pk: 0.45 }, { hostile: true, targetUnit: prey.id });
      i.cooldown = 3.5;
      prey.detected = 0.6;
      say(sim, "alert", `Interceptor fired on ${prey.callsign}!`, "launch");
    }
    if (!prey) i.life = Math.min(i.life, 3);
  }
  sim.interceptors = sim.interceptors.filter((i) => i.life > 0);
}

function friendlyFire(sim: MissionSim) {
  if (!WEAPONS_FREE.includes(sim.phase)) return;
  const o = sim.objective;
  for (const u of sim.units) {
    if (!active(u) || u.ammo <= 0 || u.cooldown > 0 || u.delay > 0) continue;
    const spec = DOMAINS[u.domain];
    const torpedo = u.domain === "WATER";
    const shot = torpedo
      ? { kind: "TORPEDO" as const, speed: 150, pk: 0.9 }
      : { kind: "MISSILE" as const, speed: 230, pk: 0.85 };
    if (
      sim.phase === "STRIKE" &&
      o.discovered &&
      o.hp - o.incoming > 0 &&
      (!o.torpedoOnly || torpedo) &&
      dist(u.x, u.y, o.x, o.y) <= spec.weaponRange
    ) {
      u.ammo--;
      u.cooldown = UNIT_COOLDOWN;
      o.incoming += spec.damage;
      fire(sim, u, o, shot, { targetObjective: true, damage: spec.damage });
      say(sim, "info", `${u.callsign} fired ${spec.weapon} at ${o.label}. ${u.ammo} left.`, "launch");
      continue;
    }
    // A torpedo-only fortress can only be hurt by the sub, so it saves every fish for it.
    if (torpedo && o.torpedoOnly && o.hp > 0) continue;
    let best: Site | null = null;
    let bestD = spec.weaponRange;
    for (const s of sim.sites) {
      if (!s.alive || !s.discovered || s.priority || s.channelNet || s.incoming > 0) continue;
      if (torpedo ? s.behavior === "RADAR" : s.behavior === "SONAR") continue;
      const d = dist(u.x, u.y, s.x, s.y);
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best) {
      u.ammo--;
      u.cooldown = UNIT_COOLDOWN;
      best.incoming++;
      fire(sim, u, best, shot, { targetSite: best.id });
      say(sim, "info", `${u.callsign} fired ${spec.weapon} at ${SITE_LABELS[best.kind]}. ${u.ammo} left.`, "launch");
    }
  }
}

function destroySite(sim: MissionSim, s: Site, by: string) {
  s.alive = false;
  s.discovered = true;
  s.trackId = null;
  s.lock = 0;
  sim.effects.push({ kind: "explosion", x: s.x, y: s.y, age: 0, life: 1, size: 44 });
  sim.effects.push({ kind: "smoke", x: s.x, y: s.y, age: 0, life: 3, size: 30 });
  sim.shake = Math.max(sim.shake, 0.7);
  say(sim, "good", `${SITE_LABELS[s.kind]} destroyed by ${by}.`, "explosion");
}

function hitObjective(sim: MissionSim, damage: number, by: string) {
  const o = sim.objective;
  if (o.hp <= 0) return;
  o.hp = Math.max(0, o.hp - damage);
  o.discovered = true;
  sim.effects.push({ kind: "explosion", x: o.x, y: o.y, age: 0, life: 1.1, size: 50 });
  sim.shake = 1;
  if (o.hp <= 0) {
    sim.effects.push({ kind: "smoke", x: o.x, y: o.y, age: 0, life: 4, size: 40 });
    say(sim, "good", `PRIMARY OBJECTIVE DESTROYED: ${o.label} (${by}).`, "explosion");
    if (sim.gauntlet) say(sim, "good", "Channel sonar net has lost power. Flank speed is safe in the channel.");
  } else {
    say(sim, "good", `${o.label} hit by ${by}. Integrity ${o.hp}/${o.maxHp}.`, "explosion");
  }
}

function projectiles(sim: MissionSim, dt: number) {
  const o = sim.objective;
  const keep: Projectile[] = [];
  for (const p of sim.projectiles) {
    const unit = p.targetUnit ? sim.units.find((u) => u.id === p.targetUnit) : undefined;
    if (unit && active(unit)) {
      p.tx = unit.x;
      p.ty = unit.y;
    }
    p.life -= dt;
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 14) p.trail.shift();
    const d = dist(p.x, p.y, p.tx, p.ty);
    const step = p.speed * dt;
    if (d > step && p.life > 0) {
      p.x += ((p.tx - p.x) / d) * step;
      p.y += ((p.ty - p.y) / d) * step;
      keep.push(p);
      continue;
    }
    p.x = p.tx;
    p.y = p.ty;
    const hit = sim.rng() < p.pk;
    const miss = () =>
      sim.effects.push({ kind: "splash", x: p.x + 14, y: p.y - 10, age: 0, life: 0.7, size: 18 });
    if (p.hostile) {
      if (unit && active(unit) && p.life > 0) {
        if (hit) {
          killUnit(sim, unit, p.kind === "SAM" ? "shot down" : p.kind === "SHELL" ? "hit by gunfire" : "torpedoed");
        } else {
          miss();
          say(sim, "warn", `${unit.callsign} evaded incoming fire.`);
        }
      }
    } else if (p.area > 0) {
      const name = p.kind === "JET" ? "fighter sortie" : "destroyer strike";
      sim.effects.push({ kind: "explosion", x: p.x, y: p.y, age: 0, life: 1.1, size: p.area });
      sim.shake = 1;
      let any = false;
      for (const s of sim.sites) {
        if (!s.alive || s.priority || s.channelNet) continue;
        if (dist(s.x, s.y, p.x, p.y) <= p.area) {
          destroySite(sim, s, name);
          any = true;
        }
      }
      if (o.hp > 0 && dist(o.x, o.y, p.x, p.y) <= p.area) {
        any = true;
        if (o.torpedoOnly) say(sim, "warn", `${o.label} shrugged off the ${name}. Only torpedoes reach it.`);
        else hitObjective(sim, p.damage, name);
      }
      if (!any) say(sim, "warn", `The ${name} hit nothing of value.`, "explosion");
    } else if (p.targetObjective) {
      o.incoming = Math.max(0, o.incoming - p.damage);
      if (hit) hitObjective(sim, p.damage, p.kind === "TORPEDO" ? "torpedo" : "missile");
      else {
        miss();
        say(sim, "warn", "Weapon missed the objective.");
      }
    } else if (p.targetSite) {
      const s = sim.sites.find((x) => x.id === p.targetSite);
      if (s) {
        s.incoming = Math.max(0, s.incoming - 1);
        if (s.alive && hit) destroySite(sim, s, p.kind === "TORPEDO" ? "torpedo" : "missile");
        else if (s.alive) {
          miss();
          say(sim, "warn", `Weapon missed the ${SITE_LABELS[s.kind]}.`);
        }
      }
    }
  }
  sim.projectiles = keep;
}

function ageEffects(sim: MissionSim, dt: number) {
  for (const e of sim.effects) e.age += dt;
  sim.effects = sim.effects.filter((e) => e.age < e.life);
  sim.shake = Math.max(0, sim.shake - dt * 2.2);
}

/** Fills the CAPTURE / HOLD / BLOCKADE / DEFEND meter while units cover the objective. */
function holdProgress(sim: MissionSim, dt: number): boolean {
  if (!HOLD_PHASES.includes(sim.phase)) return false;
  const o = sim.objective;
  const radius = sim.phase === "BLOCKADE" ? BLOCKADE_RADIUS : HOLD_RADIUS;
  const inside = sim.units.filter((u) => active(u) && dist(u.x, u.y, o.x, o.y) <= radius);
  if (inside.length === 0) return false;
  sim.hold = Math.min(sim.holdNeeded, sim.hold + dt * inside.length);
  return true;
}

/** Keeps radars sweeping and effects fading while the player is planning. */
export function tickIdle(sim: MissionSim, dt: number) {
  for (const s of sim.sites) {
    if (s.alive && s.behavior === "RADAR") s.angle = (s.angle + SWEEP_SPEED * dt) % (Math.PI * 2);
  }
  ageEffects(sim, dt);
}

export function stepSim(sim: MissionSim, dt: number) {
  if (!sim.running) return;
  sim.time += dt;
  moveUnits(sim, dt);
  sense(sim);
  const charging = electronicWarfare(sim, dt);
  hostileSites(sim, dt);
  defendPressure(sim, dt);
  interceptors(sim, dt);
  friendlyFire(sim);
  projectiles(sim, dt);
  const reloading = resupply(sim, dt);
  const holding = holdProgress(sim, dt);
  ageEffects(sim, dt);

  let done = false;
  if (sim.clock !== null) {
    sim.clock -= dt;
    if (sim.clock <= 0) {
      sim.clock = 0;
      sim.clockExpired = true;
      say(sim, "alert", "TIMING WINDOW CLOSED: enemy reserves have converged.", "alarm");
      done = true;
    }
  }
  if (sim.phase === "EXTRACT") {
    for (const u of sim.units) {
      if (active(u) && sim.map.extraction.some((z) => inZone(z, u))) {
        u.extracted = true;
        say(sim, "good", `${u.callsign} extracted.`, "ping");
      }
    }
    sim.extractWindow -= dt;
    if (sim.extractWindow <= 0) {
      sim.extractWindow = 0;
      say(sim, "alert", "Extraction window closed: enemy reserves are in the zone.", "alarm");
      done = true;
    }
  }
  if (HOLD_PHASES.includes(sim.phase) && sim.hold >= sim.holdNeeded && sim.holdNeeded > 0) {
    done = true;
  }
  if (sim.phase === "DEFEND" && sim.objective.hp <= 0) done = true;

  const inPlay = sim.units.filter(active);
  const busy =
    inPlay.some((u) => moving(sim, u)) ||
    sim.projectiles.length > 0 ||
    charging ||
    reloading ||
    holding ||
    // A phase never ends while a site is still locking on: parking inside a bubble is fatal.
    sim.sites.some((s) => s.alive && s.trackId !== null);
  sim.idle = busy ? 0 : sim.idle + dt;
  if (sim.idle >= IDLE_END || sim.time >= MAX_PHASE_TIME) done = true;
  if (inPlay.length === 0 && sim.projectiles.length === 0 && sim.idle >= 0.6) done = true;
  if (done) {
    sim.running = false;
    sim.finished = true;
  }
}

/* ------------------------------------------------------------------ */
/* Phase gating and debrief                                            */
/* ------------------------------------------------------------------ */

/** Call once when a phase finishes. Applies end-of-phase losses and scores the phase. */
export function buildReport(sim: MissionSim): PhaseReport {
  const o = sim.objective;
  const lines: string[] = [];
  let success = false;
  let critical = false;
  let headline = "";
  const isLast = sim.phaseIndex >= sim.mission.phases.length - 1;

  if (sim.phase === "EXTRACT") {
    for (const u of sim.units) {
      if (active(u)) killUnit(sim, u, "left behind when reserves converged");
    }
  }
  const alive = sim.units.filter((u) => u.alive);
  const inPlay = alive.filter((u) => !u.extracted);
  const sitesDown = sim.sites.filter((s) => !s.alive).length;
  const jammed = sim.sites.some((s) => s.alive && s.suppressed > 0);
  const holdPct = sim.holdNeeded > 0 ? Math.min(100, Math.round((sim.hold / sim.holdNeeded) * 100)) : 0;

  switch (sim.phase) {
    case "RECON": {
      success = o.discovered;
      const mapped = sim.sites.filter((s) => s.discovered).length;
      headline = success ? "OBJECTIVE LOCATED" : "RECON INCOMPLETE";
      lines.push(`Defence sites mapped: ${mapped}/${sim.sites.length}.`);
      lines.push(
        success
          ? `${o.label} fixed. Strike coordinates are good.`
          : "The objective was not found. You go into the next phase blind: enemy locks are faster and deadlier.",
      );
      break;
    }
    case "SEAD":
      success = sim.gauntlet ? sim.ew.spent : sitesDown > 0 || jammed;
      headline = success ? "AIR DEFENCES DEGRADED" : "AIR DEFENCES INTACT";
      lines.push(`Defence sites destroyed: ${sitesDown}/${sim.sites.length}.`);
      if (sim.gauntlet) {
        lines.push(
          jammed
            ? "The jam is holding. The sub must clear the channel at QUIET speed before it expires."
            : sim.ew.spent
              ? "The jam has already expired."
              : "No EW barrage fired. The channel net will hear any sub, at any speed.",
        );
      } else if (!success) {
        lines.push("Nothing suppressed. You may bypass the bubbles, but every site is still hunting.");
      }
      break;
    case "STRIKE":
      success = o.hp <= 0;
      headline = success ? "OBJECTIVE DESTROYED" : "STRIKE FAILED";
      if (success) lines.push(`${o.label} is burning.`);
      else {
        critical = true;
        lines.push(
          o.discovered
            ? `${o.label} survived at ${o.hp}/${o.maxHp}. The mission must be re-flown.`
            : `${o.label} was never located, so nothing could engage it. The mission must be re-flown.`,
        );
      }
      break;
    case "ASSAULT":
      success = sitesDown > 0 || o.hp <= 0;
      headline = success ? "DEFENCES BROKEN" : "ASSAULT REPULSED";
      lines.push(`Defence sites destroyed: ${sitesDown}/${sim.sites.length}.`);
      lines.push(
        success
          ? "The approach is open. Move in and take the objective."
          : "The defenders are still in place. Nothing was cleared on the approach.",
      );
      break;
    case "CAPTURE":
      success = sim.holdNeeded > 0 && sim.hold >= sim.holdNeeded;
      headline = success ? "OBJECTIVE SECURED" : "CAPTURE INCOMPLETE";
      lines.push(`Capture progress: ${holdPct}%.`);
      lines.push(
        success
          ? `${o.label} is ours.`
          : "Nobody held the objective long enough. The position was not taken.",
      );
      break;
    case "HOLD":
      success = sim.holdNeeded > 0 && sim.hold >= sim.holdNeeded;
      headline = success ? "POSITION HELD" : "POSITION LOST";
      lines.push(`Hold progress: ${holdPct}%.`);
      lines.push(
        success ? `${o.label} held against the counter-attack.` : "The position was not held long enough.",
      );
      break;
    case "BLOCKADE":
      success = sim.holdNeeded > 0 && sim.hold >= sim.holdNeeded;
      headline = success ? "STRAIT CLOSED" : "BLOCKADE INCOMPLETE";
      lines.push(`Blockade coverage: ${holdPct}%.`);
      lines.push(
        success ? "The chokepoint is closed and the sea lane is covered." : "The sea lane was never fully covered.",
      );
      break;
    case "DEFEND":
      success = sim.holdNeeded > 0 && sim.hold >= sim.holdNeeded && o.hp > 0;
      headline = success ? "POSITION HELD" : "POSITION OVERRUN";
      lines.push(`Hold progress: ${holdPct}%. Objective integrity ${o.hp}/${o.maxHp}.`);
      lines.push(
        success
          ? "The position held. Relief is on the way."
          : o.hp <= 0
            ? "The objective was flattened. The position is lost."
            : "The position was not held long enough.",
      );
      break;
    case "RESUPPLY":
      success = alive.some((u) => u.resupplied);
      headline = success ? "FORCE RESUPPLIED" : "NO RESUPPLY";
      lines.push(
        success
          ? `${alive.filter((u) => u.resupplied).length} unit(s) reloaded and recharged.`
          : "Nobody reached the corridor or base. Watch your batteries on the way out.",
      );
      break;
    case "EXTRACT": {
      const out = sim.units.filter((u) => u.extracted);
      success = sim.gauntlet ? out.some((u) => u.domain === "WATER") : out.length > 0;
      headline = success ? "MISSION COMPLETE" : "EXTRACTION FAILED";
      lines.push(`${out.length} unit(s) reached the extraction zone.`);
      if (!success) {
        critical = true;
        lines.push(
          sim.gauntlet
            ? "The sub never made the extraction zone. The gauntlet is lost."
            : "Nothing came home. The mission must be re-flown.",
        );
      }
      break;
    }
  }

  if (sim.clockExpired) {
    success = false;
    critical = true;
    headline = "TIMING WINDOW MISSED";
    lines.push("Enemy reserves converged before the plan was complete.");
  } else if (sim.phase !== "EXTRACT" && inPlay.length === 0) {
    success = false;
    critical = true;
    headline = "FORCE DESTROYED";
    lines.push("Every fielded unit was lost.");
  } else if (
    sim.gauntlet &&
    sim.phase !== "EXTRACT" &&
    o.hp > 0 &&
    !inPlay.some((u) => u.domain === "WATER")
  ) {
    success = false;
    critical = true;
    headline = "SUB LOST";
    lines.push("Only a torpedo can reach the fortress, and no sub remains in the field.");
  } else if (isLast && !success) {
    critical = true;
    lines.push("The operation has failed and must be re-flown.");
  }
  if (sim.relocatePending && !critical && sim.phase !== "EXTRACT") {
    lines.push("The enemy is alerted. Expect mobile batteries to have moved next phase.");
  }
  return {
    phase: sim.phase,
    phaseIndex: sim.phaseIndex,
    success,
    critical,
    headline,
    lines,
    lost: { ...sim.phaseLost },
  };
}

/** Moves to the next phase. Phases are strictly sequential and cannot be skipped. */
export function advancePhase(sim: MissionSim): boolean {
  const list = sim.mission.phases;
  if (!sim.finished || sim.phaseIndex >= list.length - 1) return false;
  const next = list[sim.phaseIndex + 1];
  if (!next) return false;
  sim.phaseIndex++;
  sim.phase = next;
  sim.finished = false;
  sim.running = false;
  sim.time = 0;
  sim.idle = 0;
  sim.hold = 0;
  sim.defendTimer = 0;
  sim.routes = { AIR: [], WATER: [], LAND: [], TROOPS: [] };
  sim.pendingCallIns = [];
  sim.phaseLost = zeroDomains();
  sim.phaseSpent = { sorties: 0, destroyers: 0 };
  sim.projectiles = [];
  for (const u of sim.units) {
    u.wpIndex = 0;
    u.delay = 0;
    u.resupplied = false;
    u.reload = 0;
  }
  const def = PHASE_LIBRARY[next];
  say(sim, "info", `Phase ${sim.phaseIndex + 1}/${list.length} ${def.name}: ${def.objective}`, "phase");
  if (next === "SEAD" && !sim.objective.discovered) {
    sim.mods.blind = true;
    say(sim, "alert", "Entering SEAD BLIND: recon was not cleared. Attrition risk is higher.", "alarm");
  }
  if (sim.relocatePending) {
    sim.relocatePending = false;
    if (relocateMobile(sim)) {
      say(sim, "warn", "Enemy mobile batteries have relocated. Their old positions are stale.", "alarm");
    }
  }
  return true;
}

export type MissionOutcome = "NEXT_MISSION" | "RETRY" | "VICTORY" | "DEFEAT";

/** Applies a mission-ending report to the campaign. */
export function concludeMission(sim: MissionSim, report: PhaseReport): MissionOutcome {
  const c = sim.campaign;
  if (report.critical) {
    c.attempts++;
    c.alert = Math.max(1, sim.alert);
    return campaignViable(c) ? "RETRY" : "DEFEAT";
  }
  if (c.missionIndex >= MISSION_COUNT - 1) return "VICTORY";
  c.missionIndex++;
  c.attempts = 0;
  c.alert = 0;
  return campaignViable(c) ? "NEXT_MISSION" : "DEFEAT";
}

/** True when the phase just scored was the mission's last one. */
export function isFinalPhase(sim: MissionSim): boolean {
  return sim.phaseIndex >= sim.mission.phases.length - 1;
}
