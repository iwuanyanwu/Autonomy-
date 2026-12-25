import { FACTIONS, SITE_LABELS } from "@/data/campaignData";
import { cn } from "@/lib/utils";
import type { Faction, FactionId } from "@/types/game";

interface Props {
  onSelect: (id: FactionId) => void;
  onBack: () => void;
}

const DIFFICULTY_CLASS: Record<string, string> = {
  STANDARD: "border-primary/60 text-primary",
  HARD: "border-warning/70 text-warning",
  EXTREME: "border-destructive/80 text-destructive",
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[9px] tracking-widest text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-bold text-foreground">{value}</dd>
    </div>
  );
}

function FactionCard({ f, onSelect }: { f: Faction; onSelect: (id: FactionId) => void }) {
  const total = f.pool.AIR + f.pool.WATER + f.pool.LAND + f.pool.TROOPS;
  return (
    <button
      type="button"
      onClick={() => onSelect(f.id)}
      aria-label={`Command ${f.name}`}
      className="group flex flex-col rounded-sm border border-border bg-card p-4 text-left transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <h2 className="text-2xl leading-none font-extrabold text-foreground">{f.name}</h2>
          <p className="mt-1 truncate text-[10px] tracking-widest text-muted-foreground">
            {f.fullName}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-sm border px-1.5 py-0.5 text-[10px] font-bold tracking-widest",
            DIFFICULTY_CLASS[f.difficulty] ?? "border-border text-foreground",
          )}
        >
          {f.difficulty}
        </span>
      </div>
      <p className="mt-3 text-[10px] tracking-widest text-muted-foreground">DOCTRINE</p>
      <p className="text-xs font-bold text-primary">{f.doctrine}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{f.note}</p>
      <dl className="mt-3 grid grid-cols-4 gap-2 border-t border-border pt-3">
        <Stat label="DRONES" value={String(f.pool.AIR)} />
        <Stat label="SUBS" value={String(f.pool.WATER)} />
        <Stat label="ROVERS" value={String(f.pool.LAND)} />
        <Stat label="TROOPS" value={String(f.pool.TROOPS)} />
      </dl>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="POOL TOTAL" value={String(total)} />
        <Stat label="FIGHTER SORTIES" value={String(f.sorties)} />
        <Stat label="DESTROYER STRIKES" value={String(f.destroyers)} />
      </dl>
      <p className="mt-3 text-[10px] text-muted-foreground">
        GAUNTLET EW PRIORITY: <span className="text-warning">{SITE_LABELS[f.ewPriority]}</span>
      </p>
      <span className="mt-3 text-[11px] font-bold tracking-widest text-muted-foreground group-hover:text-primary">
        TAKE COMMAND →
      </span>
    </button>
  );
}

export function FactionSelect({ onSelect, onBack }: Props) {
  return (
    <main className="h-dvh overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <button
          type="button"
          onClick={onBack}
          className="text-[11px] tracking-widest text-muted-foreground hover:text-foreground"
        >
          ← TITLE
        </button>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          SELECT YOUR FACTION
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Your starting pool is all you get for five missions. Every faction fights its own five
          missions, on its own five maps, with its own final objective. Fighter sorties and destroyer
          strikes are never replenished.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FACTIONS.map((f) => (
            <FactionCard key={f.id} f={f} onSelect={onSelect} />
          ))}
        </div>
      </div>
    </main>
  );
}
