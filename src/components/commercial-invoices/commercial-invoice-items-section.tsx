"use client";

import { FormEvent, useMemo, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import { useConfirm } from "@/context/confirm-provider";
import { useToast } from "@/context/toast-provider";
import {
  createCommercialInvoiceItem,
  deleteCommercialInvoiceItem,
  getCommercialInvoicesErrorMessage,
} from "@/lib/commercial-invoices-api";
import { parseInvoiceAmount } from "@/lib/commercial-invoice-form";
import { formatMoney } from "@/lib/datetime-form";
import { printerModelLabel } from "@/lib/printer-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { CommercialInvoiceItemResponse } from "@/types/commercial-billing";
import type { PrinterModelResponse } from "@/types/printer-model";

type CommercialInvoiceItemsSectionProps = {
  invoiceId: number;
  items: CommercialInvoiceItemResponse[];
  models: PrinterModelResponse[];
  canModify: boolean;
  onChanged: () => Promise<unknown> | void;
};

export function CommercialInvoiceItemsSection({
  invoiceId,
  items,
  models,
  canModify,
  onChanged,
}: CommercialInvoiceItemsSectionProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [modeloId, setModeloId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [precio, setPrecio] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const modelById = useMemo(
    () => new Map(models.map((m) => [String(m.id), m])),
    [models],
  );

  const modelOptions: SearchableSelectOption[] = useMemo(
    () =>
      models
        .map((model) => ({
          value: String(model.id),
          label: printerModelLabel(model),
          description:
            model.price != null ? `Sugerido: ${formatMoney(model.price)}` : undefined,
          searchText: [model.modelCode, model.serialPrefix].filter(Boolean).join(" "),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [models],
  );

  const modelLabel = useMemo(() => {
    const map = new Map<number, string>();
    for (const model of models) {
      map.set(model.id, printerModelLabel(model));
    }
    return map;
  }, [models]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canModify) return;
    const parsedModel = Number(modeloId);
    const parsedQty = Number(cantidad);
    const parsedPrice = parseInvoiceAmount(precio);
    if (!Number.isInteger(parsedModel) || parsedModel <= 0) {
      setError("Selecciona un modelo.");
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setError("La cantidad debe ser un entero mayor a cero.");
      return;
    }
    if (parsedPrice === "invalid" || parsedPrice == null) {
      setError("El precio unitario debe ser un número mayor o igual a 0.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createCommercialInvoiceItem(invoiceId, {
        modeloId: parsedModel,
        cantidad: parsedQty,
        precioUnitario: parsedPrice,
      });
      setModeloId("");
      setCantidad("1");
      setPrecio("");
      toast.success("Equipo agregado a la orden.");
      await onChanged();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: CommercialInvoiceItemResponse) {
    if (!canModify) return;
    const label =
      modelLabel.get(item.modeloId) ?? item.modeloCodigo ?? `Modelo #${item.modeloId}`;
    if (
      !(await confirm({
        title: "Quitar línea",
        message: `¿Quitar ${item.cantidad} × ${label} de la orden? El monto total se recalculará automáticamente.`,
        destructive: true,
      }))
    ) {
      return;
    }
    setDeletingId(item.id);
    setError(null);
    try {
      await deleteCommercialInvoiceItem(invoiceId, item.id);
      toast.success("Línea eliminada.");
      await onChanged();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setDeletingId(null);
    }
  }

  const totalUnits = items.reduce((sum, it) => sum + it.cantidad, 0);
  const totalAmount = items.reduce(
    (sum, it) => sum + it.cantidad * it.precioUnitario,
    0,
  );

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-card-foreground">
            Equipos de la orden
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Modelos, cantidades y precios pactados. Soporte despachará los seriales según estas líneas.
          </p>
        </div>
        {items.length > 0 ? (
          <div className="rounded-lg bg-foreground/[0.04] px-3 py-1.5 text-right text-xs">
            <span className="text-muted">{totalUnits} unid. · </span>
            <span className="font-mono font-semibold text-card-foreground">
              {formatMoney(totalAmount)}
            </span>
          </div>
        ) : null}
      </div>

      {canModify ? (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="mt-4 grid gap-3 rounded-lg border border-border/80 bg-background/40 p-3 sm:grid-cols-[minmax(0,1.4fr)_6.5rem_8.5rem_auto] sm:items-end"
        >
          <div>
            <FieldLabel required>Modelo</FieldLabel>
            <SearchableSelect
              required
              value={modeloId}
              onChange={(value) => {
                setModeloId(value);
                if (!precio.trim()) {
                  const m = modelById.get(value);
                  if (m?.price != null) setPrecio(String(m.price));
                }
              }}
              options={modelOptions}
              disabled={saving}
              emptyLabel="Seleccionar modelo…"
              searchPlaceholder="Buscar modelo…"
              modalTitle="Seleccionar modelo"
              preloadOptions
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:contents">
            <label className="block">
              <FieldLabel required>Cantidad</FieldLabel>
              <input
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                required
                value={cantidad}
                disabled={saving}
                onChange={(event) => setCantidad(event.target.value)}
                className={cn(formFieldInputClass, "font-mono")}
              />
            </label>
            <label className="block">
              <FieldLabel required>Precio USD</FieldLabel>
              <input
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                required
                value={precio}
                disabled={saving}
                onChange={(event) => setPrecio(event.target.value)}
                className={cn(formFieldInputClass, "font-mono")}
                placeholder="0.00"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Plus className="size-3.5" aria-hidden />
            )}
            Agregar
          </button>
        </form>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          Aún no hay modelos cargados en esta orden.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {items.map((item) => {
            const dispatched = item.unidadesDespachadas ?? 0;
            const pending = item.unidadesPendientes ?? Math.max(0, item.cantidad - dispatched);
            const subtotal = item.cantidad * item.precioUnitario;
            const canRemove = canModify && dispatched === 0;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-card-foreground">
                    {modelLabel.get(item.modeloId) ??
                      item.modeloCodigo ??
                      `Modelo #${item.modeloId}`}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {item.cantidad} × {formatMoney(item.precioUnitario)} ·{" "}
                    <span
                      className={cn(
                        pending === 0
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-amber-700 dark:text-amber-300",
                      )}
                    >
                      {dispatched}/{item.cantidad} despachadas
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold text-card-foreground">
                    {formatMoney(subtotal)}
                  </span>
                  {canRemove ? (
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item)}
                      title="Quitar línea"
                      aria-label="Quitar línea"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-border text-muted transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-50"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="size-3.5" aria-hidden />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
