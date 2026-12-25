import { CmdButton } from "@/components/CmdButton";
import { DOMAINS, DOMAIN_ORDER, PHASE_LIBRARY } from "@/data/campaignData";
import { cn } from "@/lib/utils";
import type { PhaseId } from "@/types/game";

interface Props {
  onBack: () => void;
  onStart: () => void;
}

const PHASE_ORDER: PhaseId[] = [
  "RECON",
  "SEAD",
  "STRIKE",
  "ASSAULT",
  "CAPTURE",
  "HOLD",
  "BLOCKADE",
  "DEFEND",
  "RESUPPLY",
  "EXTRACT",
];

const TERRAIN_RULE: Record<string, string> = {
  AIR: "Goes anywhere. Fastest sensor. Shot at by SAM radars.",
  WATER: "Water only. Silent at QUIET, audible at FLANK. Hunted by sonar nets.",
  LAND: "Land only. The workhorse for ground objectives. Hunted by shore batteries and artillery.",
  TROOPS: "Land only, slow and quiet. Enemy guns only spot them at 60% of normal range. Best unit for CAPTURE and HOLD.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="text-[10px] tracking-[0.25em] text-muted-foreground">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

function Card({ children, accent }: { children: React.ReactNode; accent?: string }) {
  return (
    <div className={cn("rounded-sm border-l-2 border-border bg-card p-3", accent)}>{children}</div>
  );
}

export function TutorialScreen({ onBack, onStart }: Props) {
  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-5">
          <button
            type="button"
            onClick={onBack}
            className="text-[11px] tracking-widest text-muted-foreground hover:text-foreground"
          >
            ← TITLE
          </button>
          <p className="mt-3 text-[10px] tracking-[0.3em] text-primary">FIELD MANUAL · REV 4</p>
          <h1 className="mt-2 text-3xl leading-tight font-extrabold">HOW TO PLAY</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            You command autonomous machines and a small special-forces team. You plan on the map,
            then execute one phase at a time. You cannot skip a phase, and you cannot get losses back.
          </p>

          <Section title="1 · PLOT, THEN EXECUTE">
            <Card accent="border-primary">
              <p className="text-sm">
                <b>Tap the map</b> to add waypoints for the selected unit type. Press{" "}
                <b>EXECUTE PHASE</b> to run the plan. Units move, fight and die on their own — you
                only choose where they go and when the phase starts.
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Up to 8 waypoints per unit type. <b>CLEAR WAYPOINTS</b> wipes the route. Pressing
                EXECUTE with nothing plotted makes the force hold position.
              </p>
            </Card>
          </Section>

          <Section title="2 · THE PHASES">
            <p className="text-[11px] text-muted-foreground">
              Every mission declares its own ordered phase list. These are the phases you will meet:
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {PHASE_ORDER.map((id) => {
                const p = PHASE_LIBRARY[id];
                return (
                  <div key={id} className="rounded-sm border border-border bg-card p-2">
                    <p className="text-xs font-bold text-primary">{p.name}</p>
                    <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                      {p.objective}
                    </p>
                  </div>
                );
              })}
            </div>
            <Card accent="border-warning">
              <p className="text-[11px]">
                <b>Not every mission ends in extraction.</b> Some end by capturing a port, holding
                a corridor, blockading a strait or defending a position. Read the briefing — the
                final phase is the mission's actual goal.
              </p>
            </Card>
          </Section>

          <Section title="3 · YOUR UNITS AND THEIR TERRAIN">
            <div className="grid gap-1.5 sm:grid-cols-2">
              {DOMAIN_ORDER.map((d) => {
                const spec = DOMAINS[d];
                return (
                  <div key={d} className="rounded-sm border border-border bg-card p-2">
                    <p className="text-xs font-bold" style={{ color: spec.color }}>
                      {spec.label}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {spec.weapon} · range {spec.weaponRange} · sensor {spec.sensor}
                    </p>
                    <p className="mt-1 text-[10px] leading-snug text-foreground">
                      {TERRAIN_RULE[d]}
                    </p>
                  </div>
                );
              })}
            </div>
            <Card>
              <p className="text-[11px]">
                The map enforces terrain. A sub cannot be routed over land and a rover cannot be
                routed over water — you will get a <b>DOMAIN LOCK</b> warning. Drones ignore terrain
                entirely. Only the unit types a mission fields appear in the selector.
              </p>
            </Card>
          </Section>

          <Section title="4 · RIDGES, RADAR AND DETECTION">
            <Card accent="border-destructive">
              <p className="text-[11px]">
                Hatched <b>RIDGE</b> areas block radar and gun line of sight. Radars sweep a narrow
                beam — if you are not in the beam and not behind a ridge, you are not seen. Park a
                drone inside a radar bubble and it will be tracked and shot down. That loss is
                permanent.
              </p>
            </Card>
          </Section>

          <Section title="5 · CALL-INS, RESUPPLY AND EXTRACTION">
            <Card accent="border-warning">
              <p className="text-[11px]">
                <b>Fighter sorties</b> and <b>destroyer strikes</b> are released only during SEAD,
                STRIKE and ASSAULT. Select the call-in, tap the target, then execute. They are
                limited for the whole campaign and never come back.
              </p>
            </Card>
            <Card>
              <p className="text-[11px]">
                Batteries drain as units move and idle. At 0% the unit is lost. Route survivors into
                the amber <b>SUPPLY</b> corridor or back to the green <b>BASE</b> to reload and
                recharge.
              </p>
            </Card>
            <Card>
              <p className="text-[11px]">
                In an <b>EXTRACT</b> phase, get units inside the green dashed box before the timer
                runs out. Anything left outside is destroyed when the window closes.
              </p>
            </Card>
          </Section>

          <Section title="6 · THE GAUNTLET">
            <Card accent="border-destructive">
              <p className="text-[11px]">
                Some missions are channel gauntlets. Three things must all hold: jam the priority
                node with drones in SEAD, run the sub through the channel at <b>QUIET</b> speed
                while the jam lasts, and finish before the timing window closes. Only a torpedo
                reaches the fortress.
              </p>
            </Card>
          </Section>

          <Section title="7 · THE CAMPAIGN">
            <Card>
              <p className="text-[11px]">
                Losses carry across all five missions. Fighter sorties, destroyer strikes and
                command standing never replenish. Rejecting an order costs standing; at zero you are
                relieved. If you lose the units a mission requires, the campaign is over.
              </p>
            </Card>
          </Section>
        </div>
      </div>
      <div className="border-t border-border bg-card p-3">
        <div className="mx-auto flex max-w-3xl gap-2">
          <CmdButton variant="ghost" onClick={onBack}>
            BACK
          </CmdButton>
          <CmdButton
            variant="primary"
            className="flex-1 py-3 text-sm tracking-[0.2em]"
            onClick={onStart}
          >
            TAKE COMMAND
          </CmdButton>
        </div>
      </div>
    </main>
  );
}
