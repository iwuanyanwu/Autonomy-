import { describe, expect, it } from "vitest";
import { FACTIONS } from "@/data/campaignData";
import {
  addWaypoint,
  advancePhase,
  buildReport,
  concludeMission,
  createMission,
  executePhase,
  newCampaign,
  queueCallIn,
  stepSim,
} from "@/engine/simulation";
import type { Domain, MissionSim, PhaseReport, Vec } from "@/types/game";

function plot(sim: MissionSim, domain: Domain, points: Vec[]) {
  for (const p of points) expect(addWaypoint(sim, domain, p)).toBeNull();
}

function run(sim: MissionSim): PhaseReport {
  expect(executePhase(sim)).toBeNull();
  for (let i = 0; i < 30 * 90 && !sim.finished; i++) stepSim(sim, 1 / 30);
  expect(sim.finished).toBe(true);
  return buildReport(sim);
}

function gauntlet(seed: number) {
  const campaign = newCampaign("USA");
  campaign.missionIndex = 4;
  return createMission(campaign, "ACCEPT", seed);
}

describe("factions", () => {
  it("gives Israel the smallest pool and the standard factions 10/6/4/4", () => {
    const israel = FACTIONS.find((f) => f.id === "ISRAEL");
    expect(israel?.pool).toEqual({ AIR: 3, WATER: 2, LAND: 1, TROOPS: 2 });
    expect(israel?.sorties).toBe(3);
    expect(israel?.destroyers).toBe(1);
    expect(FACTIONS.find((f) => f.id === "USA")?.pool).toEqual({
      AIR: 10,
      WATER: 6,
      LAND: 4,
      TROOPS: 4,
    });
    expect(FACTIONS.find((f) => f.id === "IRAN")?.pool).toEqual({
      AIR: 12,
      WATER: 5,
      LAND: 3,
      TROOPS: 5,
    });
  });
});

describe("domain locking", () => {
  it("blocks a sub from land and a rover from water, and lets drones go anywhere", () => {
    // USA mission 2 is amphibious: all four domains are fielded.
    const campaign = newCampaign("USA");
    campaign.missionIndex = 1;
    const amphib = createMission(campaign, "ACCEPT", 1);
    expect(addWaypoint(amphib, "WATER", { x: 760, y: 200 })).toMatch(/DOMAIN LOCK/);
    expect(addWaypoint(amphib, "LAND", { x: 430, y: 520 })).toMatch(/DOMAIN LOCK/);
    expect(addWaypoint(amphib, "AIR", { x: 760, y: 200 })).toBeNull();
    expect(addWaypoint(amphib, "AIR", { x: 430, y: 520 })).toBeNull();
    expect(amphib.routes.WATER).toHaveLength(0);
    expect(amphib.routes.LAND).toHaveLength(0);
  });

  it("blocks a sub leg that crosses land between two water points", () => {
    const sim = createMission(newCampaign("USA"), "ACCEPT", 1);
    // The Djibouti headland sits between the sub and this water point.
    expect(addWaypoint(sim, "WATER", { x: 310, y: 570 })).toBeNull();
    expect(addWaypoint(sim, "WATER", { x: 20, y: 600 })).toMatch(/crosses land/);
  });
});

describe("attrition and logistics", () => {
  it("makes losses permanent in the campaign pool", () => {
    const campaign = newCampaign("USA");
    let lost = 0;
    for (let seed = 1; seed <= 8; seed++) {
      if (campaign.pool.AIR === 0) break;
      const sim = createMission(campaign, "ACCEPT", seed);
      // A long zig-zag route drains the battery well past zero.
      plot(sim, "AIR", [
        { x: 900, y: 100 },
        { x: 100, y: 900 },
        { x: 900, y: 900 },
        { x: 100, y: 100 },
        { x: 900, y: 100 },
        { x: 100, y: 900 },
        { x: 900, y: 900 },
        { x: 100, y: 100 },
      ]);
      run(sim);
      lost += sim.units.filter((u) => u.domain === "AIR" && !u.alive).length;
    }
    expect(lost).toBeGreaterThan(0);
    expect(campaign.pool.AIR).toBe(10 - lost);
    expect(campaign.lostTotal.AIR).toBe(lost);
    const retry = createMission(campaign, "ACCEPT", 99);
    expect(retry.units.filter((u) => u.domain === "AIR").length).toBeLessThanOrEqual(
      campaign.pool.AIR,
    );
  });

  it("caps manned support for the whole campaign and only releases it in SEAD, STRIKE and ASSAULT", () => {
    const campaign = newCampaign("ISRAEL");
    const sim = createMission(campaign, "ACCEPT", 1);
    expect(queueCallIn(sim, "DESTROYER", { x: 600, y: 200 })).toMatch(/SEAD, STRIKE and ASSAULT/);
    run(sim);
    advancePhase(sim);
    expect(queueCallIn(sim, "DESTROYER", { x: 620, y: 230 })).toBeNull();
    expect(campaign.destroyers).toBe(0);
    expect(queueCallIn(sim, "DESTROYER", { x: 620, y: 230 })).toMatch(/No destroyer strikes left/);
  });

  it("refuses to skip a phase that has not been executed", () => {
    const sim = createMission(newCampaign("USA"), "ACCEPT", 1);
    expect(advancePhase(sim)).toBe(false);
    expect(sim.phase).toBe("RECON");
  });

  it("fails the mission when the strike phase ends with the objective standing", () => {
    const campaign = newCampaign("USA");
    const sim = createMission(campaign, "ACCEPT", 1);
    run(sim);
    advancePhase(sim);
    run(sim);
    advancePhase(sim);
    const report = run(sim);
    expect(report.critical).toBe(true);
    expect(concludeMission(sim, report)).toBe("RETRY");
    expect(campaign.attempts).toBe(1);
  });
});

describe("mission five gauntlet", () => {
  it("can be won with an exact plan: jam first, quiet transit, strike, extract", () => {
    let won = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const sim = gauntlet(seed);

      // RECON: fly the drones to the EW node; they spot the fortress on the way.
      plot(sim, "AIR", [{ x: 700, y: 600 }]);
      expect(run(sim).success).toBe(true);
      advancePhase(sim);

      // SEAD: hold on the node until the EW pods fire.
      plot(sim, "AIR", [{ x: 700, y: 600 }]);
      expect(run(sim).success).toBe(true);
      advancePhase(sim);

      // STRIKE: quiet transit up the channel, torpedo the fortress.
      sim.subQuiet = true;
      plot(sim, "WATER", [{ x: 700, y: 500 }]);
      const strike = run(sim);
      const sub = sim.units.find((u) => u.domain === "WATER");
      // The quiet transit under the jam is never detected, whatever the dice say.
      expect(sub?.alive).toBe(true);
      if (!strike.success) continue;
      advancePhase(sim);

      // EXTRACT: get the sub home.
      plot(sim, "WATER", [{ x: 440, y: 780 }]);
      const extract = run(sim);
      expect(extract.success).toBe(true);
      expect(sim.clock).toBeGreaterThan(0);
      expect(concludeMission(sim, extract)).toBe("VICTORY");
      won++;
    }
    expect(won).toBeGreaterThan(10);
  });

  it("loses the sub when it runs the channel at flank speed", () => {
    const sim = gauntlet(5);
    sim.subQuiet = false;
    plot(sim, "WATER", [{ x: 600, y: 500 }]);
    executePhase(sim);
    for (let i = 0; i < 30 * 90 && !sim.finished; i++) stepSim(sim, 1 / 30);
    expect(sim.sites.find((s) => s.channelNet)?.alerted).toBe(true);
  });

  it("hears a quiet sub in the channel when no EW barrage was fired", () => {
    const sim = gauntlet(2);
    sim.subQuiet = true;
    plot(sim, "WATER", [{ x: 600, y: 500 }]);
    executePhase(sim);
    for (let i = 0; i < 30 * 90 && !sim.finished; i++) stepSim(sim, 1 / 30);
    expect(sim.sites.find((s) => s.channelNet)?.alerted).toBe(true);
  });

  it("fails the gauntlet when the clock runs out", () => {
    const sim = gauntlet(2);
    sim.clock = 0.5;
    const report = run(sim);
    expect(report.critical).toBe(true);
    expect(report.headline).toBe("TIMING WINDOW MISSED");
  });
});
