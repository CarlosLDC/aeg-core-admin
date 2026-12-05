import { ClipboardCheck } from "lucide-react";
import {
  BILLING_STRATEGY_LABELS,
  COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS,
  COMMERCIAL_INVOICE_MODALITY_LABELS,
  ORDER_STAGE_LABELS,
  ORDER_STAGE_OWNER,
} from "@/lib/commercial-invoice-form";
import { cn } from "@/lib/utils";
import type {
  BillingStrategy,
  CommercialInvoiceCollectionStatus,
  CommercialInvoiceModality,
  OrderOperationalStage,
} from "@/types/commercial-invoice";

const MODALITY_STYLES: Record<CommercialInvoiceModality, string> = {
  VENTA:
    "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200",
  CONSIGNACION:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
  DONACION_REGALO:
    "border-violet-500/30 bg-violet-500/10 text-violet-800 dark:text-violet-200",
  PRESTAMO:
    "border-indigo-500/30 bg-indigo-500/10 text-indigo-800 dark:text-indigo-200",
  MUESTRA_SENIAT:
    "border-teal-500/30 bg-teal-500/10 text-teal-800 dark:text-teal-200",
};

const COLLECTION_STATUS_STYLES: Record<
  CommercialInvoiceCollectionStatus,
  string
> = {
  PAGADO:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
  PAGO_PARCIAL:
    "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200",
  DEBE_IVA:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
  PENDIENTE_PAGO:
    "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200",
  POR_FACTURAR:
    "border-orange-500/30 bg-orange-500/10 text-orange-800 dark:text-orange-200",
  SIN_CARGO:
    "border-border bg-foreground/5 text-muted",
};

const STAGE_STYLES: Record<OrderOperationalStage, string> = {
  BORRADOR:
    "border-border bg-foreground/5 text-muted",
  ESPERANDO_PAGO_MINIMO:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
  LISTA_DESPACHO:
    "border-violet-500/35 bg-violet-500/12 text-violet-800 dark:text-violet-200",
  EN_COBRANZA:
    "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200",
  POR_NUMERAR:
    "border-orange-500/35 bg-orange-500/10 text-orange-800 dark:text-orange-200",
  COMPLETADA:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
};

export function OrderOperationalStageBadge({
  stage,
  showOwner = false,
}: {
  stage: OrderOperationalStage;
  showOwner?: boolean;
}) {
  const owner = ORDER_STAGE_OWNER[stage];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
          STAGE_STYLES[stage] ?? STAGE_STYLES.BORRADOR,
        )}
      >
        {ORDER_STAGE_LABELS[stage] ?? stage}
      </span>
      {showOwner && owner ? (
        <span
          className={cn(
            "inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
            owner === "Soporte"
              ? "bg-violet-500/10 text-violet-700 dark:text-violet-300"
              : "bg-foreground/[0.06] text-muted",
          )}
        >
          {owner}
        </span>
      ) : null}
    </span>
  );
}

export function BillingStrategyBadge({
  strategy,
}: {
  strategy: BillingStrategy;
}) {
  return (
    <span className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-border bg-foreground/[0.04] px-2.5 py-0.5 text-xs font-medium text-card-foreground">
      {BILLING_STRATEGY_LABELS[strategy] ?? strategy}
    </span>
  );
}

export function CommercialInvoiceModalityBadge({
  modality,
}: {
  modality: CommercialInvoiceModality;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        MODALITY_STYLES[modality] ?? "border-border bg-foreground/5 text-muted",
      )}
    >
      {COMMERCIAL_INVOICE_MODALITY_LABELS[modality] ?? modality}
    </span>
  );
}

export function CommercialInvoiceCollectionStatusBadge({
  status,
}: {
  status: CommercialInvoiceCollectionStatus;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        COLLECTION_STATUS_STYLES[status] ?? COLLECTION_STATUS_STYLES.SIN_CARGO,
      )}
    >
      {COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[status] ?? status}
    </span>
  );
}

/** Badge de estatus de completitud ("Completada" / "No completada") para órdenes comerciales. */
export function CommercialInvoiceCompletionBadge({
  completed,
}: {
  completed: boolean;
}) {
  return (
    <span
      title={
        completed
          ? "La orden tiene sus datos principales completos."
          : "Faltan datos por completar en esta orden."
      }
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-help",
        completed
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
          : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
      )}
    >
      {completed ? "Completada" : "No completada"}
    </span>
  );
}

type CommercialInvoiceCompleteActionButtonProps = {
  onClick: () => void;
  size?: "sm" | "md";
  className?: string;
};

export function CommercialInvoiceCompleteActionButton({
  onClick,
  size = "sm",
  className,
}: CommercialInvoiceCompleteActionButtonProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title="Completar datos faltantes de la orden"
      aria-label="Completar orden"
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap cursor-pointer items-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 border-accent/35 bg-accent/10 text-accent hover:bg-accent/20 dark:border-accent/40 dark:bg-accent/15 dark:text-blue-300 dark:hover:bg-accent/25",
        size === "sm"
          ? "gap-1 rounded-md border px-2 py-0.5 text-xs"
          : "gap-2 rounded-lg border px-3 py-2 text-sm",
        className,
      )}
    >
      {size === "md" ? (
        <>
          <ClipboardCheck className="size-4 shrink-0" aria-hidden />
          Completar orden
        </>
      ) : (
        <>
          Completar
          <ClipboardCheck className="size-3 shrink-0 opacity-80" aria-hidden />
        </>
      )}
    </button>
  );
}
