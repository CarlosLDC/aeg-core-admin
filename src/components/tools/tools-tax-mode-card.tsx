"use client";

import { useCallback, useRef, useState } from "react";
import { Loader2, Percent, RefreshCw } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { ToolsActionButton, ToolsActionCard } from "@/components/tools/tools-ui";
import { useToolsTransport } from "@/modules/tools/transport/tools-transport-provider";
import { getToolsMqttErrorMessage } from "@/lib/tools-mqtt-api";
import { useToast } from "@/context/toast-provider";

const TAX_RATE_LABELS = ["E", "G", "R", "A", "P"] as const;

type TaxModeValue = "excluded" | "included";

export function formatTaxRatesSummary(rates: readonly number[]): string | null {
  if (rates.length === 0) {
    return null;
  }
  const parts: string[] = [];
  for (let i = 0; i < rates.length; i += 1) {
    const raw = rates[i];
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      continue;
    }
    // Slot 4 (percibido) is commonly 0 when unused; keep E (index 0) and non-zero rates.
    if (i >= 4 && raw === 0) {
      continue;
    }
    const label = TAX_RATE_LABELS[i] ?? `T${i + 1}`;
    const percent = Number((raw / 100).toFixed(2));
    parts.push(`${label} ${percent}%`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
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
  const ratesSummary = formatTaxRatesSummary(rates);
  const selectedValue: TaxModeValue = draftIncluded ? "included" : "excluded";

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
            <div className="flex items-center gap-2 py-2 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Consultando configuración actual…
            </div>
          ) : readError ? (
            <div className="space-y-3">
              <p className="text-sm text-rose-700 dark:text-rose-300">
                {readError}
              </p>
              <ToolsActionButton onClick={() => void loadTaxMode()}>
                <RefreshCw className="size-4" aria-hidden />
                Reintentar
              </ToolsActionButton>
            </div>
          ) : draftIncluded != null ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Define si los precios enviados a la impresora ya incluyen el IVA.
              </p>
              <SegmentedToggle<TaxModeValue>
                value={selectedValue}
                onChange={(next) => setDraftIncluded(next === "included")}
                disabled={saving}
                ariaLabel="Modo de cálculo de impuesto"
                options={[
                  { value: "excluded", label: "Excluido", tone: "sky" },
                  { value: "included", label: "Incluido", tone: "teal" },
                ]}
              />
              <p className="text-xs text-muted">
                {draftIncluded
                  ? "Los precios enviados ya incluyen el IVA."
                  : "Precio base + IVA (valor por defecto)."}
              </p>
              {ratesSummary ? (
                <p className="border-t border-border/70 pt-2.5 font-mono text-xs text-muted">
                  Tasas: {ratesSummary}
                </p>
              ) : null}
            </div>
          ) : null
        }
      />
    </>
  );
}
