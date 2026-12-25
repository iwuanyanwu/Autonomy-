export type Domain = "AIR" | "WATER" | "LAND" | "TROOPS";
export type MissionType = "COASTAL" | "LAND" | "AMPHIBIOUS" | "GAUNTLET";

/**
 * Every phase a mission can be built from. A mission declares its own ordered
 * list of these in `MissionConfig.phases`; there is no fixed five-phase run.
 */
export type PhaseId =
  | "RECON"
  | "SEAD"
  | "STRIKE"
  | "ASSAULT"
  | "CAPTURE"
  | "HOLD"
  | "BLOCKADE"
  | "DEFEND"
  | "RESUPPLY"
  | "EXTRACT";

export type FactionId = "USA" | "CHINA" | "RUSSIA" | "NATO" | "IRAN" | "ISRAEL";
export type SiteKind =
  | "SAM_RADAR"
  | "EW_JAMMERS"
  | "COMMAND_POST"
  | "SHORE_BATTERY"
  | "ARTILLERY"
  | "CRITICAL_NODE"
  | "SONAR_NET";
/** How a site acts: RADAR hunts drones, BATTERY hunts rovers and troops, SONAR hunts subs, NODE is the gauntlet's EW target. */
export type SiteBehavior = "RADAR" | "BATTERY" | "SONAR" | "NODE";
export type ChoiceId = "ACCEPT" | "AIR_SUPPORT" | "STEALTH" | "REJECT";
export type CallInKind = "FIGHTER" | "DESTROYER";
export type LogLevel = "info" | "good" | "warn" | "alert";
export type SoundId =
  | "ping"
  | "click"
  | "buzz"
  | "launch"
  | "alarm"
  | "explosion"
  | "phase"
  | "select";
export type Screen = "TITLE" | "TUTORIAL" | "FACTION" | "BRIEFING" | "TACTICAL" | "DEBRIEF";

export interface Vec {
  x: number;
  y: number;
}
export type Waypoint = Vec;

export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TerrainPolygon {
  id: string;
  kind: "LAND" | "RIDGE" | "LAKE";
  points: Vec[];
}

export interface DomainSpec {
  domain: Domain;
  label: string;
  /** One-word name for tight buttons. */
  short: string;
  callsign: string;
  altitude: string;
  /** Speed multiplier applied to the base speed. */
  speed: number;
  /** Sensor radius in map pixels. */
  sensor: number;
  terrainLocked: boolean;
  color: string;
  weapon: string;
  maxAmmo: number;
  weaponRange: number;
  damage: number;
  /** Battery percent spent per map pixel travelled. */
  drainPerPx: number;
  /** Units of this type deployed per mission. */
  fielded: number;
}

export interface Faction {
  id: FactionId;
  name: string;
  fullName: string;
  doctrine: string;
  difficulty: string;
  note: string;
  pool: Record<Domain, number>;
  sorties: number;
  destroyers: number;
  ewPriority: SiteKind;
  command: string;
  staff: string;
}

export interface PhaseDef {
  id: PhaseId;
  name: string;
  objective: string;
  hint: string;
}

export interface SiteDef {
  id: string;
  kind: SiteKind;
  behavior: SiteBehavior;
  x: number;
  y: number;
  radius: number;
  /** Alternate positions a mobile battery cycles through after it is alerted. */
  alt?: Vec[];
  /** Gauntlet node: immune to weapons, only an EW barrage suppresses it. */
  priority?: boolean;
  /** Gauntlet sonar net slaved to the priority node. */
  channelNet?: boolean;
}

export interface MapLabel {
  text: string;
  x: number;
  y: number;
  kind: "sea" | "land" | "town";
}

export interface MissionMap {
  land: TerrainPolygon[];
  /** Water inside land: lakes and rivers. */
  lakes: TerrainPolygon[];
  ridges: TerrainPolygon[];
  labels: MapLabel[];
  base: Vec;
  /** Only the unit types this mission fields have a launch point. */
  launch: Partial<Record<Domain, Vec>>;
  corridor: Zone[];
  extraction: Zone[];
  channel?: Zone;
  objective: Vec;
  sites: SiteDef[];
  interceptorSpawn: Vec;
  seaEdge: Vec;
}

export interface MissionConfig {
  index: number;
  type: MissionType;
  /** Unit types fielded on this mission. */
  domains: Domain[];
  /** This mission's own ordered phase list. Missions do not share a fixed run. */
  phases: PhaseId[];
  /** Seconds of presence needed by CAPTURE / HOLD / BLOCKADE / DEFEND. */
  holdSeconds: number;
  briefing: MissionBriefing;
  objectiveLabel: string;
  objectiveHp: number;
  torpedoOnly: boolean;
  gauntlet: boolean;
  requiredDomains: Domain[];
  map: MissionMap;
}

export interface DialogueLine {
  speaker: "COMMAND" | "STAFF";
  text: string;
}

export interface MissionBriefing {
  title: string;
  theater: string;
  lines: DialogueLine[];
}

export interface BriefingChoice {
  id: ChoiceId;
  label: string;
  effect: string;
}

export interface Unit {
  id: string;
  domain: Domain;
  callsign: string;
  slot: number;
  x: number;
  y: number;
  heading: number;
  alive: boolean;
  extracted: boolean;
  battery: number;
  ammo: number;
  maxAmmo: number;
  wpIndex: number;
  delay: number;
  cooldown: number;
  detected: number;
  resupplied: boolean;
  reload: number;
  lowWarned: boolean;
}

export interface Site {
  id: string;
  kind: SiteKind;
  behavior: SiteBehavior;
  x: number;
  y: number;
  radius: number;
  angle: number;
  alive: boolean;
  discovered: boolean;
  /** Seconds of suppression left. */
  suppressed: number;
  alt: Vec[];
  altIndex: number;
  priority: boolean;
  channelNet: boolean;
  lock: number;
  track: number;
  trackId: string | null;
  cooldown: number;
  alerted: boolean;
  incoming: number;
}

export interface ObjectiveState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  label: string;
  discovered: boolean;
  torpedoOnly: boolean;
  incoming: number;
}

export type ProjectileKind =
  | "SAM"
  | "SHELL"
  | "ENEMY_TORPEDO"
  | "MISSILE"
  | "TORPEDO"
  | "JET"
  | "CRUISE";

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  hostile: boolean;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  life: number;
  pk: number;
  damage: number;
  area: number;
  targetUnit: string | null;
  targetSite: string | null;
  targetObjective: boolean;
  trail: Vec[];
}

export interface Effect {
  kind: "explosion" | "smoke" | "ping" | "splash";
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
}

export interface Interceptor {
  x: number;
  y: number;
  heading: number;
  life: number;
  cooldown: number;
  spawnDelay: number;
}

export interface SimEvent {
  level: LogLevel;
  text: string;
  sound?: SoundId;
}

export interface PendingCallIn {
  kind: CallInKind;
  x: number;
  y: number;
}

export interface CarryState {
  battery: number;
  ammo: number;
}

export interface CampaignState {
  factionId: FactionId;
  missionIndex: number;
  pool: Record<Domain, number>;
  lostTotal: Record<Domain, number>;
  sorties: number;
  destroyers: number;
  /** Command standing: rejecting orders spends it; at zero the commander is relieved. */
  standing: number;
  alert: number;
  attempts: number;
  carry: Record<Domain, CarryState[]>;
}

export interface MissionSim {
  campaign: CampaignState;
  mission: MissionConfig;
  map: MissionMap;
  gauntlet: boolean;
  phaseIndex: number;
  phase: PhaseId;
  units: Unit[];
  sites: Site[];
  objective: ObjectiveState;
  projectiles: Projectile[];
  effects: Effect[];
  interceptors: Interceptor[];
  routes: Record<Domain, Waypoint[]>;
  pendingCallIns: PendingCallIn[];
  time: number;
  running: boolean;
  finished: boolean;
  idle: number;
  alert: number;
  alertEvents: number;
  interceptorScrambled: boolean;
  relocatePending: boolean;
  shake: number;
  subQuiet: boolean;
  extractWindow: number;
  /** Gauntlet only: seconds of execution time left before enemy reserves converge. */
  clock: number | null;
  clockExpired: boolean;
  ew: { charge: number; spent: boolean };
  mods: { stealth: boolean; wide: boolean; blind: boolean };
  events: SimEvent[];
  nextId: number;
  phaseLost: Record<Domain, number>;
  missionLost: Record<Domain, number>;
  phaseSpent: { sorties: number; destroyers: number };
  missionSpent: { sorties: number; destroyers: number };
  /** Seconds of presence accumulated toward a CAPTURE / HOLD / BLOCKADE / DEFEND goal. */
  hold: number;
  holdNeeded: number;
  /** Timer used by DEFEND to let enemy guns work on the objective. */
  defendTimer: number;
  rng: () => number;
}

export interface PhaseReport {
  phase: PhaseId;
  phaseIndex: number;
  success: boolean;
  /** The mission cannot continue and must be retried. */
  critical: boolean;
  headline: string;
  lines: string[];
  lost: Record<Domain, number>;
}

export interface LogEntry {
  id: number;
  level: LogLevel;
  text: string;
}
