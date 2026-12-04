"use client";

import { FormEvent, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { NativeSelect } from "@/components/ui/native-select";
import { useToast } from "@/context/toast-provider";
import { billingEmissionMessage } from "@/lib/commercial-billing";
import {
  createDispatchGuide,
  getCommercialInvoicesErrorMessage,
} from "@/lib/commercial-invoices-api";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import { printerModelLabel } from "@/lib/printer-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type {
  CommercialInvoiceItemResponse,
  DispatchGuideResponse,
  EmittedInvoiceResponse,
} from "@/types/commercial-billing";
import type { CommercialInvoiceResponse } from "@/types/commercial-invoice";
import type { PrinterResponse } from "@/types/printer";
import type { PrinterModelResponse } from "@/types/printer-model";

type DispatchGuidesSectionProps = {
  invoice: CommercialInvoiceResponse;
  items: CommercialInvoiceItemResponse[];
  guides: DispatchGuideResponse[];
  emitted: EmittedInvoiceResponse[];
  printers: PrinterResponse[];
  models: PrinterModelResponse[];
  canModify: boolean;
  onChanged: () => Promise<unknown> | void;
};

export function DispatchGuidesSection({
  invoice,
  items,
  guides,
  emitted,
  printers,
  models,
  canModify,
  onChanged,
}: DispatchGuidesSectionProps) {
  const toast = useToast();
  const [nroGuia, setNroGuia] = useState("");
  const [selection, setSelection] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modelLabel = useMemo(() => {
    const map = new Map<number, string>();
    for (const model of models) {
      map.set(model.id, printerModelLabel(model));
    }
    return map;
  }, [models]);

  const dispatchedIds = useMemo(() => {
    const ids = new Set<number>();
    for (const guide of guides) {
      for (const item of guide.items ?? []) ids.add(item.impresoraId);
    }
    return ids;
  }, [guides]);

  const billedSerials = useMemo(() => {
    const serials = new Set<string>();
    for (const invoiceRow of emitted) {
      for (const item of invoiceRow.items) {
        const serial = item.serialFiscal?.trim();
        if (serial) serials.add(serial);
      }
    }
    return serials;
  }, [emitted]);

  const usedByLine = useMemo(() => {
    const counts = new Map<number, number>();
    for (const guide of guides) {
      for (const item of guide.items ?? []) {
        counts.set(
          item.facturaComercialItemId,
          (counts.get(item.facturaComercialItemId) ?? 0) + 1,
        );
      }
    }
    return counts;
  }, [guides]);

  const availablePrinters = useMemo(
    () =>
      printers
        .filter(
          (printer) =>
            printer.facturaComercialId === invoice.id && !dispatchedIds.has(printer.id),
        )
        .sort((a, b) => a.fiscalSerial.localeCompare(b.fiscalSerial, "es")),
    [printers, invoice.id, dispatchedIds],
  );

  const selectedCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const lineId of Object.values(selection)) {
      const parsed = Number(lineId);
      if (!Number.isInteger(parsed) || parsed <= 0) continue;
      counts.set(parsed, (counts.get(parsed) ?? 0) + 1);
    }
    return counts;
  }, [selection]);

  function linesForPrinter(printer: PrinterResponse) {
    return items.filter((item) => item.modeloId === printer.modelId);
  }

  function lineRemaining(
    line: CommercialInvoiceItemResponse,
    exceptPrinterId?: number,
  ) {
    const selected = [...Object.entries(selection)].reduce(
      (count, [printerId, lineId]) => {
        if (exceptPrinterId != null && Number(printerId) === exceptPrinterId) {
          return count;
        }
        return Number(lineId) === line.id ? count + 1 : count;
      },
      0,
    );
    return line.cantidad - (usedByLine.get(line.id) ?? 0) - selected;
  }

  const paid = invoice.paidAmountTotal ?? 0;
  const minimum = invoice.montoMinimo;
  const shortfall =
    minimum != null && paid < minimum ? Math.round((minimum - paid) * 100) / 100 : 0;
  const minimumCovered = shortfall <= 0;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canModify || !minimumCovered) return;
    const nro = nroGuia.trim();
    if (!nro) {
      setError("El número de guía es obligatorio.");
      return;
    }
    const rows = availablePrinters
      .map((printer) => ({
        printer,
        lineId: Number(selection[printer.id]),
      }))
      .filter((row) => Number.isInteger(row.lineId) && row.lineId > 0);
    if (rows.length === 0) {
      setError("Elige al menos un serial y su línea.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await createDispatchGuide(invoice.id, {
        nroGuia: nro,
        items: rows.map((row) => ({
          impresoraId: row.printer.id,
          facturaComercialItemId: row.lineId,
        })),
      });
      setNroGuia("");
      setSelection({});
      const serials = created.facturacion?.seriales ?? [];
      const emission = billingEmissionMessage(serials);
      if (emission) {
        toast.success(`Guía ${created.nroGuia} creada. ${emission}`);
      } else if (created.facturacion?.facturacionAutomatica) {
        const saldo = created.facturacion.saldoDisponibleUsd;
        toast.success(
          saldo != null
            ? `Guía ${created.nroGuia} creada. El saldo para facturar queda en ${formatMoney(saldo)}.`
            : `Guía ${created.nroGuia} creada.`,
        );
      } else {
        toast.success(`Guía ${created.nroGuia} creada.`);
      }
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
    <section className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-card-foreground">
          Nueva guía de despacho
        </h3>
        <p className="mt-1 text-sm text-muted">
          El motor factura estos seriales en el orden en que se agregan. El primero que
          no cabe en el saldo detiene los siguientes.
        </p>

        {!minimumCovered && minimum != null ? (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            Faltan {formatMoney(shortfall)} para alcanzar el mínimo de despacho (
            {formatMoney(minimum)}).
          </p>
        ) : null}

        {canModify ? (
          <form
            onSubmit={(event) => void handleSubmit(event)}
            className="mt-4 space-y-4"
          >
            <label className="block max-w-sm">
              <FieldLabel required>Número de guía</FieldLabel>
              <input
                type="text"
                maxLength={50}
                required
                value={nroGuia}
                disabled={saving || !minimumCovered}
                onChange={(event) => setNroGuia(event.target.value)}
                className={cn(formFieldInputClass, "font-mono")}
                placeholder="GD-0001"
              />
            </label>

            {availablePrinters.length === 0 ? (
              <p className="text-sm text-muted">
                No hay seriales vinculados pendientes de despacho.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                      <th className="px-4 py-2.5 font-medium">Serial</th>
                      <th className="px-4 py-2.5 font-medium">Modelo</th>
                      <th className="px-4 py-2.5 font-medium">Línea</th>
                    </tr>
                  </thead>
                  <tbody>
                    {availablePrinters.map((printer) => {
                      const matching = linesForPrinter(printer);
                      return (
                        <tr
                          key={printer.id}
                          className="border-b border-border last:border-0"
                        >
                          <td className="px-4 py-2.5 font-mono text-card-foreground">
                            {printer.fiscalSerial}
                          </td>
                          <td className="px-4 py-2.5 text-muted">
                            {modelLabel.get(printer.modelId) ??
                              `Modelo #${printer.modelId}`}
                          </td>
                          <td className="px-4 py-2.5">
                            {matching.length === 0 ? (
                              <span className="text-xs text-muted">
                                Agrega una línea de este modelo.
                              </span>
                            ) : (
                              <NativeSelect
                                value={selection[printer.id] ?? ""}
                                disabled={saving || !minimumCovered}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  setSelection((current) => {
                                    const next = { ...current };
                                    if (!value) delete next[printer.id];
                                    else next[printer.id] = value;
                                    return next;
                                  });
                                }}
                              >
                                <option value="">No incluir</option>
                                {matching.map((line) => {
                                  const remaining = lineRemaining(line, printer.id);
                                  const currentLine = Number(selection[printer.id]);
                                  const disabled =
                                    remaining <= 0 && currentLine !== line.id;
                                  return (
                                    <option
                                      key={line.id}
                                      value={line.id}
                                      disabled={disabled}
                                    >
                                      {formatMoney(line.precioUnitario)} · quedan{" "}
                                      {Math.max(
                                        line.cantidad -
                                          (usedByLine.get(line.id) ?? 0) -
                                          (selectedCounts.get(line.id) ?? 0) +
                                          (currentLine === line.id ? 1 : 0),
                                        0,
                                      )}
                                    </option>
                                  );
                                })}
                              </NativeSelect>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={saving || !minimumCovered || availablePrinters.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : null}
              Crear guía
            </button>
          </form>
        ) : null}
      </div>

      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-card-foreground">
          Guías registradas
        </h3>
        {guides.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Aún no hay guías de despacho.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {guides.map((guide) => (
              <article key={guide.id} className="rounded-lg border border-border">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                  <p className="font-mono text-sm font-medium text-card-foreground">
                    {guide.nroGuia}
                  </p>
                  <p className="text-xs text-muted">
                    {formatDate(guide.fechaDespacho)}
                  </p>
                </header>
                <ul className="divide-y divide-border">
                  {(guide.items ?? []).map((item) => {
                    const serial = item.serialFiscal?.trim() || "Sin serial";
                    const billed = item.serialFiscal
                      ? billedSerials.has(item.serialFiscal.trim())
                      : false;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                      >
                        <span className="font-mono text-card-foreground">{serial}</span>
                        <span className="text-muted">
                          {item.precioUnitario != null
                            ? formatMoney(item.precioUnitario)
                            : "—"}
                          {billed ? " · Facturado" : " · En cola"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
