import { useCallback, useEffect, useRef, useState } from "react";
import { BriefingScreen } from "@/components/BriefingScreen";
import { DebriefScreen } from "@/components/DebriefScreen";
import { FactionSelect } from "@/components/FactionSelect";
import { EventLog, HudControls, TopBar } from "@/components/HudControls";
import { TacticalCanvas, type TapMode } from "@/components/TacticalCanvas";
import { TitleScreen } from "@/components/TitleScreen";
import { TutorialScreen } from "@/components/TutorialScreen";
import { DOMAINS, DOMAIN_ORDER, getFaction } from "@/data/campaignData";
import { getMission } from "@/data/missions";
import { audio } from "@/engine/audio";
import {
  CALL_IN,
  addWaypoint,
  advancePhase,
  buildReport,
  campaignViable,
  cancelCallIns,
  clearRoute,
  concludeMission,
  createMission,
  executePhase,
  isFinalPhase,
  newCampaign,
  queueCallIn,
  stepSim,
  tickIdle,
  type MissionOutcome,
} from "@/engine/simulation";
import type {
  CampaignState,
  ChoiceId,
  Domain,
  FactionId,
  LogEntry,
  LogLevel,
  MissionSim,
  PhaseReport,
  Screen,
  SoundId,
  Vec,
} from "@/types/game";

const SPEEDS = [1, 2, 4];

/** Top-level state machine: title, tutorial, faction, briefing, tactical, debrief. */
export function Game() {
  const [screen, setScreen] = useState<Screen>("TITLE");
  const [muted, setMuted] = useState(false);
  const [, setVersion] = useState(0);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [domain, setDomain] = useState<Domain>("AIR");
  const [mode, setMode] = useState<TapMode>("WAYPOINT");
  const [speed, setSpeed] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [report, setReport] = useState<PhaseReport | null>(null);
  const [outcome, setOutcome] = useState<MissionOutcome | null>(null);

  const campaignRef = useRef<CampaignState | null>(null);
  const simRef = useRef<MissionSim | null>(null);
  const logId = useRef(0);
  const reported = useRef(false);
  const holdConfirmed = useRef(false);
  const sinceRender = useRef(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const pushLog = useCallback((items: { level: LogLevel; text: string }[]) => {
    if (items.length === 0) return;
    setLog((prev) => [
      ...prev,
      ...items.map((e) => ({ id: ++logId.current, level: e.level, text: e.text })),
    ].slice(-80));
  }, []);

  const drain = useCallback(
    (sim: MissionSim) => {
      if (sim.events.length === 0) return;
      const events = sim.events;
      sim.events = [];
      const sounds = new Set<SoundId>();
      for (const e of events) if (e.sound) sounds.add(e.sound);
      sounds.forEach((s) => audio.play(s));
      pushLog(events);
    },
    [pushLog],
  );

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(id);
  }, [notice]);

  const onTick = useCallback(
    (dt: number) => {
      const sim = simRef.current;
      if (!sim) return;
      if (sim.running) {
        for (let i = 0; i < speedRef.current && sim.running; i++) stepSim(sim, dt);
        sinceRender.current += dt;
      } else {
        tickIdle(sim, dt);
      }
      const hadEvents = sim.events.length > 0;
      if (sim.finished && !reported.current) {
        reported.current = true;
        const r = buildReport(sim);
        const ends = r.critical || isFinalPhase(sim);
        setReport(r);
        setOutcome(ends ? concludeMission(sim, r) : null);
        audio.play(r.success ? "phase" : "alarm");
        window.setTimeout(() => setScreen((s) => (s === "TACTICAL" ? "DEBRIEF" : s)), 1200);
      }
      drain(sim);
      if (hadEvents || sinceRender.current > 0.2 || sim.finished) {
        sinceRender.current = 0;
        bump();
      }
    },
    [bump, drain],
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
    audio.unlock();
    if (!next) audio.play("select");
  };

  const resetCampaign = () => {
    campaignRef.current = null;
    simRef.current = null;
    setReport(null);
    setOutcome(null);
    setLog([]);
    setScreen("TITLE");
  };

  const firstFielded = (sim: MissionSim): Domain =>
    DOMAIN_ORDER.find(
      (d) => sim.mission.domains.includes(d) && sim.units.some((u) => u.domain === d && u.alive && !u.extracted),
    ) ?? sim.mission.domains[0] ?? "AIR";

  const launch = (choice: ChoiceId) => {
    const campaign = campaignRef.current;
    if (!campaign) return;
    audio.unlock();
    const sim = createMission(campaign, choice);
    simRef.current = sim;
    reported.current = false;
    holdConfirmed.current = false;
    setLog([]);
    setReport(null);
    setOutcome(null);
    setMode("WAYPOINT");
    setNotice(null);
    setDomain(firstFielded(sim));
    drain(sim);
    setScreen("TACTICAL");
  };

  const fail = (sim: MissionSim, text: string) => {
    audio.play("buzz");
    setNotice(text);
    pushLog([{ level: "warn", text }]);
    void sim;
  };

  const onTap = (p: Vec) => {
    const sim = simRef.current;
    if (!sim || sim.running || sim.finished) return;
    audio.unlock();
    if (mode === "WAYPOINT") {
      const err = addWaypoint(sim, domain, p);
      if (err) return fail(sim, err);
      audio.play("click");
      setNotice(null);
      pushLog([
        {
          level: "info",
          text: `${DOMAINS[domain].label} waypoint ${sim.routes[domain].length} plotted.`,
        },
      ]);
    } else {
      const err = queueCallIn(sim, mode, p);
      if (err) return fail(sim, err);
      audio.play("select");
      pushLog([
        { level: "info", text: `${CALL_IN[mode].label} queued. It launches on EXECUTE PHASE.` },
      ]);
      setMode("WAYPOINT");
    }
    holdConfirmed.current = false;
    bump();
  };

  const onExecute = () => {
    const sim = simRef.current;
    if (!sim) return;
    audio.unlock();
    const empty =
      DOMAIN_ORDER.every((d) => sim.routes[d].length === 0) && sim.pendingCallIns.length === 0;
    if (empty && !holdConfirmed.current) {
      holdConfirmed.current = true;
      return fail(sim, "No orders plotted. Tap the map to plot a route, or press EXECUTE again to hold position.");
    }
    holdConfirmed.current = false;
    const err = executePhase(sim);
    if (err) return fail(sim, err);
    setMode("WAYPOINT");
    setNotice(null);
    drain(sim);
    bump();
  };

  const onAbort = () => {
    const sim = simRef.current;
    const campaign = campaignRef.current;
    if (!sim || !campaign || reported.current) return;
    reported.current = true;
    cancelCallIns(sim);
    sim.running = false;
    campaign.attempts++;
    campaign.alert = Math.max(1, sim.alert);
    if (campaignViable(campaign)) {
      simRef.current = null;
      setScreen("BRIEFING");
      return;
    }
    setReport({
      phase: sim.phase,
      phaseIndex: sim.phaseIndex,
      success: false,
      critical: true,
      headline: "MISSION ABORTED",
      lines: ["You pulled out, and there is nothing left to send back in."],
      lost: { ...sim.phaseLost },
    });
    setOutcome("DEFEAT");
    setScreen("DEBRIEF");
  };

  const onContinue = () => {
    const sim = simRef.current;
    if (!sim) return;
    audio.unlock();
    if (outcome === null) {
      if (!advancePhase(sim)) return;
      reported.current = false;
      holdConfirmed.current = false;
      setReport(null);
      setMode("WAYPOINT");
      setNotice(null);
      setDomain(firstFielded(sim));
      drain(sim);
      setScreen("TACTICAL");
      return;
    }
    simRef.current = null;
    setReport(null);
    setOutcome(null);
    setScreen("BRIEFING");
  };

  const campaign = campaignRef.current;
  const sim = simRef.current;
  const faction = campaign ? getFaction(campaign.factionId) : null;

  if (screen === "TUTORIAL") {
    return (
      <TutorialScreen
        onBack={() => setScreen("TITLE")}
        onStart={() => {
          audio.unlock();
          audio.play("select");
          setScreen("FACTION");
        }}
      />
    );
  }
  if (screen === "FACTION") {
    return (
      <FactionSelect
        onBack={() => setScreen("TITLE")}
        onSelect={(id: FactionId) => {
          audio.unlock();
          audio.play("select");
          campaignRef.current = newCampaign(id);
          setScreen("BRIEFING");
        }}
      />
    );
  }
  if (screen === "BRIEFING" && campaign && faction) {
    return (
      <BriefingScreen
        key={`${campaign.missionIndex}-${campaign.attempts}`}
        faction={faction}
        campaign={campaign}
        onLaunch={launch}
        onReset={resetCampaign}
      />
    );
  }
  if (screen === "DEBRIEF" && sim && faction && report) {
    return (
      <DebriefScreen
        faction={faction}
        sim={sim}
        report={report}
        outcome={outcome}
        onContinue={onContinue}
        onReset={resetCampaign}
      />
    );
  }
  if (screen === "TACTICAL" && sim && faction) {
    const theater = getMission(sim.campaign.factionId, sim.mission.index).briefing.theater;
    return (
      <main className="flex h-dvh flex-col overflow-hidden overscroll-none">
        <TopBar
          faction={faction}
          sim={sim}
          theater={theater}
          muted={muted}
          onToggleMute={toggleMute}
          onAbort={onAbort}
          onReset={resetCampaign}
        />
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="min-h-0 min-w-0 flex-1 p-1">
            <TacticalCanvas sim={sim} domain={domain} onTick={onTick} onTap={onTap} />
          </div>
          <aside className="flex shrink-0 flex-col gap-1.5 border-t border-border bg-card p-2 lg:w-96 lg:border-t-0 lg:border-l">
            <HudControls
              sim={sim}
              faction={faction}
              domain={domain}
              mode={mode}
              speed={speed}
              notice={notice}
              onDomain={(d) => {
                audio.play("select");
                setDomain(d);
                setMode("WAYPOINT");
              }}
              onMode={(m) => {
                audio.play("select");
                setMode(m);
              }}
              onClear={() => {
                clearRoute(sim, domain);
                cancelCallIns(sim);
                audio.play("click");
                pushLog([
                  { level: "info", text: `${DOMAINS[domain].label} route and queued call-ins cleared.` },
                ]);
                bump();
              }}
              onExecute={onExecute}
              onToggleQuiet={() => {
                sim.subQuiet = !sim.subQuiet;
                audio.play("click");
                pushLog([
                  {
                    level: "info",
                    text: sim.subQuiet
                      ? "Sub set to QUIET: half speed, silent to passive sonar."
                      : "Sub set to FLANK: full speed, audible to every sonar net.",
                  },
                ]);
                bump();
              }}
              onSpeed={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1)}
            />
            <EventLog entries={log} />
          </aside>
        </div>
      </main>
    );
  }
  return (
    <TitleScreen
      muted={muted}
      onToggleMute={toggleMute}
      onStart={() => {
        audio.unlock();
        audio.play("select");
        setScreen("FACTION");
      }}
      onTutorial={() => {
        audio.unlock();
        audio.play("select");
        setScreen("TUTORIAL");
      }}
    />
  );
}
