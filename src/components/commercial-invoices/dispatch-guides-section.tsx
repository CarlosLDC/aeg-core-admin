"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  Check,
  Loader2,
  PackageCheck,
  Search,
  Sparkles,
  Truck,
} from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { useToast } from "@/context/toast-provider";
import { billingEmissionMessage } from "@/lib/commercial-billing";
import {
  createDispatchGuide,
  getCommercialInvoicesErrorMessage,
} from "@/lib/commercial-invoices-api";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import { formatInventoryBoxLabel } from "@/lib/inventory-box-form";
import { printerModelLabel } from "@/lib/printer-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type {
  CommercialInvoiceItemResponse,
  DispatchablePrinterResponse,
  DispatchGuideResponse,
  EmittedInvoiceResponse,
} from "@/types/commercial-billing";
import type { CommercialInvoiceResponse } from "@/types/commercial-invoice";
import type { PrinterModelResponse } from "@/types/printer-model";

type DispatchGuidesSectionProps = {
  invoice: CommercialInvoiceResponse;
  items: CommercialInvoiceItemResponse[];
  guides: DispatchGuideResponse[];
  emitted: EmittedInvoiceResponse[];
  availablePrinters: DispatchablePrinterResponse[];
  availableLoading?: boolean;
  models: PrinterModelResponse[];
  canCreateGuide: boolean;
  onChanged: () => Promise<unknown> | void;
};

export function DispatchGuidesSection({
  invoice,
  items,
  guides,
  emitted,
  availablePrinters,
  availableLoading = false,
  models,
  canCreateGuide,
  onChanged,
}: DispatchGuidesSectionProps) {
  const toast = useToast();
  const [nroGuia, setNroGuia] = useState("");
  const [notas, setNotas] = useState("");
  const [search, setSearch] = useState("");
  /** Mapa impresoraId -> facturaComercialItemId */
  const [selection, setSelection] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modelLabel = useMemo(() => {
    const map = new Map<number, string>();
    for (const model of models) {
      map.set(model.id, printerModelLabel(model));
    }
    return map;
  }, [models]);

  const billedInvoiceBySerial = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const inv of emitted) {
      if (inv.estado !== "emitida") continue;
      for (const item of inv.items) {
        const serial = item.serialFiscal?.trim();
        if (serial) {
          map.set(serial, inv.numeroFactura?.trim() || null);
        }
      }
    }
    return map;
  }, [emitted]);

  const pendingLines = useMemo(
    () =>
      items
        .map((line) => {
          const dispatched = line.unidadesDespachadas ?? 0;
          const pending =
            line.unidadesPendientes ?? Math.max(0, line.cantidad - dispatched);
          return { ...line, dispatched, pending };
        })
        .filter((line) => line.pending > 0),
    [items],
  );

  const selectedCountByLine = useMemo(() => {
    const counts = new Map<number, number>();
    for (const lineId of Object.values(selection)) {
      counts.set(lineId, (counts.get(lineId) ?? 0) + 1);
    }
    return counts;
  }, [selection]);

  const selectedEntries = useMemo(() => {
    const lineMap = new Map(items.map((it) => [it.id, it]));
    const printerMap = new Map(availablePrinters.map((p) => [p.id, p]));
    return Object.entries(selection)
      .map(([printerIdStr, lineId]) => {
        const printer = printerMap.get(Number(printerIdStr));
        const line = lineMap.get(lineId);
        if (!printer || !line) return null;
        return { printer, line };
      })
      .filter(
        (
          entry,
        ): entry is {
          printer: DispatchablePrinterResponse;
          line: CommercialInvoiceItemResponse;
        } => entry != null,
      );
  }, [selection, items, availablePrinters]);

  // Previsualización de cuántas quedarán Asignadas (pagadas) vs Consignación
  const previewBreakdown = useMemo(() => {
    const saldo = invoice.saldoPorFacturar ?? 0;
    const strategy = invoice.estrategiaFacturacion ?? "FIFO";
    const ordered =
      strategy === "GREEDY"
        ? [...selectedEntries].sort(
            (a, b) => b.line.precioUnitario - a.line.precioUnitario,
          )
        : selectedEntries;

    let remaining = saldo;
    let willBill = 0;
    for (const entry of ordered) {
      const price = entry.line.precioUnitario ?? 0;
      if (price <= remaining + 0.0001) {
        remaining = Math.round((remaining - price) * 100) / 100;
        willBill += 1;
      } else if (strategy === "FIFO") {
        break;
      }
    }
    return {
      total: selectedEntries.length,
      willBill,
      willConsign: Math.max(0, selectedEntries.length - willBill),
      remainingAfter: Math.max(0, remaining),
    };
  }, [selectedEntries, invoice.saldoPorFacturar, invoice.estrategiaFacturacion]);

  const paid = invoice.paidAmountTotal ?? 0;
  const minimum = invoice.montoMinimo;
  const shortfall =
    minimum != null && paid < minimum
      ? Math.round((minimum - paid) * 100) / 100
      : 0;
  const minimumCovered =
    invoice.minimoCubierto != null ? invoice.minimoCubierto : shortfall <= 0;

  function togglePrinter(printerId: number, lineId: number, maxForLine: number) {
    setError(null);
    setSelection((current) => {
      const next = { ...current };
      if (next[printerId] === lineId) {
        delete next[printerId];
        return next;
      }
      const currentLineCount = Object.values(next).filter(
        (id) => id === lineId,
      ).length;
      if (currentLineCount >= maxForLine) {
        return current;
      }
      next[printerId] = lineId;
      return next;
    });
  }

  function selectFirstNForLine(
    line: CommercialInvoiceItemResponse & { pending: number },
    candidates: DispatchablePrinterResponse[],
  ) {
    setError(null);
    setSelection((current) => {
      const next = { ...current };
      // Limpia selecciones previas de esta línea
      for (const [pid, lid] of Object.entries(next)) {
        if (lid === line.id) delete next[Number(pid)];
      }
      let added = 0;
      for (const printer of candidates) {
        if (added >= line.pending) break;
        if (next[printer.id] != null) continue;
        next[printer.id] = line.id;
        added += 1;
      }
      return next;
    });
  }

  function clearSelectionForLine(lineId: number) {
    setSelection((current) => {
      const next = { ...current };
      for (const [pid, lid] of Object.entries(next)) {
        if (lid === lineId) delete next[Number(pid)];
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canCreateGuide || !minimumCovered) return;
    if (selectedEntries.length === 0) {
      setError("Selecciona al menos un serial físico del almacén.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const created = await createDispatchGuide(invoice.id, {
        nroGuia: nroGuia.trim() || null,
        notas: notas.trim() || null,
        items: selectedEntries.map(({ printer, line }) => ({
          impresoraId: printer.id,
          facturaComercialItemId: line.id,
        })),
      });
      setNroGuia("");
      setNotas("");
      setSelection({});
      const serials = created.facturacion?.seriales ?? [];
      const emission = billingEmissionMessage(serials);
      if (emission) {
        toast.success(`Guía ${created.nroGuia} creada. ${emission}`);
      } else {
        toast.success(
          `Guía ${created.nroGuia} creada (${created.items.length} seriales).`,
        );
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

  const normalizedQuery = search.trim().toLowerCase();

  return (
    <section className="space-y-4">
      {canCreateGuide ? (
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-card-foreground">
                <Truck className="size-4 text-accent" aria-hidden />
                Despachar seriales (crear guía)
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Elige los seriales físicos disponibles en almacén. Los cubiertos por el abono pasarán automáticamente a <strong>Asignada</strong> y el resto a <strong>En consignación</strong>.
              </p>
            </div>
          </div>

          {!minimumCovered && minimum != null ? (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-200">
              Esperando pago mínimo: faltan <strong>{formatMoney(shortfall)}</strong> para alcanzar el mínimo de{" "}
              <strong>{formatMoney(minimum)}</strong>. Finanzas debe registrar el abono antes de despachar.
            </div>
          ) : pendingLines.length === 0 ? (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
              <PackageCheck className="size-4 shrink-0" aria-hidden />
              <span>
                {items.length === 0
                  ? "Esta orden aún no tiene modelos cargados por Finanzas."
                  : "Todas las unidades de esta orden ya fueron despachadas."}
              </span>
            </div>
          ) : (
            <form
              onSubmit={(event) => void handleSubmit(event)}
              className="mt-4 space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <FieldLabel>N° de guía (opcional)</FieldLabel>
                  <input
                    type="text"
                    maxLength={50}
                    value={nroGuia}
                    disabled={saving}
                    onChange={(event) => setNroGuia(event.target.value)}
                    className={cn(formFieldInputClass, "font-mono")}
                    placeholder="Automático (ej. GD-0001)"
                  />
                </label>
                <label className="block">
                  <FieldLabel>Observación de despacho</FieldLabel>
                  <input
                    type="text"
                    maxLength={250}
                    value={notas}
                    disabled={saving}
                    onChange={(event) => setNotas(event.target.value)}
                    className={formFieldInputClass}
                    placeholder="Ej. Entregado por valija / retirado en sede"
                  />
                </label>
              </div>

              {/* Buscador rápido de serial / caja */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar serial fiscal o número de caja…"
                  className={cn(formFieldInputClass, "pl-9")}
                />
              </div>

              {availableLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Buscando seriales disponibles en almacén…
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingLines.map((line) => {
                    const candidates = availablePrinters.filter((printer) => {
                      if (printer.modelId !== line.modeloId) return false;
                      if (!normalizedQuery) return true;
                      const hay = [
                        printer.fiscalSerial,
                        printer.boxNumber != null ? `caja ${printer.boxNumber}` : "",
                        printer.modelCode,
                      ]
                        .filter(Boolean)
                        .join(" ")
                        .toLowerCase();
                      return hay.includes(normalizedQuery);
                    });
                    const selectedForLine = selectedCountByLine.get(line.id) ?? 0;

                    return (
                      <div
                        key={line.id}
                        className="rounded-xl border border-border bg-background/40 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-card-foreground">
                              {modelLabel.get(line.modeloId) ??
                                line.modeloCodigo ??
                                `Modelo #${line.modeloId}`}
                            </p>
                            <p className="text-xs text-muted">
                              {formatMoney(line.precioUnitario)} c/u · Faltan{" "}
                              <strong>{line.pending}</strong> por despachar ·{" "}
                              <span className="text-accent font-medium">
                                {selectedForLine} seleccionada
                                {selectedForLine === 1 ? "" : "s"}
                              </span>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {candidates.length > 0 ? (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => selectFirstNForLine(line, candidates)}
                                className="inline-flex items-center gap-1 rounded-lg border border-accent/35 bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent transition hover:bg-accent/20 disabled:opacity-50"
                              >
                                <Sparkles className="size-3" aria-hidden />
                                Elegir primeros{" "}
                                {Math.min(line.pending, candidates.length)}
                              </button>
                            ) : null}
                            {selectedForLine > 0 ? (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => clearSelectionForLine(line.id)}
                                className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-foreground"
                              >
                                Limpiar
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {candidates.length === 0 ? (
                          <p className="mt-3 text-xs text-muted">
                            No hay seriales disponibles en almacén para este modelo
                            {normalizedQuery ? " con ese filtro." : "."}
                          </p>
                        ) : (
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {candidates.map((printer) => {
                              const pickedHere = selection[printer.id] === line.id;
                              const pickedOther =
                                selection[printer.id] != null && !pickedHere;
                              const limitReached =
                                !pickedHere && selectedForLine >= line.pending;
                              return (
                                <button
                                  key={printer.id}
                                  type="button"
                                  disabled={saving || pickedOther || limitReached}
                                  onClick={() =>
                                    togglePrinter(printer.id, line.id, line.pending)
                                  }
                                  className={cn(
                                    "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition",
                                    pickedHere
                                      ? "border-accent bg-accent/12 text-card-foreground shadow-xs"
                                      : "border-border bg-card text-card-foreground hover:border-foreground/25",
                                    (pickedOther || limitReached) &&
                                      "cursor-not-allowed opacity-45",
                                  )}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-mono text-xs font-semibold">
                                      {printer.fiscalSerial}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-muted">
                                      {printer.boxNumber != null
                                        ? formatInventoryBoxLabel(printer.boxNumber)
                                        : "Sin caja"}
                                      {printer.alreadyLinkedToOrder
                                        ? " · Pre-vinculada"
                                        : ""}
                                    </p>
                                  </div>
                                  <span
                                    className={cn(
                                      "inline-flex size-5 shrink-0 items-center justify-center rounded-full border",
                                      pickedHere
                                        ? "border-accent bg-accent text-accent-foreground"
                                        : "border-border bg-background",
                                    )}
                                  >
                                    {pickedHere ? (
                                      <Check className="size-3" aria-hidden />
                                    ) : null}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Previsualización Asignadas vs Consignación */}
              {previewBreakdown.total > 0 ? (
                <div className="rounded-xl border border-accent/25 bg-accent/[0.06] p-3.5 text-xs">
                  <p className="font-semibold text-card-foreground">
                    Resultado estimado al crear esta guía ({previewBreakdown.total}{" "}
                    {previewBreakdown.total === 1 ? "serial" : "seriales"}):
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-800 dark:text-emerald-200">
                      {previewBreakdown.willBill} Asignada
                      {previewBreakdown.willBill === 1 ? "" : "s"} (se facturan ahora)
                    </span>
                    <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-800 dark:text-amber-200">
                      {previewBreakdown.willConsign} En consignación (se facturan al abonar)
                    </span>
                  </div>
                </div>
              ) : null}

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
                disabled={saving || selectedEntries.length === 0}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto"
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Truck className="size-4" aria-hidden />
                )}
                Crear guía ({selectedEntries.length})
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card/70 px-4 py-3 text-xs text-muted">
          Las guías de despacho las genera <strong>Soporte</strong> una vez cubierto el abono mínimo. Aquí puedes consultar el estado de cada serial despachado.
        </div>
      )}

      {/* Listado de guías registradas */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-semibold text-card-foreground">
          Guías registradas ({guides.length})
        </h3>
        {guides.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Aún no hay guías de despacho para esta orden.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {guides.map((guide) => (
              <article
                key={guide.id}
                className="overflow-hidden rounded-xl border border-border"
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-foreground/[0.02] px-4 py-2.5">
                  <div>
                    <p className="font-mono text-sm font-semibold text-card-foreground">
                      {guide.nroGuia}
                    </p>
                    <p className="text-[11px] text-muted">
                      {formatDate(guide.fechaDespacho)}
                      {guide.createdByName ? ` · Por ${guide.createdByName}` : ""}
                      {guide.distributorName ? ` · ${guide.distributorName}` : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-foreground/[0.06] px-2.5 py-0.5 text-xs font-medium text-card-foreground">
                    {(guide.items ?? []).length} serial
                    {(guide.items ?? []).length === 1 ? "" : "es"}
                  </span>
                </header>
                {guide.notas ? (
                  <p className="border-b border-border/70 px-4 py-2 text-xs text-muted">
                    {guide.notas}
                  </p>
                ) : null}
                <ul className="divide-y divide-border">
                  {(guide.items ?? []).map((item) => {
                    const serial = item.serialFiscal?.trim() || "Sin serial";
                    const billed =
                      item.facturada ??
                      (item.serialFiscal
                        ? billedInvoiceBySerial.has(item.serialFiscal.trim())
                        : false);
                    const invNum =
                      item.numeroFacturaEmitida ??
                      (item.serialFiscal
                        ? billedInvoiceBySerial.get(item.serialFiscal.trim())
                        : null);
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-medium text-card-foreground">
                            {serial}
                          </span>
                          {item.modeloCodigo ? (
                            <span className="ml-2 text-xs text-muted">
                              {item.modeloCodigo}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-muted">
                            {item.precioUnitario != null
                              ? formatMoney(item.precioUnitario)
                              : "—"}
                          </span>
                          {billed ? (
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-200">
                              Asignada{invNum ? ` · ${invNum}` : " · Facturada"}
                            </span>
                          ) : (
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-200">
                              En consignación
                            </span>
                          )}
                        </div>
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
