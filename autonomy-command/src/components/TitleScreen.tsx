import { Volume2, VolumeX } from "lucide-react";
import { CmdButton } from "@/components/CmdButton";

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onStart: () => void;
  onTutorial: () => void;
}

export function TitleScreen({ muted, onToggleMute, onStart, onTutorial }: Props) {
  return (
    <main className="relative flex h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 size-[150vmin] -translate-x-1/2 -translate-y-1/2 opacity-60"
      >
        <div className="radar-rings absolute inset-0 rounded-full" />
        <div className="radar-sweep absolute inset-0 rounded-full" />
      </div>
      <div className="relative flex max-w-xl flex-col items-center">
        <p className="text-[11px] tracking-[0.35em] text-primary">
          <span className="blink mr-2 inline-block size-2 rounded-full bg-primary align-middle" />
          JOINT AUTONOMOUS OPERATIONS
        </p>
        <h1 className="mt-5 text-5xl leading-none font-extrabold tracking-tight text-foreground sm:text-7xl">
          AUTONOMY
          <br />
          <span className="text-primary">COMMAND</span>
        </h1>
        <p className="mt-5 text-sm text-muted-foreground sm:text-base">
          Drones, subs, rovers and troops. Every mission has its own phases and its own final goal.
          Every machine and every soldier you lose is gone for the rest of the war.
        </p>
        <CmdButton
          variant="primary"
          className="mt-9 px-8 py-4 text-sm tracking-[0.2em]"
          onClick={onStart}
        >
          START CAMPAIGN
        </CmdButton>
        <CmdButton variant="outline" className="mt-3 px-6 py-2.5" onClick={onTutorial}>
          HOW TO PLAY
        </CmdButton>
        <CmdButton variant="ghost" className="mt-4" onClick={onToggleMute} aria-pressed={muted}>
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          {muted ? "AUDIO OFF" : "AUDIO ON"}
        </CmdButton>
      </div>
      <p className="absolute bottom-4 text-[10px] tracking-widest text-muted-foreground">
        6 FACTIONS · 5 MISSIONS EACH · 30 UNIQUE MAPS · NO REINFORCEMENTS
      </p>
    </main>
  );
}
