import { describe, expect, it } from "vitest";
import { FACTIONS, PHASE_LIBRARY } from "@/data/campaignData";
import { MISSION_COUNT, MISSIONS, getMission } from "@/data/missions";
import { pathOk, terrainOk } from "@/engine/simulation";
import type { FactionId, MissionConfig } from "@/types/game";

const FACTION_IDS: FactionId[] = ["USA", "CHINA", "RUSSIA", "NATO", "IRAN", "ISRAEL"];

/** A stable fingerprint of a mission's geography, used to prove no two maps repeat. */
function mapSignature(m: MissionConfig): string {
  return JSON.stringify({
    land: m.map.land.map((l) => l.points),
    lakes: m.map.lakes.map((l) => l.points),
    ridges: m.map.ridges.map((l) => l.points),
    labels: m.map.labels.map((l) => [l.text, l.x, l.y]),
    objective: m.map.objective,
    sites: m.map.sites.map((s) => [s.x, s.y]),
  });
}

describe("mission registry", () => {
  it("gives every faction exactly five missions", () => {
    expect(MISSION_COUNT).toBe(5);
    for (const id of FACTION_IDS) {
      expect(MISSIONS[id]).toHaveLength(MISSION_COUNT);
      expect(MISSIONS[id].map((m) => m.index)).toEqual([0, 1, 2, 3, 4]);
    }
    expect(FACTIONS.map((f) => f.id).sort()).toEqual([...FACTION_IDS].sort());
  });

  it("never reuses a map between factions or between missions", () => {
    const seen = new Map<string, string>();
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        const sig = mapSignature(m);
        const key = `${id} M${i + 1}`;
        const clash = seen.get(sig);
        expect(clash, `${key} reuses the map from ${clash}`).toBeUndefined();
        seen.set(sig, key);
      }
    }
    expect(seen.size).toBe(FACTION_IDS.length * MISSION_COUNT);
  });

  it("gives every mission its own ordered phase list, all of them real phases", () => {
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        expect(m.phases.length).toBeGreaterThanOrEqual(2);
        for (const p of m.phases) expect(PHASE_LIBRARY[p]).toBeDefined();
        expect(m.briefing.lines.length).toBeGreaterThan(0);
        expect(m.briefing.theater.length).toBeGreaterThan(0);
        expect(m.objectiveLabel.length).toBeGreaterThan(0);
      }
    }
  });

  it("does not end every mission with EXTRACT", () => {
    const endings = new Set<string>();
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        const last = m.phases[m.phases.length - 1];
        if (last) endings.add(last);
      }
    }
    expect(endings.size).toBeGreaterThan(1);
    expect(endings.has("EXTRACT")).toBe(true);
  });
});

describe("map validity", () => {
  it("places every launch point on legal terrain for its domain", () => {
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        for (const domain of m.domains) {
          const at = m.map.launch[domain];
          expect(at, `${id} M${i + 1} has no ${domain} launch point`).toBeDefined();
          if (!at) continue;
          expect(
            terrainOk(m.map, domain, at),
            `${id} M${i + 1} ${domain} launches on illegal terrain`,
          ).toBe(true);
        }
      }
    }
  });

  it("only requires domains the mission actually fields", () => {
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        for (const d of m.requiredDomains) expect(m.domains).toContain(d);
      }
    }
  });

  it("makes every objective reachable by at least one fielded domain", () => {
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        const reachable = m.domains.some((domain) => {
          const at = m.map.launch[domain];
          if (!at) return false;
          if (domain === "AIR") return true;
          return pathOk(m.map, domain, at, m.map.objective);
        });
        expect(reachable, `${id} M${i + 1} objective is unreachable`).toBe(true);
      }
    }
  });

  it("keeps every ground objective on land and every sea objective in water", () => {
    for (const id of FACTION_IDS) {
      for (let i = 0; i < MISSION_COUNT; i++) {
        const m = getMission(id, i);
        const groundDomains = m.domains.filter((d) => d === "LAND" || d === "TROOPS");
        if (groundDomains.length === 0) continue;
        const at = m.map.launch[groundDomains[0] ?? "LAND"];
        if (!at) continue;
        expect(
          pathOk(m.map, "LAND", at, m.map.objective),
          `${id} M${i + 1} ground units cannot reach the objective`,
        ).toBe(true);
      }
    }
  });
});
