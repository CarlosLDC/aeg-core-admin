"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { BooleanToggle } from "@/components/ui/boolean-toggle";
import { FieldLabel } from "@/components/ui/field-label";
import { useConfirm } from "@/context/confirm-provider";
import { useToast } from "@/context/toast-provider";
import { parseInvoiceAmount } from "@/lib/commercial-invoice-form";
import {
  getCommercialInvoicesErrorMessage,
  updateAutomaticBilling,
} from "@/lib/commercial-invoices-api";
import { formatMoney } from "@/lib/datetime-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { CommercialInvoiceResponse } from "@/types/commercial-invoice";

type AutomaticBillingCardProps = {
  invoice: CommercialInvoiceResponse;
  canModify: boolean;
  onChanged: () => Promise<unknown> | void;
};

export function AutomaticBillingCard({
  invoice,
  canModify,
  onChanged,
}: AutomaticBillingCardProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [montoMinimo, setMontoMinimo] = useState(
    invoice.montoMinimo != null ? String(invoice.montoMinimo) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMontoMinimo(invoice.montoMinimo != null ? String(invoice.montoMinimo) : "");
  }, [invoice.id, invoice.montoMinimo]);

  const hasNumber = Boolean(invoice.numeroFactura?.trim());
  const hasPrinters = invoice.printerCount > 0;
  const canActivate = !hasNumber && !hasPrinters;
  const automatic = Boolean(invoice.facturacionAutomatica);

  async function save(enabled: boolean, includeMinimum: boolean) {
    const parsed = parseInvoiceAmount(montoMinimo);
    let minimum: number | null = null;
    if (includeMinimum) {
      if (parsed === "invalid") {
        setError("El monto mínimo debe ser un número mayor o igual a 0.");
        return;
      }
      minimum = parsed;
    }
    setSaving(true);
    setError(null);
    try {
      const body: { enabled: boolean; montoMinimo?: number | null } = { enabled };
      if (includeMinimum) {
        body.montoMinimo = minimum;
      }
      await updateAutomaticBilling(invoice.id, body);
      const message =
        !automatic && enabled
          ? "Facturación por seriales activada."
          : automatic && !enabled
            ? "La orden volvió al cobro manual."
            : "Mínimo de despacho actualizado.";
      toast.success(message);
      await onChanged();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(next: boolean) {
    if (!canModify || saving) return;
    if (!next && automatic) {
      const accepted = await confirm({
        title: "Volver al cobro manual",
        message:
          "Las facturas ya emitidas siguen vigentes. Los abonos y las guías que registres después ya no van a generar facturas nuevas.",
        confirmLabel: "Apagar",
      });
      if (!accepted) return;
      await save(false, false);
      return;
    }
    if (next && !automatic) {
      if (!canActivate) return;
      await save(true, true);
    }
  }

  const blockedReason =
    hasNumber && hasPrinters
      ? "Esta orden ya tiene número e impresoras vinculadas, así que sigue el cobro manual."
      : hasNumber
        ? "Esta orden ya tiene número, así que sigue el cobro manual."
        : hasPrinters
          ? "Esta orden ya tiene impresoras vinculadas, así que sigue el cobro manual."
          : null;

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-card-foreground">
            Facturación por seriales
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            {automatic
              ? "Cada serial despachado se factura en el orden de las guías, mientras su precio quepa en el saldo abonado. El primero que no cabe detiene los siguientes. Las facturas ya emitidas siguen vigentes aunque apagues este modo."
              : canActivate
                ? "Actívala antes de numerar la orden y de vincular impresoras. Cada serial despachado se factura en orden mientras su precio quepa en lo abonado."
                : blockedReason}
          </p>
        </div>
        {canModify && (automatic || canActivate) ? (
          <BooleanToggle
            value={automatic}
            disabled={saving}
            falseLabel="Manual"
            trueLabel="Por seriales"
            ariaLabel="Facturación por seriales"
            onChange={(next) => void handleToggle(next)}
          />
        ) : null}
      </div>

      {automatic || (canModify && canActivate) ? (
        <div className="mt-4 grid gap-3 sm:max-w-sm">
          <label className="block">
            <FieldLabel>Mínimo abonado para poder despachar</FieldLabel>
            <input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={montoMinimo}
              disabled={!canModify || saving}
              onChange={(event) => setMontoMinimo(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
              placeholder="Opcional"
            />
            <span className="mt-1 block text-xs text-muted">
              {invoice.montoMinimo != null
                ? `Hoy el mínimo es ${formatMoney(invoice.montoMinimo)}.`
                : "Sin mínimo, la guía se puede crear con cualquier abono."}
            </span>
          </label>
          {canModify ? (
            <div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void save(true, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : null}
                {automatic ? "Guardar mínimo" : "Activar"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
