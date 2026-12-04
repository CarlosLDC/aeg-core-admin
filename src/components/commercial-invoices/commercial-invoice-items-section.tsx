"use client";

import { FormEvent, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import { useToast } from "@/context/toast-provider";
import {
  createCommercialInvoiceItem,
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
  const [modeloId, setModeloId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [precio, setPrecio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modelOptions: SearchableSelectOption[] = useMemo(
    () =>
      models
        .map((model) => ({
          value: String(model.id),
          label: printerModelLabel(model),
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
      toast.success("Línea agregada.");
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
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-card-foreground">Líneas de precio</h3>
      <p className="mt-1 text-sm text-muted">
        Cada serial se factura al precio de la línea de su modelo. Las líneas quedan
        fijas después de agregarlas.
      </p>

      {canModify ? (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_7rem_9rem_auto] sm:items-end"
        >
          <div>
            <FieldLabel required>Modelo</FieldLabel>
            <SearchableSelect
              required
              value={modeloId}
              onChange={setModeloId}
              options={modelOptions}
              disabled={saving}
              emptyLabel="Seleccionar modelo…"
              searchPlaceholder="Buscar modelo…"
              modalTitle="Seleccionar modelo"
              preloadOptions
            />
          </div>
          <label className="block">
            <FieldLabel required>Cantidad</FieldLabel>
            <input
              type="number"
              min={1}
              step={1}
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
              required
              value={precio}
              disabled={saving}
              onChange={(event) => setPrecio(event.target.value)}
              className={cn(formFieldInputClass, "font-mono")}
              placeholder="0.00"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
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
          Aún no hay líneas de precio en esta orden.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                <th className="px-4 py-2.5 font-medium">Modelo</th>
                <th className="px-4 py-2.5 font-medium">Cantidad</th>
                <th className="px-4 py-2.5 font-medium">Precio unitario</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5 text-card-foreground">
                    {modelLabel.get(item.modeloId) ??
                      item.modeloCodigo ??
                      `Modelo #${item.modeloId}`}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted">{item.cantidad}</td>
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap text-card-foreground">
                    {formatMoney(item.precioUnitario)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
