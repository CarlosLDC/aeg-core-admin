"use client";

import { FormEvent, useState } from "react";
import { Loader2 } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { useToast } from "@/context/toast-provider";
import { billingEmissionMessage } from "@/lib/commercial-billing";
import {
  evaluateBilling,
  getCommercialInvoicesErrorMessage,
  updateEmittedInvoiceNumbers,
} from "@/lib/commercial-invoices-api";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { EmittedInvoiceResponse } from "@/types/commercial-billing";

type EmittedInvoicesSectionProps = {
  invoiceId: number;
  emitted: EmittedInvoiceResponse[];
  canModify: boolean;
  onChanged: () => Promise<unknown> | void;
};

export function EmittedInvoicesSection({
  invoiceId,
  emitted,
  canModify,
  onChanged,
}: EmittedInvoicesSectionProps) {
  const toast = useToast();
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEvaluate() {
    if (!canModify || evaluating) return;
    setEvaluating(true);
    setError(null);
    try {
      const result = await evaluateBilling(invoiceId);
      const emission = billingEmissionMessage(result.seriales ?? []);
      if (emission) {
        toast.success(emission);
      } else if (result.saldoDisponibleUsd != null) {
        toast.success(
          `No salió ninguna factura. El saldo para facturar queda en ${formatMoney(result.saldoDisponibleUsd)}.`,
        );
      } else {
        toast.success("No salió ninguna factura.");
      }
      await onChanged();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-card-foreground">
            Facturas emitidas
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Salen solas al registrar un abono o una guía. El botón de abajo emite ahora
            las que quepan en el saldo. El número no puede repetirse en otra orden ni en
            otra factura emitida.
          </p>
        </div>
        {canModify ? (
          <button
            type="button"
            disabled={evaluating}
            onClick={() => void handleEvaluate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-card-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
          >
            {evaluating ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : null}
            Emitir con el saldo disponible
          </button>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}

      {emitted.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          Aún no hay facturas emitidas para esta orden.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {emitted.map((row) => (
            <EmittedInvoiceCard
              key={row.id}
              invoiceId={invoiceId}
              row={row}
              canModify={canModify}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function EmittedInvoiceCard({
  invoiceId,
  row,
  canModify,
  onChanged,
}: {
  invoiceId: number;
  row: EmittedInvoiceResponse;
  canModify: boolean;
  onChanged: () => Promise<unknown> | void;
}) {
  const toast = useToast();
  const [numeroFactura, setNumeroFactura] = useState(row.numeroFactura ?? "");
  const [nroControl, setNroControl] = useState(row.nroControl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unnumbered = !row.numeroFactura?.trim();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canModify) return;
    const numero = numeroFactura.trim();
    const control = nroControl.trim();
    if (!numero && !control) {
      setError("Indica el número de factura o el número de control.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateEmittedInvoiceNumbers(invoiceId, row.id, {
        numeroFactura: numero,
        nroControl: control,
      });
      toast.success("Números de la factura actualizados.");
      await onChanged();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-lg border border-border">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-card-foreground">
            {row.numeroFactura?.trim() || "Sin número"}
          </p>
          {unnumbered ? (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              Sin número
            </span>
          ) : null}
        </div>
        <p className="text-sm text-muted">
          {formatMoney(row.totalUsd)} · {formatDate(row.fechaEmision)}
        </p>
      </header>
      <ul className="divide-y divide-border">
        {row.items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 px-4 py-2 text-sm"
          >
            <span className="font-mono text-card-foreground">
              {item.serialFiscal?.trim() || "Sin serial"}
            </span>
            <span className="text-muted">
              {item.precioUnitario != null ? formatMoney(item.precioUnitario) : "—"}
            </span>
          </li>
        ))}
      </ul>
      {canModify ? (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="grid gap-3 border-t border-border px-4 py-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <label className="block">
            <FieldLabel>Número de factura</FieldLabel>
            <input
              type="text"
              maxLength={50}
              value={numeroFactura}
              disabled={saving}
              onChange={(event) => setNumeroFactura(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
            />
          </label>
          <label className="block">
            <FieldLabel>Número de control</FieldLabel>
            <input
              type="text"
              maxLength={50}
              value={nroControl}
              disabled={saving}
              onChange={(event) => setNroControl(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            Guardar números
          </button>
          {error ? (
            <p
              role="alert"
              className="text-xs text-rose-600 sm:col-span-3 dark:text-rose-400"
            >
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </article>
  );
}
