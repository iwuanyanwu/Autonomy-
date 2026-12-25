import { useState } from "react";
import { CmdButton } from "@/components/CmdButton";
import {
  CHOICES,
  DOMAINS,
  PHASE_LIBRARY,
  STARTING_STANDING,
  TYPE_LABELS,
  gauntletOrders,
} from "@/data/campaignData";
import { MISSION_COUNT, getMission } from "@/data/missions";
import { cn } from "@/lib/utils";
import type { CampaignState, ChoiceId, Faction } from "@/types/game";

interface Props {
  faction: Faction;
  campaign: CampaignState;
  onLaunch: (choice: ChoiceId) => void;
  onReset: () => void;
}

export function BriefingScreen({ faction, campaign, onLaunch, onReset }: Props) {
  const [choice, setChoice] = useState<ChoiceId>("ACCEPT");
  const mission = getMission(campaign.factionId, campaign.missionIndex);
  const briefing = mission.briefing;

  const blocked = (id: ChoiceId): string | null => {
    if (id === "AIR_SUPPORT" && campaign.sorties <= 0) return "No fighter sorties left.";
    if (id === "REJECT" && campaign.standing <= 1) {
      return "Command will relieve you if you refuse again.";
    }
    return null;
  };

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-5">
          <p className="text-[10px] tracking-[0.3em] text-destructive">
            <span className="blink mr-2 inline-block size-2 rounded-full bg-destructive align-middle" />
            SECURE LINK · {faction.name} · MISSION {mission.index + 1}/{MISSION_COUNT} ·{" "}
            {TYPE_LABELS[mission.type]}
          </p>
          <h1 className="mt-2 text-2xl leading-tight font-extrabold sm:text-3xl">
            {briefing.title}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            THEATER: <span className="text-foreground">{briefing.theater}</span> · OBJECTIVE:{" "}
            <span className="text-warning">{mission.objectiveLabel}</span>
          </p>

          {campaign.attempts > 0 && (
            <p className="mt-3 rounded-sm border border-warning/60 bg-warning/10 p-2 text-[11px] text-warning">
              ATTEMPT {campaign.attempts + 1}. The enemy remembers the last raid: radar coverage is
              wider and mobile batteries may have moved.
            </p>
          )}

          <section className="mt-4 space-y-2">
            {briefing.lines.map((line, i) => (
              <div
                key={i}
                className={cn(
                  "rounded-sm border-l-2 bg-card p-3",
                  line.speaker === "COMMAND" ? "border-primary" : "border-warning",
                )}
              >
                <p
                  className={cn(
                    "text-[10px] font-bold tracking-widest",
                    line.speaker === "COMMAND" ? "text-primary" : "text-warning",
                  )}
                >
                  {line.speaker === "COMMAND" ? faction.command : faction.staff}
                </p>
                <p className="mt-1 text-sm text-foreground">“{line.text}”</p>
              </div>
            ))}
          </section>

          <section className="mt-5">
            <h2 className="text-[10px] tracking-widest text-muted-foreground">
              THIS MISSION'S PHASES, IN ORDER. NONE CAN BE SKIPPED.
            </h2>
            <ol className="mt-2 grid gap-1.5 sm:grid-cols-3">
              {mission.phases.map((id, i) => {
                const p = PHASE_LIBRARY[id];
                const last = i === mission.phases.length - 1;
                return (
                  <li
                    key={`${id}-${i}`}
                    className={cn(
                      "rounded-sm border bg-card p-2",
                      last ? "border-primary/70" : "border-border",
                    )}
                  >
                    <p className={cn("text-xs font-bold", last ? "text-primary" : "text-foreground")}>
                      {i + 1}. {p.name}
                      {last && <span className="ml-1 text-[9px] tracking-widest">· FINAL GOAL</span>}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                      {p.objective}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="mt-4">
            <h2 className="text-[10px] tracking-widest text-muted-foreground">UNITS FIELDED</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {mission.domains.map((d) => (
                <span
                  key={d}
                  className="rounded-sm border border-border bg-card px-2 py-1 text-[10px] font-bold"
                  style={{ color: DOMAINS[d].color }}
                >
                  {DOMAINS[d].label}
                </span>
              ))}
            </div>
          </section>

          {mission.gauntlet && (
            <section className="mt-5 rounded-sm border border-destructive/60 bg-destructive/10 p-3">
              <h2 className="text-[11px] font-bold tracking-widest text-destructive">
                GAUNTLET ORDERS: ALL THREE MUST HOLD
              </h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs text-foreground">
                {gauntletOrders(faction.ewPriority).map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ol>
            </section>
          )}

          <section className="mt-5">
            <h2 className="text-[10px] tracking-widest text-muted-foreground">YOUR RESPONSE</h2>
            <div role="radiogroup" aria-label="Your response" className="mt-2 grid gap-2 sm:grid-cols-2">
              {CHOICES.map((c) => {
                const why = blocked(c.id);
                const selected = choice === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={why !== null}
                    onClick={() => setChoice(c.id)}
                    className={cn(
                      "rounded-sm border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-45",
                      selected ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-accent",
                    )}
                  >
                    <p className={cn("text-xs font-bold", selected ? "text-primary" : "text-foreground")}>
                      {selected ? "◉ " : "○ "}
                      {c.label}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{why ?? c.effect}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <dl className="mt-5 grid grid-cols-4 gap-2 text-center sm:grid-cols-7">
            {[
              ["DRONES", campaign.pool.AIR],
              ["SUBS", campaign.pool.WATER],
              ["ROVERS", campaign.pool.LAND],
              ["TROOPS", campaign.pool.TROOPS],
              ["SORTIES", campaign.sorties],
              ["DESTROYERS", campaign.destroyers],
              ["STANDING", `${campaign.standing}/${STARTING_STANDING}`],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-sm border border-border bg-card py-1.5">
                <dt className="text-[9px] tracking-widest text-muted-foreground">{label}</dt>
                <dd className="text-sm font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="border-t border-border bg-card p-3">
        <div className="mx-auto flex max-w-3xl gap-2">
          <CmdButton variant="ghost" onClick={onReset}>
            QUIT
          </CmdButton>
          <CmdButton
            variant="primary"
            className="flex-1 py-3 text-sm tracking-[0.2em]"
            onClick={() => onLaunch(choice)}
          >
            LAUNCH PLANNING
          </CmdButton>
        </div>
      </div>
    </main>
  );
}
