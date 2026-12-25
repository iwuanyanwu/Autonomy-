import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CmdButton } from "@/components/CmdButton";
import type { TapMode } from "@/components/TacticalCanvas";
import {
  DOMAINS,
  DOMAIN_ORDER,
  EW_CHARGE_NEEDED,
  PHASE_LIBRARY,
  SITE_LABELS,
} from "@/data/campaignData";
import { MISSION_COUNT } from "@/data/missions";
import { cn } from "@/lib/utils";
import type { Domain, Faction, LogEntry, LogLevel, MissionSim } from "@/types/game";

const DOMAIN_CLASS: Record<Domain, { on: string; text: string }> = {
  AIR: { on: "border-air bg-air/15", text: "text-air" },
  WATER: { on: "border-sub bg-sub/15", text: "text-sub" },
  LAND: { on: "border-rover bg-rover/15", text: "text-rover" },
  TROOPS: { on: "border-troops bg-troops/15", text: "text-troops" },
};

const LOG_CLASS: Record<LogLevel, string> = {
  info: "text-muted-foreground",
  good: "text-primary",
  warn: "text-warning",
  alert: "text-destructive",
};

/** Asks for a second tap before running a destructive action. */
function ConfirmButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);
  return (
    <CmdButton
      variant={armed ? "danger" : "outline"}
      className="px-1.5 py-1 text-[10px]"
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? "CONFIRM?" : label}
    </CmdButton>
  );
}

interface TopBarProps {
  faction: Faction;
  sim: MissionSim;
  theater: string;
  muted: boolean;
  onToggleMute: () => void;
  onAbort: () => void;
  onReset: () => void;
}

export function TopBar({ faction, sim, theater, muted, onToggleMute, onAbort, onReset }: TopBarProps) {
  const c = sim.campaign;
  const total = sim.mission.phases.length;
  const timer =
    sim.clock !== null ? sim.clock : sim.phase === "EXTRACT" ? sim.extractWindow : null;
  return (
    <header className="border-b border-border bg-card px-2 py-1.5 text-[11px]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <p className="min-w-0 truncate">
          <span className="font-extrabold text-primary">{faction.name}</span>
          <span className="text-muted-foreground">
            {" "}
            · M{sim.mission.index + 1}/{MISSION_COUNT} · {theater}
          </span>
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <CmdButton
            variant="ghost"
            className="px-1.5 py-1"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute audio" : "Mute audio"}
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </CmdButton>
          <ConfirmButton label="ABORT" onConfirm={onAbort} />
          <ConfirmButton label="RESET CAMPAIGN" onConfirm={onReset} />
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="font-bold text-foreground" data-testid="phase-indicator">
          PHASE {sim.phaseIndex + 1}/{total} {sim.phase}
        </span>
        <span>
          <span className="text-air">AIR {c.pool.AIR}</span>{" "}
          <span className="text-sub">SUB {c.pool.WATER}</span>{" "}
          <span className="text-rover">LAND {c.pool.LAND}</span>{" "}
          <span className="text-troops">TROOPS {c.pool.TROOPS}</span>
        </span>
        <span className="text-warning">
          FTR {c.sorties} · DDG {c.destroyers}
        </span>
        {timer !== null && (
          <span className={cn("font-bold", timer < 15 ? "blink text-destructive" : "text-warning")}>
            {sim.clock !== null ? "WINDOW" : "EXTRACT"} {Math.ceil(timer)}s
          </span>
        )}
      </div>
    </header>
  );
}

export function EventLog({ entries }: { entries: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries]);
  return (
    <div
      ref={ref}
      role="log"
      aria-label="Tactical event log"
      className="h-16 overflow-y-auto rounded-sm border border-border bg-background p-1.5 text-[10px] leading-snug lg:h-auto lg:min-h-0 lg:flex-1 lg:text-[11px]"
    >
      {entries.map((e) => (
        <p key={e.id} className={LOG_CLASS[e.level]}>
          <span className="text-muted-foreground">›</span> {e.text}
        </p>
      ))}
    </div>
  );
}

interface HudProps {
  sim: MissionSim;
  faction: Faction;
  domain: Domain;
  mode: TapMode;
  speed: number;
  notice: string | null;
  onDomain: (d: Domain) => void;
  onMode: (m: TapMode) => void;
  onClear: () => void;
  onExecute: () => void;
  onToggleQuiet: () => void;
  onSpeed: () => void;
}

export function HudControls(props: HudProps) {
  const { sim, faction, domain, mode, speed, notice } = props;
  const phases = sim.mission.phases;
  const phase = PHASE_LIBRARY[sim.phase];
  const planning = !sim.running && !sim.finished;
  const supportOpen = sim.phase === "SEAD" || sim.phase === "STRIKE" || sim.phase === "ASSAULT";
  const c = sim.campaign;
  const hasSub = sim.mission.domains.includes("WATER");
  const holdPhase = ["CAPTURE", "HOLD", "BLOCKADE", "DEFEND"].includes(sim.phase);

  let instruction = phase?.hint ?? "";
  if (sim.running) instruction = "Phase executing. Watch the map and the log.";
  else if (sim.finished) instruction = "Phase complete. Debrief incoming.";
  else if (mode !== "WAYPOINT") {
    instruction = `Tap the map where the ${mode === "FIGHTER" ? "fighter sortie" : "destroyer strike"} should hit. It launches when you execute.`;
  } else if (sim.gauntlet && sim.phase === "SEAD") {
    instruction = `Fly the drones inside the blue ring around the ${SITE_LABELS[faction.ewPriority]} and hold them there to jam it. Keep the sub out of the channel.`;
  } else if (sim.gauntlet && sim.phase === "STRIKE") {
    instruction = "Run the sub up the channel at QUIET while the jam holds, then get within torpedo range of the fortress.";
  } else if (holdPhase && sim.holdNeeded > 0) {
    instruction = `${phase.hint} Progress ${Math.round((sim.hold / sim.holdNeeded) * 100)}%.`;
  }

  let ew: string | null = null;
  if (sim.gauntlet) {
    const node = sim.sites.find((s) => s.priority);
    if (node && node.suppressed > 0) ew = `JAM HOLDING ${Math.ceil(node.suppressed)}s`;
    else if (sim.ew.spent) ew = "JAM EXPIRED · PODS BURNED OUT";
    else ew = `EW PODS ${Math.round((sim.ew.charge / EW_CHARGE_NEEDED) * 100)}%`;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ol
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, phases.length)}, minmax(0, 1fr))` }}
        aria-label="Mission phases"
      >
        {phases.map((id, i) => (
          <li
            key={`${id}-${i}`}
            className={cn(
              "truncate rounded-sm border px-1 py-0.5 text-center text-[9px] font-bold tracking-wide",
              i === sim.phaseIndex
                ? "border-primary bg-primary/15 text-primary"
                : i < sim.phaseIndex
                  ? "border-border text-muted-foreground line-through"
                  : "border-border text-muted-foreground",
            )}
          >
            {i + 1} {PHASE_LIBRARY[id].name}
          </li>
        ))}
      </ol>

      <p
        role="status"
        className={cn(
          "min-h-8 text-[11px] leading-snug",
          notice ? "font-bold text-destructive" : "text-foreground",
        )}
      >
        {notice ?? instruction}
        {!notice && ew && <span className="ml-1 font-bold text-air">[{ew}]</span>}
      </p>

      {holdPhase && sim.holdNeeded > 0 && (
        <div className="rounded-sm border border-border bg-background p-1">
          <div className="flex items-center justify-between text-[9px] tracking-widest text-muted-foreground">
            <span>{sim.phase} PROGRESS</span>
            <span className="text-warning">
              {Math.round((sim.hold / sim.holdNeeded) * 100)}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full rounded-sm bg-muted">
            <div
              className="h-full rounded-sm bg-warning"
              style={{ width: `${Math.min(100, (sim.hold / sim.holdNeeded) * 100)}%` }}
            />
          </div>
        </div>
      )}

      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, sim.mission.domains.length)}, minmax(0, 1fr))` }}
        role="group"
        aria-label="Domain selector"
      >
        {DOMAIN_ORDER.filter((d) => sim.mission.domains.includes(d)).map((d) => {
          const spec = DOMAINS[d];
          const units = sim.units.filter((x) => x.domain === d && x.alive && !x.extracted);
          const battery = units.length ? Math.round(Math.min(...units.map((x) => x.battery))) : 0;
          const ammo = units.reduce((n, x) => n + x.ammo, 0);
          const on = d === domain && mode === "WAYPOINT";
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              onClick={() => props.onDomain(d)}
              className={cn(
                "min-w-0 rounded-sm border px-1 py-1 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                on ? DOMAIN_CLASS[d].on : "border-border bg-card hover:bg-accent",
              )}
            >
              <span className={cn("block truncate text-[11px] font-bold", DOMAIN_CLASS[d].text)}>
                {spec.label}
              </span>
              <span className="block truncate text-[9px] text-muted-foreground">
                {units.length === 0
                  ? c.pool[d] === 0
                    ? "OFFLINE"
                    : "NONE IN FIELD"
                  : `x${units.length} · ${battery}% · ${spec.weapon} ${ammo}`}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-1">
        <CmdButton onClick={props.onClear} disabled={!planning}>
          CLEAR WAYPOINTS
        </CmdButton>
        <CmdButton
          onClick={props.onToggleQuiet}
          disabled={!planning || !hasSub}
          aria-label={`Sub speed: ${sim.subQuiet ? "quiet" : "flank"}`}
          className={sim.subQuiet ? "text-sub" : "text-warning"}
        >
          SUB: {sim.subQuiet ? "QUIET" : "FLANK"}
        </CmdButton>
        <CmdButton onClick={props.onSpeed} aria-label={`Simulation speed ${speed}x`}>
          SPEED {speed}x
        </CmdButton>
      </div>

      <div className="grid grid-cols-2 gap-1">
        <CmdButton
          variant={mode === "FIGHTER" ? "warning" : "outline"}
          aria-pressed={mode === "FIGHTER"}
          disabled={!planning || !supportOpen || c.sorties <= 0}
          onClick={() => props.onMode(mode === "FIGHTER" ? "WAYPOINT" : "FIGHTER")}
        >
          CALL FIGHTER SORTIE ({c.sorties})
        </CmdButton>
        <CmdButton
          variant={mode === "DESTROYER" ? "warning" : "outline"}
          aria-pressed={mode === "DESTROYER"}
          disabled={!planning || !supportOpen || c.destroyers <= 0}
          onClick={() => props.onMode(mode === "DESTROYER" ? "WAYPOINT" : "DESTROYER")}
        >
          CALL DESTROYER STRIKE ({c.destroyers})
        </CmdButton>
      </div>

      <CmdButton
        variant="primary"
        className="py-2.5 text-sm tracking-[0.2em]"
        disabled={!planning}
        onClick={props.onExecute}
      >
        {sim.running ? "EXECUTING…" : "EXECUTE PHASE"}
      </CmdButton>
    </div>
  );
}
