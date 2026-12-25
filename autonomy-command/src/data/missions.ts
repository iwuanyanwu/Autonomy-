import type {
  DialogueLine,
  Domain,
  FactionId,
  MapLabel,
  MissionBriefing,
  MissionConfig,
  MissionMap,
  MissionType,
  PhaseId,
  SiteBehavior,
  SiteDef,
  SiteKind,
  TerrainPolygon,
  Vec,
  Zone,
} from "@/types/game";

/* ------------------------------------------------------------------ */
/* Builders                                                            */
/* ------------------------------------------------------------------ */

const P = (x: number, y: number): Vec => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Vec[] => [
  P(x, y),
  P(x + w, y),
  P(x + w, y + h),
  P(x, y + h),
];
const L = (text: string, x: number, y: number, kind: MapLabel["kind"]): MapLabel => ({
  text,
  x,
  y,
  kind,
});
const S = (
  id: string,
  kind: SiteKind,
  behavior: SiteBehavior,
  x: number,
  y: number,
  radius: number,
  extra: Partial<SiteDef> = {},
): SiteDef => ({ id, kind, behavior, x, y, radius, ...extra });

const poly = (id: string, kind: TerrainPolygon["kind"], points: Vec[]): TerrainPolygon => ({
  id,
  kind,
  points,
});

interface MapSpec {
  land: Vec[][];
  lakes?: Vec[][];
  ridges?: Vec[][];
  labels: MapLabel[];
  base: Vec;
  launch: Partial<Record<Domain, Vec>>;
  corridor: Zone[];
  extraction: Zone[];
  channel?: Zone;
  objective: Vec;
  sites: SiteDef[];
  interceptorSpawn: Vec;
  seaEdge: Vec;
}

function mk(spec: MapSpec): MissionMap {
  return {
    land: spec.land.map((pts, i) => poly(`land-${i}`, "LAND", pts)),
    lakes: (spec.lakes ?? []).map((pts, i) => poly(`lake-${i}`, "LAKE", pts)),
    ridges: (spec.ridges ?? []).map((pts, i) => poly(`ridge-${i}`, "RIDGE", pts)),
    labels: spec.labels,
    base: spec.base,
    launch: spec.launch,
    corridor: spec.corridor,
    extraction: spec.extraction,
    channel: spec.channel,
    objective: spec.objective,
    sites: spec.sites,
    interceptorSpawn: spec.interceptorSpawn,
    seaEdge: spec.seaEdge,
  };
}

interface MissionSpec {
  type: MissionType;
  domains: Domain[];
  phases: PhaseId[];
  holdSeconds?: number;
  title: string;
  theater: string;
  lines: DialogueLine[];
  objectiveLabel: string;
  objectiveHp?: number;
  torpedoOnly?: boolean;
  gauntlet?: boolean;
  requiredDomains?: Domain[];
  map: MissionMap;
}

function mission(index: number, spec: MissionSpec): MissionConfig {
  return {
    index,
    type: spec.type,
    domains: spec.domains,
    phases: spec.phases,
    holdSeconds: spec.holdSeconds ?? 0,
    briefing: { title: spec.title, theater: spec.theater, lines: spec.lines } as MissionBriefing,
    objectiveLabel: spec.objectiveLabel,
    objectiveHp: spec.objectiveHp ?? 3,
    torpedoOnly: spec.torpedoOnly ?? false,
    gauntlet: spec.gauntlet ?? false,
    requiredDomains: spec.requiredDomains ?? spec.domains,
    map: spec.map,
  };
}

const C = (text: string): DialogueLine => ({ speaker: "COMMAND", text });
const T = (text: string): DialogueLine => ({ speaker: "STAFF", text });

/* ------------------------------------------------------------------ */
/* Shared geography fragments                                          */
/* ------------------------------------------------------------------ */

/** Open ground with a sea strip along one edge — used by land operations. */
const openGround = (): Vec[][] => [R(0, 0, 1000, 1000)];

/* ------------------------------------------------------------------ */
/* UNITED STATES                                                       */
/* ------------------------------------------------------------------ */

const USA: MissionConfig[] = [
  mission(0, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "BAB EL-MANDEB INTERDICTION",
    theater: "GULF OF ADEN / RED SEA APPROACHES",
    lines: [
      C("Adeni coastal batteries are closing the Bab el-Mandeb to coalition shipping. You will reopen the strait tonight."),
      T("Two MQ-9s and one UUV are on station. The Yemeni coast is covered by a SAM radar at Al Mukha and a shore battery dug into the headland. Expect a mobile EW truck."),
      C("Clear the batteries, put a weapon into the coastal defence node, and bring the machines home. No manned losses."),
    ],
    objectiveLabel: "COASTAL DEFENCE NODE",
    objectiveHp: 3,
    map: mk({
      land: [
        [P(600, 1000), P(1000, 1000), P(1000, 560), P(780, 660), P(640, 800)],
        [P(0, 0), P(0, 1000), P(210, 1000), P(150, 720), P(70, 320)],
      ],
      labels: [
        L("GULF OF ADEN", 420, 720, "sea"),
        L("RED SEA", 470, 180, "sea"),
        L("YEMEN", 860, 880, "land"),
        L("DJIBOUTI", 80, 560, "land"),
        L("AL MUKHA", 800, 760, "town"),
        L("OBOCK", 95, 700, "town"),
      ],
      base: P(260, 520),
      launch: { AIR: P(260, 520), WATER: P(310, 570) },
      corridor: [{ x: 200, y: 470, w: 140, h: 90 }],
      extraction: [{ x: 180, y: 430, w: 140, h: 110 }],
      objective: P(830, 800),
      sites: [
        S("us1a", "SAM_RADAR", "RADAR", 700, 700, 170),
        S("us1b", "SHORE_BATTERY", "BATTERY", 790, 880, 150),
        S("us1c", "EW_JAMMERS", "NODE", 640, 900, 140),
      ],
      interceptorSpawn: P(980, 300),
      seaEdge: P(1000, 520),
    }),
  }),
  mission(1, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "LUZON STRAIT BEACHHEAD",
    theater: "LUZON STRAIT / NORTHERN PHILIPPINES",
    lines: [
      C("A hostile garrison has occupied the northern Luzon coast and is denying the strait. You will take the beachhead and hold it."),
      T("Drones and the UUV stage from the west. A rover and a special-forces team are already ashore south of Kaohsiung — they go in with you."),
      C("Suppress the radar, break the shore battery, then put troops on the objective and keep them there until it is secure."),
    ],
    objectiveLabel: "BEACHHEAD CONTROL POINT",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(320, 1000), P(380, 700), P(300, 420), P(120, 300)],
        [P(680, 0), P(1000, 0), P(1000, 260), P(720, 280)],
      ],
      labels: [
        L("LUZON STRAIT", 560, 640, "sea"),
        L("LUZON", 150, 880, "land"),
        L("TAIWAN", 880, 90, "land"),
        L("LAOAG", 180, 340, "town"),
        L("KAOHSIUNG", 880, 190, "town"),
      ],
      base: P(150, 500),
      launch: { AIR: P(150, 500), WATER: P(430, 520), LAND: P(760, 200), TROOPS: P(800, 230) },
      corridor: [{ x: 110, y: 450, w: 130, h: 100 }],
      extraction: [{ x: 100, y: 400, w: 130, h: 120 }],
      objective: P(880, 140),
      sites: [
        S("us2a", "SAM_RADAR", "RADAR", 800, 120, 160),
        S("us2b", "SHORE_BATTERY", "BATTERY", 700, 340, 150),
        S("us2c", "COMMAND_POST", "NODE", 620, 460, 140),
      ],
      interceptorSpawn: P(980, 600),
      seaEdge: P(1000, 520),
    }),
  }),
  mission(2, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "KOLA PENINSULA DEEP STRIKE",
    theater: "KOLA PENINSULA / BARENTS SEA",
    lines: [
      C("Russian coastal radar at Murmansk is cueing submarines onto the Atlantic sea lanes. You will take the site down."),
      T("This is a land operation. A rover and a special-forces team go in over the tundra; the drone covers from altitude. Ridges west of the target block radar — use them."),
      C("Map the defences, suppress the radar, then seize the site and hold it long enough for the demolition team to work."),
    ],
    objectiveLabel: "MURMANSK RADAR COMPLEX",
    objectiveHp: 2,
    map: mk({
      land: [[P(0, 0), P(1000, 0), P(1000, 620), P(760, 700), P(520, 760), P(0, 820)]],
      lakes: [R(400, 300, 120, 80)],
      ridges: [[P(600, 180), P(760, 200), P(740, 300), P(580, 280)]],
      labels: [
        L("BARENTS SEA", 820, 880, "sea"),
        L("KOLA PENINSULA", 300, 500, "land"),
        L("MURMANSK", 760, 120, "town"),
        L("MONCHEGORSK", 380, 560, "town"),
      ],
      base: P(160, 700),
      launch: { AIR: P(160, 700), LAND: P(220, 720), TROOPS: P(260, 750) },
      corridor: [{ x: 120, y: 650, w: 130, h: 100 }],
      extraction: [{ x: 110, y: 600, w: 130, h: 120 }],
      objective: P(820, 300),
      sites: [
        S("us3a", "SAM_RADAR", "RADAR", 700, 260, 170),
        S("us3b", "ARTILLERY", "BATTERY", 760, 420, 150),
        S("us3c", "COMMAND_POST", "NODE", 560, 520, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 900),
    }),
  }),
  mission(3, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "MALACCA CHOKEPOINT SEIZURE",
    theater: "STRAIT OF MALACCA / PORT KLANG APPROACH",
    lines: [
      C("Piracy and mine-laying out of the Malacca littoral are strangling the strait. You will seize the control point at Port Klang."),
      T("Amphibious. The UUV clears the approaches, the rover and troops land east of the strait. Two shore batteries cover the water — deal with them before the landing."),
      C("Take the objective and hold it. Extraction is only authorised once the control point is secure."),
    ],
    objectiveLabel: "PORT KLANG CONTROL POINT",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(260, 1000), P(300, 700), P(240, 400), P(100, 200)],
        [P(520, 0), P(1000, 0), P(1000, 1000), P(700, 1000), P(620, 700), P(560, 400)],
      ],
      labels: [
        L("STRAIT OF MALACCA", 450, 600, "sea"),
        L("SUMATRA", 120, 850, "land"),
        L("MALAY PENINSULA", 800, 700, "land"),
        L("MEDAN", 150, 300, "town"),
        L("PORT KLANG", 780, 420, "town"),
      ],
      base: P(150, 600),
      launch: { AIR: P(150, 600), WATER: P(420, 600), LAND: P(760, 760), TROOPS: P(800, 800) },
      corridor: [{ x: 110, y: 550, w: 130, h: 100 }],
      extraction: [{ x: 100, y: 500, w: 130, h: 120 }],
      objective: P(820, 460),
      sites: [
        S("us4a", "SAM_RADAR", "RADAR", 760, 420, 160),
        S("us4b", "SHORE_BATTERY", "BATTERY", 700, 900, 150),
        S("us4c", "EW_JAMMERS", "NODE", 560, 760, 140),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 600),
    }),
  }),
  mission(4, {
    type: "GAUNTLET",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    gauntlet: true,
    torpedoOnly: true,
    title: "TAIWAN STRAIT GAUNTLET",
    theater: "TAIWAN STRAIT / FUJIAN COAST",
    lines: [
      C("This is the operation the whole campaign was built for. A fortified command node at Kaohsiung controls the strait. You will put a torpedo into it."),
      T("The channel is watched by a sonar net slaved to the node. Jam the node with the drones, run the UUV up the channel at QUIET, torpedo the fortress, then get out before the reserves converge."),
      C("Only a torpedo reaches it. Do not waste the sub's fish on anything else."),
    ],
    objectiveLabel: "STRAIT COMMAND FORTRESS",
    objectiveHp: 2,
    torpedoOnly: true,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(300, 1000), P(340, 700), P(280, 400), P(120, 180)],
        [P(700, 0), P(1000, 0), P(1000, 1000), P(760, 1000), P(720, 700), P(740, 400)],
      ],
      channel: { x: 420, y: 300, w: 120, h: 400 },
      labels: [
        L("TAIWAN STRAIT", 520, 700, "sea"),
        L("FUJIAN", 120, 850, "land"),
        L("TAIWAN", 880, 700, "land"),
        L("XIAMEN", 180, 320, "town"),
        L("KAOHSIUNG", 860, 880, "town"),
      ],
      base: P(150, 600),
      launch: { AIR: P(150, 600), WATER: P(380, 600) },
      corridor: [{ x: 110, y: 550, w: 130, h: 100 }],
      extraction: [{ x: 380, y: 720, w: 120, h: 120 }],
      objective: P(860, 500),
      sites: [
        S("us5a", "SAM_RADAR", "RADAR", 760, 420, 160),
        S("us5b", "SONAR_NET", "SONAR", 560, 480, 160, { channelNet: true }),
        S("us5c", "CRITICAL_NODE", "NODE", 700, 600, 150, { priority: true }),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 600),
    }),
  }),
];

/* ------------------------------------------------------------------ */
/* CHINA                                                               */
/* ------------------------------------------------------------------ */

const CHINA: MissionConfig[] = [
  mission(0, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "PARACEL ISLAND ENFORCEMENT",
    theater: "SOUTH CHINA SEA / PARACEL ISLANDS",
    lines: [
      C("A rival garrison has fortified Woody Island and is interfering with our fishing fleet. Restore the position."),
      T("Two drones and one UUV out of Hainan. A SAM radar on Woody Island and a shore battery on Pattle Island cover the anchorage. A passive sonar net sits in the channel between."),
      C("Suppress the radar, silence the battery, then put a weapon into the island command post."),
    ],
    objectiveLabel: "WOODY ISLAND COMMAND POST",
    objectiveHp: 3,
    map: mk({
      land: [
        [P(0, 0), P(260, 0), P(300, 180), P(120, 260), P(0, 200)],
        [P(600, 300), P(760, 300), P(760, 420), P(600, 420)],
        [P(820, 600), P(940, 600), P(940, 700), P(820, 700)],
      ],
      labels: [
        L("SOUTH CHINA SEA", 300, 700, "sea"),
        L("HAINAN", 120, 120, "land"),
        L("WOODY ISLAND", 680, 360, "town"),
        L("PATTLE ISLAND", 880, 650, "town"),
      ],
      base: P(140, 120),
      launch: { AIR: P(140, 120), WATER: P(340, 300) },
      corridor: [{ x: 100, y: 80, w: 120, h: 90 }],
      extraction: [{ x: 90, y: 40, w: 120, h: 110 }],
      objective: P(680, 360),
      sites: [
        S("cn1a", "SAM_RADAR", "RADAR", 700, 340, 150),
        S("cn1b", "SHORE_BATTERY", "BATTERY", 880, 650, 140),
        S("cn1c", "SONAR_NET", "SONAR", 500, 500, 160),
      ],
      interceptorSpawn: P(950, 100),
      seaEdge: P(1000, 300),
    }),
  }),
  mission(1, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "AKSAI CHIN PLATEAU OPERATION",
    theater: "AKSAI CHIN / WESTERN THEATER COMMAND",
    lines: [
      C("Forward posts on the Aksai Chin plateau have been overrun. You will retake the Galwan valley position."),
      T("High-altitude land operation. Rover and troops move over open plateau; the drone covers from 12,000 feet. The Karakoram ridge line blocks radar — approach behind it."),
      C("Clear the artillery covering the valley, then take the position and hold it."),
    ],
    objectiveLabel: "GALWAN VALLEY POSITION",
    objectiveHp: 2,
    map: mk({
      land: openGround(),
      lakes: [R(600, 600, 160, 100)],
      ridges: [[P(300, 200), P(520, 220), P(500, 340), P(280, 320)]],
      labels: [
        L("AKSAI CHIN", 400, 600, "land"),
        L("KARAKORAM", 700, 200, "land"),
        L("GALWAN VALLEY", 300, 760, "town"),
      ],
      base: P(160, 800),
      launch: { AIR: P(160, 800), LAND: P(220, 820), TROOPS: P(260, 850) },
      corridor: [{ x: 120, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 110, y: 700, w: 130, h: 120 }],
      objective: P(820, 300),
      sites: [
        S("cn2a", "SAM_RADAR", "RADAR", 700, 260, 170),
        S("cn2b", "ARTILLERY", "BATTERY", 760, 460, 150),
        S("cn2c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
  mission(2, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "SCARBOROUGH SHOAL LANDING",
    theater: "SOUTH CHINA SEA / SCARBOROUGH SHOAL",
    lines: [
      C("The shoal has been occupied and fortified against us. Land a force and take it."),
      T("Amphibious. The UUV sweeps ahead; rover and troops go ashore on the Luzon-facing beach. A shore battery at the shoal covers the landing lane."),
      C("Silence the battery, break the garrison, then hold the shoal until the engineers arrive."),
    ],
    objectiveLabel: "SCARBOROUGH GARRISON",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(700, 0), P(1000, 0), P(1000, 300), P(760, 340)],
        [P(0, 700), P(260, 700), P(300, 1000), P(0, 1000)],
      ],
      labels: [
        L("SOUTH CHINA SEA", 500, 500, "sea"),
        L("SCARBOROUGH SHOAL", 520, 300, "sea"),
        L("LUZON", 880, 120, "land"),
        L("PALAWAN", 120, 880, "land"),
      ],
      base: P(150, 850),
      launch: { AIR: P(150, 850), WATER: P(420, 700), LAND: P(800, 180), TROOPS: P(840, 220) },
      corridor: [{ x: 110, y: 800, w: 130, h: 100 }],
      extraction: [{ x: 100, y: 750, w: 130, h: 120 }],
      objective: P(880, 240),
      sites: [
        S("cn3a", "SAM_RADAR", "RADAR", 820, 180, 160),
        S("cn3b", "SHORE_BATTERY", "BATTERY", 700, 420, 150),
        S("cn3c", "EW_JAMMERS", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 600),
      seaEdge: P(1000, 700),
    }),
  }),
  mission(3, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "DIAOYU ISLANDS PATROL CLASH",
    theater: "EAST CHINA SEA / DIAOYU ISLANDS",
    lines: [
      C("A foreign coast guard flotilla is anchored off the Diaoyu Islands with a radar picket ashore. Remove the picket."),
      T("Coastal raid. Drone and UUV from the Fujian coast. The picket radar sits on the main island; a shore battery on the eastern islet and a sonar net in the approach."),
      C("Kill the radar and the battery, then put a weapon into the picket station and withdraw."),
    ],
    objectiveLabel: "DIAOYU RADAR PICKET",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(200, 1000), P(240, 600), P(160, 200)],
        [P(600, 400), P(700, 400), P(700, 470), P(600, 470)],
        [P(760, 600), P(840, 600), P(840, 660), P(760, 660)],
      ],
      labels: [
        L("EAST CHINA SEA", 450, 700, "sea"),
        L("DIAOYU ISLANDS", 650, 430, "town"),
        L("FUJIAN", 90, 800, "land"),
      ],
      base: P(120, 700),
      launch: { AIR: P(120, 700), WATER: P(320, 600) },
      corridor: [{ x: 80, y: 650, w: 120, h: 90 }],
      extraction: [{ x: 70, y: 600, w: 120, h: 110 }],
      objective: P(650, 435),
      sites: [
        S("cn4a", "SAM_RADAR", "RADAR", 660, 420, 140),
        S("cn4b", "SHORE_BATTERY", "BATTERY", 800, 630, 140),
        S("cn4c", "SONAR_NET", "SONAR", 480, 520, 160),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 600),
    }),
  }),
  mission(4, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "HOLD"],
    holdSeconds: 20,
    title: "OPERATION ISLAND RECOVERY",
    theater: "TAIWAN STRAIT / WESTERN LANDING BEACHES",
    lines: [
      C("The final operation. Land on the western beaches and take the island's command centre. This is the one that ends the campaign."),
      T("Everything goes: drones, the UUV, the rover and the special-forces team already ashore near Taipei. The strait is covered by a shore battery and a command post."),
      C("Break the defences, seize the command centre, and hold it. There is no extraction — you stay until it is ours."),
    ],
    objectiveLabel: "ISLAND COMMAND CENTRE",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(280, 1000), P(320, 700), P(260, 400), P(100, 180)],
        [P(700, 0), P(1000, 0), P(1000, 1000), P(740, 1000), P(700, 700), P(720, 400)],
      ],
      labels: [
        L("TAIWAN STRAIT", 500, 600, "sea"),
        L("FUJIAN", 120, 880, "land"),
        L("TAIWAN", 880, 880, "land"),
        L("XIAMEN", 180, 300, "town"),
        L("TAIPEI", 860, 120, "town"),
      ],
      base: P(150, 600),
      launch: { AIR: P(150, 600), WATER: P(400, 600), LAND: P(820, 700), TROOPS: P(850, 760) },
      corridor: [{ x: 110, y: 550, w: 130, h: 100 }],
      extraction: [{ x: 100, y: 500, w: 130, h: 120 }],
      objective: P(860, 140),
      sites: [
        S("cn5a", "SAM_RADAR", "RADAR", 800, 200, 160),
        S("cn5b", "SHORE_BATTERY", "BATTERY", 760, 500, 150),
        S("cn5c", "COMMAND_POST", "NODE", 600, 700, 140),
      ],
      interceptorSpawn: P(950, 400),
      seaEdge: P(1000, 600),
    }),
  }),
];

/* ------------------------------------------------------------------ */
/* RUSSIA                                                              */
/* ------------------------------------------------------------------ */

const RUSSIA: MissionConfig[] = [
  mission(0, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "SNAKE ISLAND RECAPTURE",
    theater: "BLACK SEA / SNAKE ISLAND",
    lines: [
      C("The garrison on Snake Island has gone over to the enemy and is cueing drones onto our ships. Take the island's sensors down."),
      T("Drone and UUV from the Odesa approaches. A SAM radar on the island, a shore battery on the Crimea coast, and a sonar net in the channel."),
      C("Suppress the radar, kill the battery, then destroy the island station and withdraw."),
    ],
    objectiveLabel: "SNAKE ISLAND STATION",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(1000, 0), P(1000, 220), P(700, 260), P(400, 240), P(0, 200)],
        [P(560, 560), P(640, 560), P(640, 620), P(560, 620)],
      ],
      labels: [
        L("BLACK SEA", 400, 700, "sea"),
        L("SNAKE ISLAND", 600, 590, "town"),
        L("ODESA", 300, 120, "town"),
        L("CRIMEA", 800, 120, "land"),
      ],
      base: P(200, 120),
      launch: { AIR: P(200, 120), WATER: P(400, 400) },
      corridor: [{ x: 160, y: 80, w: 120, h: 90 }],
      extraction: [{ x: 150, y: 40, w: 120, h: 110 }],
      objective: P(600, 590),
      sites: [
        S("ru1a", "SAM_RADAR", "RADAR", 560, 540, 150),
        S("ru1b", "SHORE_BATTERY", "BATTERY", 800, 200, 150),
        S("ru1c", "SONAR_NET", "SONAR", 300, 600, 160),
      ],
      interceptorSpawn: P(950, 300),
      seaEdge: P(1000, 400),
    }),
  }),
  mission(1, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "KALININGRAD CORRIDOR DEFENCE",
    theater: "KALININGRAD OBLAST / BALTIC COAST",
    lines: [
      C("A sabotage group has seized the Baltic Fleet relay station. Retake it before the fleet loses its link."),
      T("Land operation inside the oblast. Rover and troops move up the corridor; the drone orbits over the Baltic. The ridge east of the station masks their radar."),
      C("Clear the artillery, take the relay station, hold it until the technicians are in."),
    ],
    objectiveLabel: "BALTIC FLEET RELAY",
    objectiveHp: 2,
    map: mk({
      land: [[P(200, 0), P(1000, 0), P(1000, 1000), P(200, 1000), P(160, 700), P(180, 300)]],
      lakes: [R(300, 500, 100, 80)],
      ridges: [[P(600, 200), P(760, 220), P(740, 320), P(580, 300)]],
      labels: [
        L("BALTIC SEA", 80, 500, "sea"),
        L("KALININGRAD", 600, 700, "land"),
        L("BALTIC FLEET HQ", 700, 800, "town"),
      ],
      base: P(300, 800),
      launch: { AIR: P(300, 800), LAND: P(360, 820), TROOPS: P(400, 850) },
      corridor: [{ x: 260, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 250, y: 700, w: 130, h: 120 }],
      objective: P(820, 300),
      sites: [
        S("ru2a", "SAM_RADAR", "RADAR", 700, 260, 170),
        S("ru2b", "ARTILLERY", "BATTERY", 760, 460, 150),
        S("ru2c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(60, 500),
    }),
  }),
  mission(2, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "FRANZ JOSEF LAND STATION",
    theater: "ARCTIC / FRANZ JOSEF LAND",
    lines: [
      C("The Arctic early-warning station at Nagurskoye has gone silent and hostile. Restore it before the northern gap opens."),
      T("Pure land operation on permafrost. Rover and troops cross open ice; the drone covers. Ridges south of the station give you a covered approach."),
      C("Suppress the radar, break the garrison, and take the station."),
    ],
    objectiveLabel: "NAGURSKOYE STATION",
    objectiveHp: 2,
    map: mk({
      land: openGround(),
      lakes: [R(300, 300, 120, 80)],
      ridges: [[P(500, 600), P(680, 620), P(660, 720), P(480, 700)]],
      labels: [
        L("FRANZ JOSEF LAND", 400, 500, "land"),
        L("NAGURSKOYE", 800, 200, "town"),
        L("ARCTIC OCEAN", 900, 900, "sea"),
      ],
      base: P(180, 800),
      launch: { AIR: P(180, 800), LAND: P(240, 820), TROOPS: P(280, 850) },
      corridor: [{ x: 140, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 700, w: 130, h: 120 }],
      objective: P(820, 220),
      sites: [
        S("ru3a", "SAM_RADAR", "RADAR", 720, 200, 170),
        S("ru3b", "ARTILLERY", "BATTERY", 780, 420, 150),
        S("ru3c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
  mission(3, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "SEA OF AZOV LANDING",
    theater: "SEA OF AZOV / KERCH APPROACH",
    lines: [
      C("The Kerch control point is being used to choke the Azov. Land a force and take it."),
      T("Amphibious. The UUV clears the shallow water; rover and troops land on the Crimea shore. A shore battery on the northern coast covers the crossing."),
      C("Silence the battery, break the garrison, and hold the control point."),
    ],
    objectiveLabel: "KERCH CONTROL POINT",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(1000, 0), P(1000, 260), P(600, 300), P(0, 280)],
        [P(0, 700), P(1000, 700), P(1000, 1000), P(0, 1000)],
      ],
      labels: [
        L("SEA OF AZOV", 500, 500, "sea"),
        L("MARIUPOL", 300, 160, "town"),
        L("CRIMEA", 700, 880, "land"),
        L("KERCH", 900, 760, "town"),
      ],
      base: P(200, 150),
      launch: { AIR: P(200, 150), WATER: P(500, 480), LAND: P(700, 880), TROOPS: P(740, 920) },
      corridor: [{ x: 160, y: 100, w: 130, h: 100 }],
      extraction: [{ x: 150, y: 50, w: 130, h: 120 }],
      objective: P(880, 780),
      sites: [
        S("ru4a", "SAM_RADAR", "RADAR", 820, 760, 160),
        S("ru4b", "SHORE_BATTERY", "BATTERY", 600, 200, 150),
        S("ru4c", "EW_JAMMERS", "NODE", 400, 400, 140),
      ],
      interceptorSpawn: P(950, 500),
      seaEdge: P(1000, 480),
    }),
  }),
  mission(4, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "HOLD"],
    holdSeconds: 20,
    title: "DNIPRO CROSSING",
    theater: "DNIPRO RIVER / KYIV APPROACH",
    lines: [
      C("The final operation. Cross the Dnipro and take the capital's outer command post. This ends the campaign."),
      T("Land operation. Rover and troops cross at the river gap south of the city; the drone covers the crossing. Expect artillery on the far bank."),
      C("Break the artillery, take the command post, and hold it. No extraction — you stay."),
    ],
    objectiveLabel: "KYIV OUTER COMMAND POST",
    objectiveHp: 2,
    map: mk({
      land: openGround(),
      lakes: [R(480, 0, 80, 400), R(480, 600, 80, 400)],
      ridges: [[P(200, 300), P(360, 320), P(340, 420), P(180, 400)]],
      labels: [
        L("DNIPRO RIVER", 520, 500, "sea"),
        L("KYIV", 700, 180, "town"),
        L("DONBAS", 800, 800, "land"),
      ],
      base: P(200, 800),
      launch: { AIR: P(200, 800), LAND: P(260, 820), TROOPS: P(300, 850) },
      corridor: [{ x: 160, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 150, y: 700, w: 130, h: 120 }],
      objective: P(760, 200),
      sites: [
        S("ru5a", "SAM_RADAR", "RADAR", 680, 180, 170),
        S("ru5b", "ARTILLERY", "BATTERY", 720, 420, 150),
        S("ru5c", "COMMAND_POST", "NODE", 600, 600, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
];

/* ------------------------------------------------------------------ */
/* NATO                                                                */
/* ------------------------------------------------------------------ */

const NATO: MissionConfig[] = [
  mission(0, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "GOTLAND SEA CONTROL",
    theater: "BALTIC SEA / GOTLAND",
    lines: [
      C("An unidentified force has landed on Gotland and emplaced a radar on the Visby approaches. Clear it."),
      T("Coastal raid from the Swedish coast. Drone and UUV. A SAM radar on the island, a shore battery on the south shore, and a sonar net in the Sound."),
      C("Suppress the radar, kill the battery, destroy the island station and withdraw."),
    ],
    objectiveLabel: "VISBY APPROACH RADAR",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(240, 1000), P(280, 600), P(200, 200)],
        [P(560, 360), P(760, 360), P(760, 560), P(560, 560)],
      ],
      labels: [
        L("BALTIC SEA", 400, 800, "sea"),
        L("GOTLAND", 660, 460, "land"),
        L("VISBY", 660, 420, "town"),
        L("SWEDEN", 100, 700, "land"),
      ],
      base: P(140, 700),
      launch: { AIR: P(140, 700), WATER: P(380, 700) },
      corridor: [{ x: 100, y: 650, w: 120, h: 90 }],
      extraction: [{ x: 90, y: 600, w: 120, h: 110 }],
      objective: P(660, 460),
      sites: [
        S("n1a", "SAM_RADAR", "RADAR", 640, 420, 150),
        S("n1b", "SHORE_BATTERY", "BATTERY", 700, 520, 140),
        S("n1c", "SONAR_NET", "SONAR", 460, 560, 160),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 700),
    }),
  }),
  mission(1, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "TROMSØ AIRFIELD SECURITY",
    theater: "NORTHERN NORWAY / TROMS",
    lines: [
      C("A hostile detachment is dug in above Tromsø with a radar cueing fighters onto the airfield approach. Remove them."),
      T("Land operation. Rover and troops move up the fjord; the drone covers. Ridges west of the position mask radar."),
      C("Clear the artillery, take the position, hold it until the airfield is secure."),
    ],
    objectiveLabel: "TROMSØ APPROACH POSITION",
    objectiveHp: 2,
    map: mk({
      land: openGround(),
      lakes: [R(600, 600, 120, 80)],
      ridges: [[P(300, 300), P(460, 320), P(440, 420), P(280, 400)]],
      labels: [
        L("TROMS", 400, 600, "land"),
        L("TROMSØ", 800, 200, "town"),
        L("BARDUFOSS", 700, 800, "town"),
      ],
      base: P(180, 800),
      launch: { AIR: P(180, 800), LAND: P(240, 820), TROOPS: P(280, 850) },
      corridor: [{ x: 140, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 700, w: 130, h: 120 }],
      objective: P(820, 220),
      sites: [
        S("n2a", "SAM_RADAR", "RADAR", 720, 200, 170),
        S("n2b", "ARTILLERY", "BATTERY", 780, 420, 150),
        S("n2c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
  mission(2, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "DARDANELLES PASSAGE",
    theater: "AEGEAN / DARDANELLES",
    lines: [
      C("The Dardanelles is being closed by shore batteries on the Asian side. Open it."),
      T("Amphibious. The UUV clears the narrows; rover and troops land on the Çanakkale shore. A shore battery and an EW truck cover the passage."),
      C("Break the battery, take the control point on the Asian shore, and hold it."),
    ],
    objectiveLabel: "ÇANAKKALE CONTROL POINT",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(260, 1000), P(300, 700), P(240, 400), P(100, 180)],
        [P(560, 0), P(1000, 0), P(1000, 1000), P(620, 1000), P(580, 700), P(600, 400)],
      ],
      labels: [
        L("DARDANELLES", 450, 600, "sea"),
        L("GALLIPOLI", 150, 700, "land"),
        L("ÇANAKKALE", 700, 700, "town"),
        L("AEGEAN SEA", 450, 150, "sea"),
      ],
      base: P(150, 600),
      launch: { AIR: P(150, 600), WATER: P(430, 600), LAND: P(760, 800), TROOPS: P(800, 840) },
      corridor: [{ x: 110, y: 550, w: 130, h: 100 }],
      extraction: [{ x: 100, y: 500, w: 130, h: 120 }],
      objective: P(820, 460),
      sites: [
        S("n3a", "SAM_RADAR", "RADAR", 760, 420, 160),
        S("n3b", "SHORE_BATTERY", "BATTERY", 700, 900, 150),
        S("n3c", "EW_JAMMERS", "NODE", 560, 760, 140),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 600),
    }),
  }),
  mission(3, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "CONSTANȚA PORT INTERDICTION",
    theater: "BLACK SEA / CONSTANȚA",
    lines: [
      C("A hostile radar at Constanța is closing the port to allied shipping. Take it down."),
      T("Coastal raid. Drone and UUV from the Romanian coast. The radar sits at the port; a shore battery covers the roadstead and a sonar net guards the approach."),
      C("Suppress the radar, silence the battery, destroy the port station and withdraw."),
    ],
    objectiveLabel: "CONSTANȚA PORT STATION",
    objectiveHp: 2,
    map: mk({
      land: [[P(0, 0), P(600, 0), P(640, 260), P(300, 320), P(0, 300)]],
      labels: [
        L("BLACK SEA", 500, 700, "sea"),
        L("CONSTANȚA", 300, 140, "town"),
        L("ROMANIA", 120, 220, "land"),
      ],
      base: P(150, 150),
      launch: { AIR: P(150, 150), WATER: P(400, 500) },
      corridor: [{ x: 110, y: 100, w: 120, h: 90 }],
      extraction: [{ x: 100, y: 50, w: 120, h: 110 }],
      objective: P(320, 180),
      sites: [
        S("n4a", "SAM_RADAR", "RADAR", 300, 140, 150),
        S("n4b", "SHORE_BATTERY", "BATTERY", 560, 220, 140),
        S("n4c", "SONAR_NET", "SONAR", 300, 600, 160),
      ],
      interceptorSpawn: P(950, 300),
      seaEdge: P(1000, 500),
    }),
  }),
  mission(4, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "DEFEND", "HOLD"],
    holdSeconds: 20,
    title: "SUWAŁKI GAP DEFENCE",
    theater: "SUWAŁKI GAP / POLAND-LITHUANIA BORDER",
    lines: [
      C("The final operation. Enemy artillery is massing on the Suwałki Gap. You will hold the corridor."),
      T("Defensive land operation. Rover and troops occupy the position; the drone hunts the guns. Every site in range will shell the objective — kill them or lose it."),
      C("Hold the gap. This is not a raid; there is no extraction. You hold until relieved."),
    ],
    objectiveLabel: "SUWAŁKI CORRIDOR POSITION",
    objectiveHp: 6,
    map: mk({
      land: openGround(),
      lakes: [R(400, 400, 120, 80)],
      ridges: [[P(600, 200), P(760, 220), P(740, 320), P(580, 300)]],
      labels: [
        L("SUWAŁKI GAP", 500, 700, "land"),
        L("SUWAŁKI", 700, 800, "town"),
        L("AUGUSTÓW", 300, 200, "town"),
      ],
      base: P(180, 800),
      launch: { AIR: P(180, 800), LAND: P(240, 820), TROOPS: P(280, 850) },
      corridor: [{ x: 140, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 700, w: 130, h: 120 }],
      objective: P(700, 500),
      sites: [
        S("n5a", "SAM_RADAR", "RADAR", 640, 460, 170),
        S("n5b", "ARTILLERY", "BATTERY", 780, 560, 150),
        S("n5c", "COMMAND_POST", "NODE", 560, 660, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
];

/* ------------------------------------------------------------------ */
/* IRAN                                                                */
/* ------------------------------------------------------------------ */

const IRAN: MissionConfig[] = [
  mission(0, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "HORMUZ CLOSURE RAID",
    theater: "STRAIT OF HORMUZ / BANDAR ABBAS",
    lines: [
      C("A foreign picket at the mouth of the strait is tracking our patrol boats. Remove it."),
      T("Coastal raid. Two drones and a UUV from Bandar Abbas. A SAM radar on the Iranian shore is ours — do not engage it. The enemy picket radar sits on the headland with a shore battery opposite."),
      C("Suppress the picket, silence the battery, destroy the station and come home."),
    ],
    objectiveLabel: "HORMUZ PICKET STATION",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(1000, 0), P(1000, 300), P(600, 340), P(0, 320)],
        [P(0, 700), P(1000, 700), P(1000, 1000), P(0, 1000)],
      ],
      labels: [
        L("STRAIT OF HORMUZ", 500, 500, "sea"),
        L("BANDAR ABBAS", 300, 180, "town"),
        L("MUSANDAM", 700, 880, "land"),
        L("PERSIAN GULF", 300, 520, "sea"),
      ],
      base: P(200, 150),
      launch: { AIR: P(200, 150), WATER: P(500, 480) },
      corridor: [{ x: 160, y: 100, w: 130, h: 100 }],
      extraction: [{ x: 150, y: 50, w: 130, h: 120 }],
      objective: P(760, 240),
      sites: [
        S("ir1a", "SAM_RADAR", "RADAR", 700, 200, 160),
        S("ir1b", "SHORE_BATTERY", "BATTERY", 600, 860, 150),
        S("ir1c", "SONAR_NET", "SONAR", 400, 500, 160),
      ],
      interceptorSpawn: P(950, 500),
      seaEdge: P(1000, 480),
    }),
  }),
  mission(1, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "KHARG ISLAND SEIZURE",
    theater: "PERSIAN GULF / KHARG ISLAND",
    lines: [
      C("A hostile landing party has taken the Kharg loading terminal. Retake it before the export line is cut."),
      T("Amphibious. The UUV sweeps the anchorage; rover and troops go ashore on the island. A shore battery on the mainland covers the water."),
      C("Break the battery, take the terminal, and hold it until the guards return."),
    ],
    objectiveLabel: "KHARG LOADING TERMINAL",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(1000, 0), P(1000, 240), P(0, 260)],
        [P(560, 560), P(700, 560), P(700, 680), P(560, 680)],
      ],
      labels: [
        L("PERSIAN GULF", 400, 800, "sea"),
        L("KHARG ISLAND", 630, 620, "town"),
        L("BUSHEHR", 300, 140, "town"),
      ],
      base: P(180, 140),
      launch: { AIR: P(180, 140), WATER: P(420, 600), LAND: P(600, 600), TROOPS: P(640, 640) },
      corridor: [{ x: 140, y: 90, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 40, w: 130, h: 120 }],
      objective: P(630, 580),
      sites: [
        S("ir2a", "SAM_RADAR", "RADAR", 600, 560, 150),
        S("ir2b", "SHORE_BATTERY", "BATTERY", 760, 180, 150),
        S("ir2c", "EW_JAMMERS", "NODE", 400, 400, 140),
      ],
      interceptorSpawn: P(950, 400),
      seaEdge: P(1000, 600),
    }),
  }),
  mission(2, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "GULF OF OMAN CONVOY SCREEN",
    theater: "GULF OF OMAN / CHABAHAR",
    lines: [
      C("A hostile screen is running convoys past Chabahar under a coastal radar. Break the screen."),
      T("Coastal raid. Drone and UUV from the Makran coast. The screen radar sits at Jask; a shore battery covers the lane and a sonar net guards the deep water."),
      C("Suppress the radar, kill the battery, destroy the screen station and withdraw."),
    ],
    objectiveLabel: "JASK SCREEN STATION",
    objectiveHp: 2,
    map: mk({
      land: [[P(0, 0), P(1000, 0), P(1000, 220), P(0, 240)]],
      labels: [
        L("GULF OF OMAN", 500, 600, "sea"),
        L("CHABAHAR", 300, 120, "town"),
        L("JASK", 700, 140, "town"),
      ],
      base: P(200, 120),
      launch: { AIR: P(200, 120), WATER: P(500, 500) },
      corridor: [{ x: 160, y: 70, w: 130, h: 100 }],
      extraction: [{ x: 150, y: 20, w: 130, h: 120 }],
      objective: P(760, 180),
      sites: [
        S("ir3a", "SAM_RADAR", "RADAR", 720, 160, 150),
        S("ir3b", "SHORE_BATTERY", "BATTERY", 500, 180, 140),
        S("ir3c", "SONAR_NET", "SONAR", 400, 600, 160),
      ],
      interceptorSpawn: P(950, 400),
      seaEdge: P(1000, 500),
    }),
  }),
  mission(3, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "CASPIAN COAST SWEEP",
    theater: "CASPIAN SEA / BANDAR ANZALI",
    lines: [
      C("A hostile cell is running a radar on the Caspian shore at Bandar Anzali. Sweep it."),
      T("Land operation. Rover and troops move through the coastal plain; the drone covers. Ridges inland mask their radar."),
      C("Clear the artillery, take the radar site, hold it until the technical team is done."),
    ],
    objectiveLabel: "ANZALI RADAR SITE",
    objectiveHp: 2,
    map: mk({
      land: openGround(),
      lakes: [R(600, 600, 160, 120)],
      ridges: [[P(300, 300), P(460, 320), P(440, 420), P(280, 400)]],
      labels: [
        L("CASPIAN SEA", 820, 900, "sea"),
        L("BANDAR ANZALI", 300, 700, "town"),
        L("RASHT", 700, 200, "town"),
      ],
      base: P(180, 800),
      launch: { AIR: P(180, 800), LAND: P(240, 820), TROOPS: P(280, 850) },
      corridor: [{ x: 140, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 700, w: 130, h: 120 }],
      objective: P(820, 220),
      sites: [
        S("ir4a", "SAM_RADAR", "RADAR", 720, 200, 170),
        S("ir4b", "ARTILLERY", "BATTERY", 780, 420, 150),
        S("ir4c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
  mission(4, {
    type: "GAUNTLET",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "BLOCKADE"],
    gauntlet: true,
    torpedoOnly: true,
    holdSeconds: 20,
    title: "OPERATION CLOSED STRAIT",
    theater: "STRAIT OF HORMUZ / MUSANDAM",
    lines: [
      C("The final operation. A fortified command node at Musandam controls the strait. You will sink it and close the waterway."),
      T("The channel is watched by a sonar net slaved to the node. Jam the node with the drones, run the UUV up the channel at QUIET, torpedo the fortress, then hold the strait."),
      C("Only a torpedo reaches it. Close the strait and keep it closed."),
    ],
    objectiveLabel: "MUSANDAM COMMAND FORTRESS",
    objectiveHp: 2,
    torpedoOnly: true,
    map: mk({
      land: [
        [P(0, 0), P(1000, 0), P(1000, 300), P(600, 340), P(0, 320)],
        [P(0, 700), P(1000, 700), P(1000, 1000), P(0, 1000)],
      ],
      channel: { x: 420, y: 340, w: 140, h: 360 },
      labels: [
        L("STRAIT OF HORMUZ", 500, 500, "sea"),
        L("BANDAR ABBAS", 300, 180, "town"),
        L("MUSANDAM", 700, 880, "land"),
      ],
      base: P(200, 150),
      launch: { AIR: P(200, 150), WATER: P(500, 480) },
      corridor: [{ x: 160, y: 100, w: 130, h: 100 }],
      extraction: [{ x: 380, y: 620, w: 120, h: 120 }],
      objective: P(760, 240),
      sites: [
        S("ir5a", "SAM_RADAR", "RADAR", 700, 200, 160),
        S("ir5b", "SONAR_NET", "SONAR", 660, 420, 150, { channelNet: true }),
        S("ir5c", "CRITICAL_NODE", "NODE", 600, 860, 150, { priority: true }),
      ],
      interceptorSpawn: P(950, 500),
      seaEdge: P(1000, 480),
    }),
  }),
];

/* ------------------------------------------------------------------ */
/* ISRAEL                                                              */
/* ------------------------------------------------------------------ */

const ISRAEL: MissionConfig[] = [
  mission(0, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "GAZA COAST INTERDICTION",
    theater: "MEDITERRANEAN / GAZA LITTORAL",
    lines: [
      C("A weapons-running cell is landing on the Gaza coast under a coastal radar. Stop the landings."),
      T("Coastal raid. Two drones and a UUV from Ashkelon. The cell's radar sits on the beach; a shore battery covers the landing lane and a sonar net guards the approach."),
      C("Suppress the radar, silence the battery, destroy the landing station and come home. Every airframe counts."),
    ],
    objectiveLabel: "GAZA LANDING STATION",
    objectiveHp: 2,
    map: mk({
      land: [[P(600, 0), P(1000, 0), P(1000, 1000), P(700, 1000), P(640, 700), P(600, 300)]],
      labels: [
        L("MEDITERRANEAN SEA", 300, 600, "sea"),
        L("GAZA", 760, 700, "town"),
        L("ASHKELON", 800, 400, "town"),
        L("NEGEV", 900, 900, "land"),
      ],
      base: P(300, 300),
      launch: { AIR: P(300, 300), WATER: P(450, 500) },
      corridor: [{ x: 260, y: 250, w: 130, h: 100 }],
      extraction: [{ x: 250, y: 200, w: 130, h: 120 }],
      objective: P(780, 720),
      sites: [
        S("il1a", "SAM_RADAR", "RADAR", 720, 680, 150),
        S("il1b", "SHORE_BATTERY", "BATTERY", 820, 480, 140),
        S("il1c", "SONAR_NET", "SONAR", 450, 800, 160),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 500),
    }),
  }),
  mission(1, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 10,
    title: "GOLAN HEIGHTS OUTPOST",
    theater: "GOLAN HEIGHTS / MOUNT HERMON",
    lines: [
      C("A hostile outpost has been established on the Golan with a radar looking into the Galilee. Remove it."),
      T("Land operation. Rover and troops move up the ridge; the drone covers. Ridges west of the outpost mask their radar — use the dead ground."),
      C("Clear the artillery, take the outpost, hold it until the position is consolidated."),
    ],
    objectiveLabel: "HERMON OUTPOST",
    objectiveHp: 2,
    map: mk({
      land: openGround(),
      lakes: [R(600, 600, 160, 120)],
      ridges: [[P(300, 300), P(460, 320), P(440, 420), P(280, 400)]],
      labels: [
        L("GOLAN HEIGHTS", 500, 500, "land"),
        L("MOUNT HERMON", 800, 200, "town"),
        L("QUNEITRA", 700, 800, "town"),
      ],
      base: P(180, 800),
      launch: { AIR: P(180, 800), LAND: P(240, 820), TROOPS: P(280, 850) },
      corridor: [{ x: 140, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 700, w: 130, h: 120 }],
      objective: P(820, 220),
      sites: [
        S("il2a", "SAM_RADAR", "RADAR", 720, 200, 170),
        S("il2b", "ARTILLERY", "BATTERY", 780, 420, 150),
        S("il2c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
  mission(2, {
    type: "COASTAL",
    domains: ["AIR", "WATER"],
    phases: ["RECON", "SEAD", "STRIKE", "EXTRACT"],
    title: "GULF OF AQABA SCREEN",
    theater: "GULF OF AQABA / EILAT",
    lines: [
      C("A hostile radar at Aqaba is closing the gulf to our shipping. Take it down."),
      T("Coastal raid. Drone and UUV from Eilat. The radar sits at the head of the gulf; a shore battery covers the water and a sonar net guards the narrows."),
      C("Suppress the radar, kill the battery, destroy the station and withdraw."),
    ],
    objectiveLabel: "AQABA RADAR STATION",
    objectiveHp: 2,
    map: mk({
      land: [
        [P(0, 0), P(0, 1000), P(260, 1000), P(300, 700), P(240, 400), P(100, 180)],
        [P(700, 0), P(1000, 0), P(1000, 1000), P(760, 1000), P(720, 700), P(740, 400)],
      ],
      labels: [
        L("GULF OF AQABA", 500, 600, "sea"),
        L("EILAT", 300, 140, "town"),
        L("AQABA", 800, 140, "town"),
      ],
      base: P(150, 150),
      launch: { AIR: P(150, 150), WATER: P(480, 500) },
      corridor: [{ x: 110, y: 100, w: 130, h: 100 }],
      extraction: [{ x: 100, y: 50, w: 130, h: 120 }],
      objective: P(780, 200),
      sites: [
        S("il3a", "SAM_RADAR", "RADAR", 740, 180, 150),
        S("il3b", "SHORE_BATTERY", "BATTERY", 820, 600, 140),
        S("il3c", "SONAR_NET", "SONAR", 500, 800, 160),
      ],
      interceptorSpawn: P(950, 400),
      seaEdge: P(1000, 500),
    }),
  }),
  mission(3, {
    type: "AMPHIBIOUS",
    domains: ["AIR", "WATER", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "ASSAULT", "CAPTURE", "EXTRACT"],
    holdSeconds: 12,
    title: "LITANI RIVER CROSSING",
    theater: "SOUTHERN LEBANON / LITANI",
    lines: [
      C("A hostile rocket cell is dug in north of the Litani. You will take the crossing and hold it."),
      T("Amphibious. The UUV covers the seaward flank; rover and troops go in from the south. A shore battery at Tyre covers the beach."),
      C("Break the battery, take the crossing, and hold it until the engineers are through."),
    ],
    objectiveLabel: "LITANI CROSSING",
    objectiveHp: 2,
    map: mk({
      land: [[P(560, 0), P(1000, 0), P(1000, 1000), P(620, 1000), P(580, 700), P(600, 400)]],
      labels: [
        L("MEDITERRANEAN SEA", 300, 700, "sea"),
        L("LITANI RIVER", 800, 500, "land"),
        L("TYRE", 700, 800, "town"),
        L("SIDON", 820, 300, "town"),
      ],
      base: P(200, 200),
      launch: { AIR: P(200, 200), WATER: P(400, 600), LAND: P(760, 800), TROOPS: P(800, 840) },
      corridor: [{ x: 160, y: 150, w: 130, h: 100 }],
      extraction: [{ x: 150, y: 100, w: 130, h: 120 }],
      objective: P(820, 460),
      sites: [
        S("il4a", "SAM_RADAR", "RADAR", 760, 420, 160),
        S("il4b", "SHORE_BATTERY", "BATTERY", 700, 900, 150),
        S("il4c", "EW_JAMMERS", "NODE", 560, 760, 140),
      ],
      interceptorSpawn: P(950, 120),
      seaEdge: P(1000, 600),
    }),
  }),
  mission(4, {
    type: "LAND",
    domains: ["AIR", "LAND", "TROOPS"],
    phases: ["RECON", "SEAD", "DEFEND", "HOLD"],
    holdSeconds: 20,
    title: "NEGEV LAST STAND",
    theater: "NEGEV / DIMONA APPROACH",
    lines: [
      C("The final operation. Enemy artillery is massing against the Negev. There is nothing behind you. You will hold."),
      T("Defensive land operation. Rover and troops occupy the position; the drone hunts the guns. Every site in range will shell the objective."),
      C("Hold the Negev. No extraction. Hold until relieved or until there is nothing left."),
    ],
    objectiveLabel: "NEGEV DEFENSIVE POSITION",
    objectiveHp: 6,
    map: mk({
      land: openGround(),
      lakes: [R(600, 600, 160, 120)],
      ridges: [[P(300, 300), P(460, 320), P(440, 420), P(280, 400)]],
      labels: [
        L("NEGEV", 500, 500, "land"),
        L("DIMONA", 800, 200, "town"),
        L("BEERSHEBA", 700, 800, "town"),
      ],
      base: P(180, 800),
      launch: { AIR: P(180, 800), LAND: P(240, 820), TROOPS: P(280, 850) },
      corridor: [{ x: 140, y: 750, w: 130, h: 100 }],
      extraction: [{ x: 130, y: 700, w: 130, h: 120 }],
      objective: P(820, 220),
      sites: [
        S("il5a", "SAM_RADAR", "RADAR", 720, 200, 170),
        S("il5b", "ARTILLERY", "BATTERY", 780, 420, 150),
        S("il5c", "COMMAND_POST", "NODE", 560, 560, 140),
      ],
      interceptorSpawn: P(950, 80),
      seaEdge: P(980, 950),
    }),
  }),
];

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

export const MISSIONS: Record<FactionId, MissionConfig[]> = {
  USA,
  CHINA,
  RUSSIA,
  NATO,
  IRAN,
  ISRAEL,
};

export const MISSION_COUNT = 5;

export function getMission(factionId: FactionId, index: number): MissionConfig {
  const list = MISSIONS[factionId];
  const found = list?.[index];
  if (!found) throw new Error(`No mission ${index} for faction ${factionId}`);
  return found;
}
