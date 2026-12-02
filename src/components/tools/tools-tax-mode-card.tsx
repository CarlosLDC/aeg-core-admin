"use client";

import { useCallback, useRef, useState } from "react";
import { Loader2, Percent, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ToolsActionButton, ToolsActionCard } from "@/components/tools/tools-ui";
import { useToolsTransport } from "@/modules/tools/transport/tools-transport-provider";
import { getToolsMqttErrorMessage } from "@/lib/tools-mqtt-api";
import { useToast } from "@/context/toast-provider";
import { cn } from "@/lib/utils";

const TAX_RATE_SPECS = [
  { code: "E", name: "Exento" },
  { code: "G", name: "General" },
  { code: "R", name: "Reducido" },
  { code: "A", name: "Adicional" },
  { code: "P", name: "Percibido" },
  { code: "IGTF", name: "IGTF" },
] as const;

export type TaxRateEntry = {
  code: string;
  label: string;
  percentText: string;
};

type TaxModeValue = "excluded" | "included";

type TaxModeOption = {
  value: TaxModeValue;
  included: boolean;
  title: string;
  badge?: string;
  description: string;
  activeBorderClass: string;
  activeDotClass: string;
};

const TAX_MODE_OPTIONS: readonly TaxModeOption[] = [
  {
    value: "excluded",
    included: false,
    title: "Excluido",
    badge: "Por defecto",
    description:
      "Precio base + IVA. La impresora calcula y suma el impuesto al monto enviado.",
    activeBorderClass:
      "border-sky-600/60 bg-sky-500/[0.08] ring-1 ring-sky-500/20 dark:border-sky-400/50",
    activeDotClass: "border-sky-600 bg-sky-600 dark:border-sky-400 dark:bg-sky-400",
  },
  {
    value: "included",
    included: true,
    title: "Incluido",
    description:
      "IVA ya incluido en el precio. La impresora desglosa el impuesto desde el total.",
    activeBorderClass:
      "border-teal-600/60 bg-teal-500/[0.08] ring-1 ring-teal-500/20 dark:border-teal-400/50",
    activeDotClass:
      "border-teal-600 bg-teal-600 dark:border-teal-400 dark:bg-teal-400",
  },
];

export function parseTaxRateEntries(rates: readonly number[]): TaxRateEntry[] {
  const entries: TaxRateEntry[] = [];
  for (let i = 0; i < rates.length; i += 1) {
    const raw = rates[i];
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      continue;
    }
    // Slot 4 (percibido) and trailing slots are commonly 0 when unused; keep E (index 0) and non-zero rates.
    if (i >= 4 && raw === 0) {
      continue;
    }
    const spec = TAX_RATE_SPECS[i];
    const code = spec?.code ?? `T${i + 1}`;
    const label = spec
      ? spec.name === spec.code
        ? spec.name
        : `${spec.name} (${spec.code})`
      : `Tasa ${i + 1}`;
    const percent = Number((raw / 100).toFixed(2));
    entries.push({ code, label, percentText: `${percent}%` });
  }
  return entries;
}

export function formatTaxRatesSummary(rates: readonly number[]): string | null {
  const entries = parseTaxRateEntries(rates);
  return entries.length > 0
    ? entries.map((entry) => `${entry.code} ${entry.percentText}`).join(" · ")
    : null;
}

type ToolsTaxModeCardProps = {
  disabled?: boolean;
};

export function ToolsTaxModeCard({ disabled = false }: ToolsTaxModeCardProps) {
  const transport = useToolsTransport();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [currentIncluded, setCurrentIncluded] = useState<boolean | null>(null);
  const [draftIncluded, setDraftIncluded] = useState<boolean | null>(null);
  const [rates, setRates] = useState<number[]>([]);
  const requestIdRef = useRef(0);

  const loadTaxMode = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setReading(true);
    setReadError(null);
    try {
      const result = await transport.readTaxMode();
      if (requestId !== requestIdRef.current) {
        return;
      }
      if (!result.success || typeof result.taxIncluded !== "boolean") {
        setReadError(
          result.message ?? "No se pudo consultar el modo de impuesto.",
        );
        return;
      }
      setCurrentIncluded(result.taxIncluded);
      setDraftIncluded(result.taxIncluded);
      setRates(Array.isArray(result.rates) ? result.rates : []);
    } catch (err) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setReadError(getToolsMqttErrorMessage(err));
    } finally {
      if (requestId === requestIdRef.current) {
        setReading(false);
      }
    }
  }, [transport]);

  const handleOpen = () => {
    setOpen(true);
    setCurrentIncluded(null);
    setDraftIncluded(null);
    setRates([]);
    setReadError(null);
    void loadTaxMode();
  };

  const handleClose = () => {
    if (saving) return;
    requestIdRef.current += 1;
    setOpen(false);
    setReading(false);
  };

  const handleSave = async () => {
    if (draftIncluded == null || draftIncluded === currentIncluded) {
      return;
    }
    setSaving(true);
    try {
      const result = await transport.writeTaxMode(draftIncluded);
      if (result.success) {
        setCurrentIncluded(draftIncluded);
        toast.success(
          result.message ??
            (draftIncluded
              ? "Impuesto incluido activado."
              : "Impuesto excluido activado."),
        );
        setOpen(false);
      } else {
        toast.error(
          result.message ?? "No se pudo configurar el modo de impuesto.",
        );
      }
    } catch (err) {
      toast.error(getToolsMqttErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const hasChange =
    currentIncluded != null &&
    draftIncluded != null &&
    draftIncluded !== currentIncluded;
  const rateEntries = parseTaxRateEntries(rates);

  return (
    <>
      <ToolsActionCard
        icon={Percent}
        tone="sky"
        title="Modo de impuesto"
        description="Configura si los precios se envían con IVA incluido o excluido."
        disabled={disabled}
        onClick={handleOpen}
      />

      <ConfirmDialog
        open={open}
        title="Modo de impuesto"
        confirmLabel="Guardar"
        cancelLabel={hasChange ? "Cancelar" : "Cerrar"}
        loading={saving}
        confirmDisabled={reading || readError != null || !hasChange}
        onConfirm={() => void handleSave()}
        onCancel={handleClose}
        content={
          reading ? (
            <div className="flex items-center gap-2.5 py-3 text-sm text-card-foreground/80">
              <Loader2 className="size-4 animate-spin text-accent" aria-hidden />
              Consultando configuración actual…
            </div>
          ) : readError ? (
            <div className="space-y-3 rounded-lg border border-rose-500/30 bg-rose-500/[0.06] p-3">
              <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
                {readError}
              </p>
              <ToolsActionButton onClick={() => void loadTaxMode()}>
                <RefreshCw className="size-4" aria-hidden />
                Reintentar
              </ToolsActionButton>
            </div>
          ) : draftIncluded != null ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-card-foreground/80">
                Elige cómo interpreta la impresora los precios recibidos al emitir
                documentos fiscales.
              </p>

              <div
                role="radiogroup"
                aria-label="Modo de cálculo de impuesto"
                className="space-y-2.5"
              >
                {TAX_MODE_OPTIONS.map((option) => {
                  const selected = draftIncluded === option.included;
                  const isCurrent = currentIncluded === option.included;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={saving}
                      onClick={() => setDraftIncluded(option.included)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                        "disabled:cursor-not-allowed disabled:opacity-60",
                        selected
                          ? option.activeBorderClass
                          : "border-border bg-background/60 hover:border-foreground/20 hover:bg-foreground/[0.02]",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                          selected
                            ? option.activeDotClass
                            : "border-muted/60 bg-transparent",
                        )}
                      >
                        {selected ? (
                          <span className="size-1.5 rounded-full bg-white" />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-card-foreground">
                            {option.title}
                          </span>
                          {option.badge ? (
                            <span className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-card-foreground/75">
                              {option.badge}
                            </span>
                          ) : null}
                          {isCurrent ? (
                            <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-medium text-card-foreground/80">
                              Actual
                            </span>
                          ) : null}
                        </span>
                        <span className="block text-[13px] leading-snug text-card-foreground/75">
                          {option.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {rateEntries.length > 0 ? (
                <div className="rounded-xl border border-border/80 bg-background/60 p-3">
                  <p className="mb-2 text-xs font-medium text-card-foreground/75">
                    Tasas configuradas en la impresora
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {rateEntries.map((entry) => (
                      <div
                        key={entry.code}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate font-medium text-card-foreground/80">
                          {entry.label}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-card-foreground">
                          {entry.percentText}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null
        }
      />
    </>
  );
}
