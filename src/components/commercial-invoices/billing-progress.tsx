import { Check } from "lucide-react";
import { nextBillingHint, type BillingProgressStep } from "@/lib/commercial-billing";
import { cn } from "@/lib/utils";

export function BillingProgress({ steps }: { steps: BillingProgressStep[] }) {
  const hint = nextBillingHint(steps);
  const doneCount = steps.filter((step) => step.done).length;

  return (
    <section
      className="rounded-xl border border-border bg-card p-4 shadow-sm"
      aria-label="Avance de la facturación por seriales"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-card-foreground">
          Facturación por seriales
        </h3>
        <p className="text-xs text-muted">
          {doneCount} de {steps.length}
        </p>
      </div>
      <ol className="mt-3 flex flex-wrap gap-2">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
              step.done
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border bg-background text-muted",
            )}
          >
            <span
              className={cn(
                "flex size-4 items-center justify-center rounded-full text-[10px]",
                step.done ? "bg-emerald-600 text-white" : "bg-foreground/10 text-muted",
              )}
              aria-hidden
            >
              {step.done ? <Check className="size-3" /> : index + 1}
            </span>
            {step.label}
          </li>
        ))}
      </ol>
      {hint ? <p className="mt-3 text-sm text-muted">{hint}</p> : null}
    </section>
  );
}
