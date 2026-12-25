import type {
  BriefingChoice,
  Domain,
  DomainSpec,
  Faction,
  FactionId,
  MissionType,
  PhaseDef,
  PhaseId,
  SiteKind,
} from "@/types/game";

/** Map space is a 1000 x 1000 square; the canvas scales it to fit the screen. */
export const WORLD = 1000;
export const BASE_SPEED = 70;
export const QUIET_FACTOR = 0.5;
export const IDLE_DRAIN = 0.25;
export const MAX_WAYPOINTS = 8;
export const MAX_PHASE_TIME = 60;
export const EXTRACT_WINDOW = 30;
export const GAUNTLET_CLOCK = 75;
export const EW_RANGE = 170;
export const EW_CHARGE_NEEDED = 4;
export const EW_WINDOW = 20;
export const BASE_RADIUS = 90;
export const STARTING_STANDING = 3;
/** Radius a unit must be inside to count toward a CAPTURE / HOLD / DEFEND goal. */
export const HOLD_RADIUS = 110;
/** Wider ring used by BLOCKADE, which is about sea control, not boots on the ground. */
export const BLOCKADE_RADIUS = 220;

export const COLORS = {
  bg: "#05080f",
  water: "#071322",
  grid: "#0e2036",
  land: "#131c15",
  landEdge: "#2c4031",
  ridge: "#232d24",
  air: "#58a6ff",
  sub: "#38bdf8",
  rover: "#a371f7",
  troops: "#f778ba",
  seaName: "#3d6a94",
  landName: "#6f8f76",
  town: "#8b949e",
  base: "#3fb950",
  corridor: "#d29922",
  sam: "#f85149",
  samDark: "#da3633",
  text: "#c9d1d9",
  dim: "#6e7681",
} as const;

export const DOMAIN_ORDER: Domain[] = ["AIR", "WATER", "LAND", "TROOPS"];

export const DOMAINS: Record<Domain, DomainSpec> = {
  AIR: {
    domain: "AIR",
    label: "MQ-9 DRONE",
    short: "DRONE",
    callsign: "REAPER",
    altitude: "12,000ft MSL",
    speed: 1.0,
    sensor: 280,
    terrainLocked: false,
    color: COLORS.air,
    weapon: "AGM",
    maxAmmo: 2,
    weaponRange: 150,
    damage: 1,
    drainPerPx: 100 / 2800,
    fielded: 2,
  },
  WATER: {
    domain: "WATER",
    label: "UUV SUB",
    short: "SUB",
    callsign: "ORCA",
    altitude: "-300ft MSL",
    speed: 0.8,
    sensor: 200,
    terrainLocked: true,
    color: COLORS.sub,
    weapon: "TORPEDO",
    maxAmmo: 2,
    weaponRange: 180,
    damage: 2,
    drainPerPx: 100 / 2400,
    fielded: 1,
  },
  LAND: {
    domain: "LAND",
    label: "UGV ROVER",
    short: "ROVER",
    callsign: "MULE",
    altitude: "SURFACE",
    speed: 1.0,
    sensor: 150,
    terrainLocked: true,
    color: COLORS.rover,
    weapon: "ATGM",
    maxAmmo: 2,
    weaponRange: 120,
    damage: 1,
    drainPerPx: 100 / 2200,
    fielded: 1,
  },
  TROOPS: {
    domain: "TROOPS",
    label: "SF TROOPS",
    short: "TROOPS",
    callsign: "VIPER",
    altitude: "ON FOOT",
    speed: 0.6,
    sensor: 130,
    terrainLocked: true,
    color: COLORS.troops,
    weapon: "CHARGE",
    maxAmmo: 2,
    weaponRange: 90,
    damage: 2,
    drainPerPx: 100 / 2000,
    fielded: 1,
  },
};

/** Troops are small and quiet: enemy guns only spot them at this share of their normal range. */
export const TROOP_SIGNATURE = 0.6;

export const TYPE_LABELS: Record<MissionType, string> = {
  COASTAL: "COASTAL RAID",
  LAND: "LAND OPERATION",
  AMPHIBIOUS: "AMPHIBIOUS ASSAULT",
  GAUNTLET: "CHANNEL GAUNTLET",
};

/**
 * The phase catalogue. A mission picks and orders its own subset of these in
 * `MissionConfig.phases` — RECON → SEAD → STRIKE → RESUPPLY → EXTRACT is only
 * one possible run, and plenty of missions end on CAPTURE, HOLD or BLOCKADE.
 */
export const PHASE_LIBRARY: Record<PhaseId, PhaseDef> = {
  RECON: {
    id: "RECON",
    name: "RECON",
    objective: "Map the enemy defences and locate the primary objective.",
    hint: "Tap the map to plot a route, then press EXECUTE PHASE. Get a unit close enough to spot the objective. Weapons hold.",
  },
  SEAD: {
    id: "SEAD",
    name: "SEAD",
    objective: "Suppress, destroy or bypass the enemy air-defence network.",
    hint: "Route units within weapon range of red sites and they engage on their own. Hatched ridges hide you from radar and guns.",
  },
  STRIKE: {
    id: "STRIKE",
    name: "STRIKE",
    objective: "Destroy the primary objective with surviving assets and payloads.",
    hint: "Bring an armed unit within range of the objective. Short on weapons? Call a fighter or destroyer and tap the target.",
  },
  ASSAULT: {
    id: "ASSAULT",
    name: "ASSAULT",
    objective: "Break the defenders holding the objective and open the approach.",
    hint: "Rovers and troops hit ground targets; drones and subs cover them. Clear the red sites around the objective before you close in.",
  },
  CAPTURE: {
    id: "CAPTURE",
    name: "CAPTURE",
    objective: "Seize the objective and hold it until it is secure.",
    hint: "Move a rover or troops inside the amber ring around the objective and keep them there. The capture meter fills while you hold.",
  },
  HOLD: {
    id: "HOLD",
    name: "HOLD",
    objective: "Hold the objective against counter-attack until relieved.",
    hint: "Keep at least one unit inside the amber ring. The hold meter only fills while somebody is standing on it.",
  },
  BLOCKADE: {
    id: "BLOCKADE",
    name: "BLOCKADE",
    objective: "Close the chokepoint and keep it closed.",
    hint: "Park surface and sub units inside the wide amber ring. The blockade meter fills while the sea lane is covered.",
  },
  DEFEND: {
    id: "DEFEND",
    name: "DEFEND",
    objective: "Keep the objective alive while enemy guns work it over.",
    hint: "Enemy sites in range will shell the objective. Keep a unit inside the ring and kill the guns before the position is flattened.",
  },
  RESUPPLY: {
    id: "RESUPPLY",
    name: "RESUPPLY",
    objective: "Restore battery and weapons at the supply corridor or home base.",
    hint: "Route survivors into the amber corridor or back to the green base and let them reload.",
  },
  EXTRACT: {
    id: "EXTRACT",
    name: "EXTRACT",
    objective: "Withdraw to the extraction zone before enemy reserves converge.",
    hint: "Get every unit inside the green dashed box before the timer runs out. Anything left behind is lost for good.",
  },
};

/** The classic five-phase run, kept for reference and for the tutorial. */
export const PHASES: PhaseDef[] = [
  PHASE_LIBRARY.RECON,
  PHASE_LIBRARY.SEAD,
  PHASE_LIBRARY.STRIKE,
  PHASE_LIBRARY.RESUPPLY,
  PHASE_LIBRARY.EXTRACT,
];

export const SITE_LABELS: Record<SiteKind, string> = {
  SAM_RADAR: "SAM RADAR",
  EW_JAMMERS: "EW JAMMERS",
  COMMAND_POST: "COMMAND POST",
  SHORE_BATTERY: "SHORE BATTERY",
  ARTILLERY: "ARTILLERY",
  CRITICAL_NODE: "CRITICAL NODE",
  SONAR_NET: "SONAR NET",
};

const STANDARD_POOL: Record<Domain, number> = { AIR: 10, WATER: 6, LAND: 4, TROOPS: 4 };

export const FACTIONS: Faction[] = [
  {
    id: "USA",
    name: "USA",
    fullName: "UNITED STATES",
    doctrine: "RAPID GLOBAL REACH",
    difficulty: "STANDARD",
    note: "Deep reserves and balanced support.",
    pool: { ...STANDARD_POOL },
    sorties: 6,
    destroyers: 3,
    ewPriority: "SAM_RADAR",
    command: "THE PRESIDENT",
    staff: "CENTCOM",
  },
  {
    id: "CHINA",
    name: "CHINA",
    fullName: "PEOPLE'S LIBERATION ARMY",
    doctrine: "ANTI-ACCESS / AREA DENIAL",
    difficulty: "STANDARD",
    note: "Deep reserves and balanced support.",
    pool: { ...STANDARD_POOL },
    sorties: 6,
    destroyers: 3,
    ewPriority: "EW_JAMMERS",
    command: "CENTRAL MILITARY COMMISSION",
    staff: "SOUTHERN THEATER COMMAND",
  },
  {
    id: "RUSSIA",
    name: "RUSSIA",
    fullName: "RUSSIAN FEDERATION",
    doctrine: "LAYERED AIR DEFENSE",
    difficulty: "STANDARD",
    note: "Deep reserves and balanced support.",
    pool: { ...STANDARD_POOL },
    sorties: 6,
    destroyers: 3,
    ewPriority: "COMMAND_POST",
    command: "SUPREME COMMANDER",
    staff: "GENERAL STAFF",
  },
  {
    id: "NATO",
    name: "NATO",
    fullName: "NORTH ATLANTIC TREATY ORG.",
    doctrine: "INTEGRATED COALITION",
    difficulty: "STANDARD",
    note: "Deep reserves and balanced support.",
    pool: { ...STANDARD_POOL },
    sorties: 6,
    destroyers: 3,
    ewPriority: "SAM_RADAR",
    command: "NORTH ATLANTIC COUNCIL",
    staff: "SACEUR",
  },
  {
    id: "IRAN",
    name: "IRAN",
    fullName: "IRGC AEROSPACE FORCE",
    doctrine: "ASYMMETRIC SATURATION",
    difficulty: "HARD",
    note: "More drones, troops and naval fires; fewer subs, rovers and fighter sorties.",
    pool: { AIR: 12, WATER: 5, LAND: 3, TROOPS: 5 },
    sorties: 4,
    destroyers: 5,
    ewPriority: "SHORE_BATTERY",
    command: "SUPREME NATIONAL SECURITY COUNCIL",
    staff: "AEROSPACE FORCE HQ",
  },
  {
    id: "ISRAEL",
    name: "ISRAEL",
    fullName: "ISRAEL DEFENSE FORCES",
    doctrine: "PRECISION PREEMPTION",
    difficulty: "EXTREME",
    note: "Weakest and hardest faction. No strategic depth: every loss cuts deep.",
    pool: { AIR: 3, WATER: 2, LAND: 1, TROOPS: 2 },
    sorties: 3,
    destroyers: 1,
    ewPriority: "CRITICAL_NODE",
    command: "THE PRIME MINISTER",
    staff: "CHIEF OF THE GENERAL STAFF",
  },
];

export function getFaction(id: FactionId): Faction {
  const found = FACTIONS.find((f) => f.id === id);
  if (!found) throw new Error(`Unknown faction ${id}`);
  return found;
}

export const CHOICES: BriefingChoice[] = [
  {
    id: "ACCEPT",
    label: "ACCEPT ORDER",
    effect: "Standard loadout. No changes to the plan.",
  },
  {
    id: "AIR_SUPPORT",
    label: "REQUEST MORE AIR SUPPORT",
    effect: "Spends 1 fighter sortie now. A pre-launch sweep destroys the radar nearest the objective.",
  },
  {
    id: "STEALTH",
    label: "OPT FOR STEALTH PROFILE",
    effect: "Enemy detection range -20%. Light loadout: every unit except the sub carries one weapon fewer.",
  },
  {
    id: "REJECT",
    label: "REJECT ORDER / ALTERNATE APPROACH",
    effect: "Costs 1 command standing. Enemy starts less alert and timing windows widen 25%.",
  },
];

/** Plain-language gauntlet orders shown on a gauntlet briefing. */
export function gauntletOrders(priority: SiteKind): string[] {
  return [
    `EW BARRAGE: in SEAD, hold drones within range of the ${SITE_LABELS[priority]} until it is jammed. The jam lasts ${EW_WINDOW}s and the pods burn out after one use.`,
    "SILENT TRANSIT: the sub must be inside the channel only while the jam holds, and only at QUIET speed. At FLANK the sonar net hears it.",
    `TIMING WINDOW: enemy reserves converge after ${GAUNTLET_CLOCK}s of execution across all phases. Finish the operation before the clock hits zero.`,
  ];
}
