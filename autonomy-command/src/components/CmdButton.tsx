import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "outline" | "danger" | "warning" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "border-primary bg-primary text-primary-foreground hover:bg-primary/85",
  outline: "border-border bg-card text-foreground hover:bg-accent",
  danger: "border-destructive/70 bg-destructive/10 text-destructive hover:bg-destructive/20",
  warning: "border-warning/70 bg-warning/10 text-warning hover:bg-warning/20",
  ghost: "border-transparent bg-transparent text-muted-foreground hover:text-foreground",
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function CmdButton({ variant = "outline", className, type, ...rest }: Props) {
  return (
    <button
      type={type ?? "button"}
      className={cn(
        "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-sm border px-2 py-1.5 text-[11px] font-bold uppercase leading-tight tracking-wider transition-colors select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-40",
        VARIANTS[variant],
        className,
      )}
      {...rest}
    />
  );
}
