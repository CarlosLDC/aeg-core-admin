"use client";

import { FormEvent, useState } from "react";
import { CheckCircle2, FileText, Loader2, RefreshCw } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { useToast } from "@/context/toast-provider";
import { billingEmissionMessage } from "@/lib/commercial-billing";
import {
  evaluateBilling,
  getCommercialInvoicesErrorMessage,
  updateEmittedInvoiceNumbers,
} from "@/lib/commercial-invoices-api";
import { parseInvoiceAmount } from "@/lib/commercial-invoice-form";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { EmittedInvoiceResponse } from "@/types/commercial-billing";

type EmittedInvoicesSectionProps = {
  invoiceId: number;
  emitted: EmittedInvoiceResponse[];
  canNumber: boolean;
  onChanged: () => Promise<unknown> | void;
};

export function EmittedInvoicesSection({
  invoiceId,
  emitted,
  canNumber,
  onChanged,
}: EmittedInvoicesSectionProps) {
  const toast = useToast();
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEvaluate() {
    if (!canNumber || evaluating) return;
    setEvaluating(true);
    setError(null);
    try {
      const result = await evaluateBilling(invoiceId);
      const emission = billingEmissionMessage(result.seriales ?? []);
      if (emission) {
        toast.success(emission);
      } else if (result.saldoDisponibleUsd != null) {
        toast.success(
          `Sin nuevas facturas. Saldo disponible en bolsa: ${formatMoney(result.saldoDisponibleUsd)}.`,
        );
      } else {
        toast.success("No hay seriales pendientes que cubra el saldo actual.");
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
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-card-foreground">
            <FileText className="size-4 text-accent" aria-hidden />
            Facturas emitidas (SENIAT)
          </h3>
          <p className="mt-0.5 max-w-2xl text-xs text-muted">
            Se generan automáticamente al despachar y al registrar abonos que alcancen el precio de los equipos.{" "}
            {canNumber
              ? "Asigna el número de factura y el número de control emitidos en tu sistema fiscal."
              : "Finanzas asigna el número de factura y el número de control fiscal."}
          </p>
        </div>
        {canNumber ? (
          <button
            type="button"
            disabled={evaluating}
            onClick={() => void handleEvaluate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-card-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
          >
            {evaluating ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden />
            )}
            Evaluar saldo ahora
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
          Aún no se han generado facturas para esta orden. Aparecerán automáticamente cuando existan seriales despachados cubiertos por abonos.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {emitted.map((row) => (
            <EmittedInvoiceCard
              key={row.id}
              invoiceId={invoiceId}
              row={row}
              canNumber={canNumber}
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
  canNumber,
  onChanged,
}: {
  invoiceId: number;
  row: EmittedInvoiceResponse;
  canNumber: boolean;
  onChanged: () => Promise<unknown> | void;
}) {
  const toast = useToast();
  const [numeroFactura, setNumeroFactura] = useState(row.numeroFactura ?? "");
  const [nroControl, setNroControl] = useState(row.nroControl ?? "");
  const [tasaBcv, setTasaBcv] = useState(
    row.tasaBcv != null ? String(row.tasaBcv) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isNumbered =
    Boolean(row.numeroFactura?.trim()) && Boolean(row.nroControl?.trim());

  const parsedRate = parseInvoiceAmount(tasaBcv);
  const bsTotal =
    parsedRate !== "invalid" &&
    parsedRate != null &&
    parsedRate > 0 &&
    row.totalUsd != null
      ? Math.round(row.totalUsd * parsedRate * 100) / 100
      : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canNumber) return;
    const numero = numeroFactura.trim();
    const control = nroControl.trim();
    if (!numero && !control) {
      setError("Indica el número de factura o el número de control.");
      return;
    }
    if (parsedRate === "invalid" || (parsedRate != null && parsedRate <= 0)) {
      setError("La tasa BCV debe ser un número mayor a 0.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateEmittedInvoiceNumbers(invoiceId, row.id, {
        numeroFactura: numero || null,
        nroControl: control || null,
        tasaBcv: parsedRate,
      });
      toast.success("Datos fiscales de la factura actualizados.");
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
    <article
      className={cn(
        "overflow-hidden rounded-xl border",
        isNumbered
          ? "border-border"
          : "border-orange-500/35 bg-orange-500/[0.02]",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-foreground/[0.02] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-sm font-semibold text-card-foreground">
            {row.numeroFactura?.trim() || `Factura emitida #${row.id}`}
          </p>
          {isNumbered ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="size-3" aria-hidden />
              Numerada
            </span>
          ) : (
            <span className="rounded-full border border-orange-500/35 bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-800 dark:text-orange-200">
              Pendiente por numerar
            </span>
          )}
        </div>
        <div className="text-right">
          <p className="font-mono text-sm font-semibold text-card-foreground">
            {formatMoney(row.totalUsd)}
          </p>
          <p className="text-[11px] text-muted">
            {formatDate(row.fechaEmision)}
            {row.nroControl ? ` · Control: ${row.nroControl}` : ""}
          </p>
        </div>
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
            <span className="font-mono text-muted">
              {item.precioUnitario != null ? formatMoney(item.precioUnitario) : "—"}
            </span>
          </li>
        ))}
      </ul>

      {row.numberedByName ? (
        <p className="border-t border-border/70 px-4 py-2 text-[11px] text-muted">
          Numerada por {row.numberedByName}
          {row.numberedAt ? ` el ${formatDate(row.numberedAt)}` : ""}
          {row.tasaBcv != null ? ` · Tasa BCV: ${row.tasaBcv}` : ""}
        </p>
      ) : null}

      {canNumber ? (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="grid gap-3 border-t border-border px-4 py-3 sm:grid-cols-[1fr_1fr_9rem_auto] sm:items-end"
        >
          <label className="block">
            <FieldLabel>N° de factura</FieldLabel>
            <input
              type="text"
              maxLength={50}
              value={numeroFactura}
              disabled={saving}
              onChange={(event) => setNumeroFactura(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
              placeholder="Ej. 00001234"
            />
          </label>
          <label className="block">
            <FieldLabel>N° de control</FieldLabel>
            <input
              type="text"
              maxLength={50}
              value={nroControl}
              disabled={saving}
              onChange={(event) => setNroControl(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
              placeholder="Ej. 00-001234"
            />
          </label>
          <label className="block">
            <FieldLabel>Tasa BCV</FieldLabel>
            <input
              type="number"
              min={0}
              step="0.0001"
              inputMode="decimal"
              value={tasaBcv}
              disabled={saving}
              onChange={(event) => setTasaBcv(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
              placeholder="Opcional"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            Guardar
          </button>
          {bsTotal != null ? (
            <p className="text-xs text-muted sm:col-span-4">
              Equivalente fiscal aproximado:{" "}
              <strong className="font-mono text-card-foreground">
                Bs. {bsTotal.toLocaleString("es-VE", { minimumFractionDigits: 2 })}
              </strong>
            </p>
          ) : null}
          {error ? (
            <p
              role="alert"
              className="text-xs text-rose-600 sm:col-span-4 dark:text-rose-400"
            >
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </article>
  );
}
