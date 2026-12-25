import { CmdButton } from "@/components/CmdButton";
import { DOMAINS, DOMAIN_ORDER, PHASE_LIBRARY, STARTING_STANDING } from "@/data/campaignData";
import { MISSION_COUNT } from "@/data/missions";
import type { MissionOutcome } from "@/engine/simulation";
import { cn } from "@/lib/utils";
import type { Faction, MissionSim, PhaseReport } from "@/types/game";

interface Props {
  faction: Faction;
  sim: MissionSim;
  report: PhaseReport;
  outcome: MissionOutcome | null;
  onContinue: () => void;
  onReset: () => void;
}

const OUTCOME_TEXT: Record<MissionOutcome, { title: string; body: string }> = {
  NEXT_MISSION: { title: "MISSION ACCOMPLISHED", body: "Command has your next tasking." },
  RETRY: {
    title: "MISSION FAILED",
    body: "The mission must be re-flown with what you have left. The enemy will be ready.",
  },
  VICTORY: {
    title: "CAMPAIGN WON",
    body: "The final operation is complete. Few commanders ever see this screen.",
  },
  DEFEAT: {
    title: "CAMPAIGN LOST",
    body: "You no longer have the assets or the standing to continue. You are relieved of command.",
  },
};

export function DebriefScreen({ faction, sim, report, outcome, onContinue, onReset }: Props) {
  const c = sim.campaign;
  const good = outcome ? outcome === "NEXT_MISSION" || outcome === "VICTORY" : report.success;
  const phases = sim.mission.phases;
  const next = phases[report.phaseIndex + 1];
  const ended = outcome === "VICTORY" || outcome === "DEFEAT";
  const continueLabel =
    outcome === null
      ? `ADVANCE TO PHASE ${report.phaseIndex + 2}/${phases.length}: ${next ? PHASE_LIBRARY[next].name : ""}`
      : outcome === "NEXT_MISSION"
        ? "NEXT MISSION BRIEFING"
        : outcome === "RETRY"
          ? "RETRY MISSION"
          : "NEW CAMPAIGN";

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-5">
          <p className="text-[10px] tracking-[0.3em] text-muted-foreground">
            {faction.name} · MISSION {sim.mission.index + 1}/{MISSION_COUNT} · PHASE{" "}
            {report.phaseIndex + 1}/{phases.length} {report.phase} DEBRIEF
          </p>
          <h1
            className={cn(
              "mt-2 text-3xl leading-tight font-extrabold",
              good ? "text-primary" : "text-destructive",
            )}
          >
            {report.headline}
          </h1>
          <ul className="mt-3 space-y-1 text-sm text-foreground">
            {report.lines.map((l) => (
              <li key={l}>› {l}</li>
            ))}
          </ul>

          {outcome && (
            <section
              className={cn(
                "mt-4 rounded-sm border p-3",
                good ? "border-primary/60 bg-primary/10" : "border-destructive/60 bg-destructive/10",
              )}
            >
              <h2 className={cn("text-sm font-extrabold tracking-widest", good ? "text-primary" : "text-destructive")}>
                {OUTCOME_TEXT[outcome].title}
              </h2>
              <p className="mt-1 text-xs text-foreground">{OUTCOME_TEXT[outcome].body}</p>
            </section>
          )}

          <section className="mt-5">
            <h2 className="text-[10px] tracking-widest text-muted-foreground">UNITS IN THIS MISSION</h2>
            <div className="mt-2 overflow-hidden rounded-sm border border-border">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-card text-[9px] tracking-widest text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1 font-normal">UNIT</th>
                    <th className="px-2 py-1 font-normal">STATUS</th>
                    <th className="px-2 py-1 font-normal">BATTERY</th>
                    <th className="px-2 py-1 font-normal">WEAPONS</th>
                  </tr>
                </thead>
                <tbody>
                  {sim.units.map((u) => (
                    <tr key={u.id} className="border-t border-border">
                      <td className="px-2 py-1 font-bold" style={{ color: DOMAINS[u.domain].color }}>
                        {u.callsign}
                      </td>
                      <td
                        className={cn(
                          "px-2 py-1 font-bold",
                          !u.alive ? "text-destructive" : u.extracted ? "text-primary" : "text-foreground",
                        )}
                      >
                        {!u.alive ? "LOST" : u.extracted ? "EXTRACTED" : "SURVIVING"}
                      </td>
                      <td className="px-2 py-1">{u.alive ? `${Math.round(u.battery)}%` : "—"}</td>
                      <td className="px-2 py-1">
                        {u.alive ? `${DOMAINS[u.domain].weapon} ${u.ammo}/${u.maxAmmo}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-5">
            <h2 className="text-[10px] tracking-widest text-muted-foreground">
              CAMPAIGN POOL (LOSSES ARE PERMANENT)
            </h2>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DOMAIN_ORDER.map((d) => (
                <div key={d} className="rounded-sm border border-border bg-card p-2">
                  <dt className="truncate text-[9px] tracking-widest text-muted-foreground">
                    {DOMAINS[d].label}
                  </dt>
                  <dd className="text-lg font-extrabold">
                    {c.pool[d] === 0 ? <span className="text-destructive">OFFLINE</span> : c.pool[d]}
                  </dd>
                  <dd className="text-[10px] text-muted-foreground">
                    lost this phase {report.lost[d]} · this mission {sim.missionLost[d]} · campaign{" "}
                    {c.lostTotal[d]}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="mt-5">
            <h2 className="text-[10px] tracking-widest text-muted-foreground">MANNED SUPPORT</h2>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-sm border border-border bg-card p-2">
                <dt className="text-[9px] tracking-widest text-muted-foreground">FIGHTER SORTIES</dt>
                <dd>
                  spent {sim.missionSpent.sorties} · <b>{c.sorties} left</b>
                </dd>
              </div>
              <div className="rounded-sm border border-border bg-card p-2">
                <dt className="text-[9px] tracking-widest text-muted-foreground">DESTROYER STRIKES</dt>
                <dd>
                  spent {sim.missionSpent.destroyers} · <b>{c.destroyers} left</b>
                </dd>
              </div>
              <div className="rounded-sm border border-border bg-card p-2">
                <dt className="text-[9px] tracking-widest text-muted-foreground">COMMAND STANDING</dt>
                <dd>
                  <b>
                    {c.standing}/{STARTING_STANDING}
                  </b>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
      <div className="border-t border-border bg-card p-3">
        <div className="mx-auto flex max-w-3xl gap-2">
          {!ended && (
            <CmdButton variant="ghost" onClick={onReset}>
              QUIT
            </CmdButton>
          )}
          <CmdButton
            variant={good || ended ? "primary" : "warning"}
            className="flex-1 py-3 text-xs tracking-[0.15em] sm:text-sm"
            onClick={ended ? onReset : onContinue}
          >
            {continueLabel}
          </CmdButton>
        </div>
      </div>
    </main>
  );
}
