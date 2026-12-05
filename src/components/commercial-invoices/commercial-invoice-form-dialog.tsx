"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { FormDialogFooter } from "@/components/ui/form-dialog-footer";
import { NativeSelect } from "@/components/ui/native-select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import {
  BILLING_STRATEGY_DESCRIPTIONS,
  BILLING_STRATEGY_LABELS,
  COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS,
  COMMERCIAL_INVOICE_MODALITY_LABELS,
  commercialInvoiceToFormValues,
  computeOrderItemsSummary,
  emptyCommercialInvoiceForm,
  emptyOrderItemRow,
  estimateMinimumAmountFromUnits,
} from "@/lib/commercial-invoice-form";
import { getCommercialInvoicesErrorMessage } from "@/lib/commercial-invoices-api";
import { fetchCompanies } from "@/lib/companies-api";
import { formatMoney } from "@/lib/datetime-form";
import { zodFieldErrors } from "@/lib/form-zod";
import { printerModelLabel } from "@/lib/printer-form";
import { fetchPrinterModels } from "@/lib/printer-models-api";
import { commercialInvoiceFormSchema } from "@/lib/schemas/commercial-invoice-form-schema";
import {
  formFieldInputClass,
  formFieldTextareaClass,
} from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import {
  BILLING_STRATEGIES,
  COMMERCIAL_INVOICE_COLLECTION_STATUSES,
  COMMERCIAL_INVOICE_MODALITIES,
  type BillingStrategy,
  type CommercialInvoiceFormItemRow,
  type CommercialInvoiceFormValues,
  type CommercialInvoiceResponse,
} from "@/types/commercial-invoice";
import type { CompanyResponse } from "@/types/company";
import type { PrinterModelResponse } from "@/types/printer-model";

type CommercialInvoiceFormDialogProps = {
  mode: "create" | "edit";
  invoice?: CommercialInvoiceResponse;
  defaultEmpresaId?: number | null;
  lockEmpresa?: boolean;
  open: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: CommercialInvoiceFormValues) => void;
};

export function CommercialInvoiceFormDialog(props: CommercialInvoiceFormDialogProps) {
  if (!props.open) return null;
  return <CommercialInvoiceFormDialogContent {...props} />;
}

function CommercialInvoiceFormDialogContent({
  mode,
  invoice,
  defaultEmpresaId,
  lockEmpresa = false,
  saving,
  error,
  onClose,
  onSubmit,
}: Omit<CommercialInvoiceFormDialogProps, "open">) {
  const formId = useId();
  const titleId = useId();
  const [form, setForm] = useState<CommercialInvoiceFormValues>(() => {
    if (mode === "edit" && invoice) {
      return commercialInvoiceToFormValues(invoice);
    }
    const base = emptyCommercialInvoiceForm();
    if (defaultEmpresaId != null && defaultEmpresaId > 0) {
      base.empresaId = String(defaultEmpresaId);
    }
    return base;
  });
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof CommercialInvoiceFormValues, string>>
  >({});
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(
    mode === "edit" && Boolean(invoice?.numeroFactura?.trim()),
  );

  const [companies, setCompanies] = useState<CompanyResponse[]>([]);
  const [models, setModels] = useState<PrinterModelResponse[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCompanies(),
      mode === "create" ? fetchPrinterModels().catch(() => []) : Promise.resolve([]),
    ])
      .then(([companyList, modelList]) => {
        if (!active) return;
        setCompanies(companyList);
        setModels(modelList);
        setCatalogError(null);
      })
      .catch((err) => {
        if (!active) return;
        setCatalogError(getCommercialInvoicesErrorMessage(err));
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const companyOptions: SearchableSelectOption[] = useMemo(
    () =>
      companies
        .map((c) => {
          const label = c.businessName?.trim() || c.rif;
          return {
            value: String(c.id),
            label,
            description: c.rif ? `RIF: ${c.rif}` : undefined,
            searchText: [String(c.id), c.businessName, c.rif].filter(Boolean).join(" "),
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [companies],
  );

  const modelById = useMemo(
    () => new Map(models.map((m) => [String(m.id), m])),
    [models],
  );

  const modelOptions: SearchableSelectOption[] = useMemo(
    () =>
      models
        .map((m) => ({
          value: String(m.id),
          label: printerModelLabel(m),
          description:
            m.price != null ? `Precio sugerido: ${formatMoney(m.price)}` : undefined,
          searchText: [m.modelCode, m.serialPrefix].filter(Boolean).join(" "),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [models],
  );

  const itemsSummary = useMemo(
    () => computeOrderItemsSummary(form.items),
    [form.items],
  );

  const estimatedMinUsd = useMemo(
    () => estimateMinimumAmountFromUnits(form.items, form.unidadesMinimas),
    [form.items, form.unidadesMinimas],
  );

  function updateItemRow(
    index: number,
    patch: Partial<CommercialInvoiceFormItemRow>,
  ) {
    setItemsError(null);
    setForm((current) => ({
      ...current,
      items: current.items.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.modeloId && !row.precioUnitario.trim()) {
          const model = modelById.get(patch.modeloId);
          if (model?.price != null) {
            next.precioUnitario = String(model.price);
          }
        }
        return next;
      }),
    }));
  }

  function addItemRow() {
    setForm((current) => ({
      ...current,
      items: [...current.items, emptyOrderItemRow()],
    }));
  }

  function removeItemRow(index: number) {
    setItemsError(null);
    setForm((current) => ({
      ...current,
      items:
        current.items.length <= 1
          ? [emptyOrderItemRow()]
          : current.items.filter((_, idx) => idx !== index),
    }));
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = commercialInvoiceFormSchema.safeParse(form);
    const errors = zodFieldErrors(parsed);
    if (errors) {
      setFieldErrors(errors);
      return;
    }
    if (!parsed.success) return;

    if (mode === "create") {
      const filledRows = form.items.filter(
        (r) =>
          r.modeloId.trim() !== "" ||
          r.precioUnitario.trim() !== "" ||
          (r.cantidad.trim() !== "" && r.cantidad.trim() !== "1"),
      );
      if (filledRows.length === 0 && !form.montoTotal.trim()) {
        setItemsError(
          "Agrega al menos un modelo con cantidad y precio (o indica un monto total).",
        );
        return;
      }
      for (let i = 0; i < filledRows.length; i += 1) {
        const row = filledRows[i]!;
        if (!row.modeloId.trim()) {
          setItemsError(`Selecciona un modelo en la fila ${i + 1}.`);
          return;
        }
        const qty = Number(row.cantidad.trim());
        if (!Number.isInteger(qty) || qty < 1) {
          setItemsError(`Cantidad inválida en la fila ${i + 1}.`);
          return;
        }
        const price = Number(row.precioUnitario.replace(",", "."));
        if (!row.precioUnitario.trim() || !Number.isFinite(price) || price < 0) {
          setItemsError(`Precio unitario inválido en la fila ${i + 1}.`);
          return;
        }
      }
    }

    setFieldErrors({});
    setItemsError(null);
    onSubmit(form);
  }

  const disabled = saving || catalogLoading;
  const inputClass = formFieldInputClass;
  const displayError = error || catalogError || itemsError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Cerrar"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(94dvh,100dvh)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl">
        <div className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold text-card-foreground">
                {mode === "create" ? "Nueva orden" : "Editar orden"}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {mode === "create"
                  ? "Define los modelos, cantidades y el pago mínimo. Al cubrirse el mínimo, Soporte podrá despachar los seriales."
                  : "Actualiza empresa, mínimo inicial, estrategia de facturación o notas."}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Cerrar"
              className="rounded-lg p-1.5 text-muted hover:bg-foreground/5 disabled:opacity-50"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        <form
          id={formId}
          onSubmit={handleFormSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
            {displayError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {displayError}
              </p>
            )}

            {/* 1. Empresa */}
            <div className="block">
              <FieldLabel required>Empresa</FieldLabel>
              <SearchableSelect
                required
                value={form.empresaId}
                onChange={(empresaId) => {
                  setForm((f) => ({ ...f, empresaId }));
                  setFieldErrors((prev) => ({ ...prev, empresaId: undefined }));
                }}
                options={companyOptions}
                disabled={disabled || lockEmpresa}
                loading={catalogLoading}
                emptyLabel="Seleccionar empresa…"
                searchPlaceholder="Buscar empresa o RIF…"
                modalTitle="Seleccionar empresa"
                preloadOptions
              />
              {fieldErrors.empresaId ? (
                <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.empresaId}
                </span>
              ) : null}
            </div>

            {/* 2. Equipos de la orden (inline al crear) */}
            {mode === "create" ? (
              <fieldset className="space-y-3 rounded-xl border border-border p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-sm font-semibold text-card-foreground">
                    Equipos solicitados
                  </legend>
                  <button
                    type="button"
                    onClick={addItemRow}
                    disabled={disabled}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-card-foreground transition hover:bg-foreground/5 disabled:opacity-50"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Otro modelo
                  </button>
                </div>

                <div className="space-y-3">
                  {form.items.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2.5 rounded-lg border border-border/80 bg-background/50 p-3 sm:grid-cols-[minmax(0,1.5fr)_5.5rem_7.5rem_auto] sm:items-end"
                    >
                      <div className="min-w-0">
                        <FieldLabel>Modelo</FieldLabel>
                        <SearchableSelect
                          value={row.modeloId}
                          onChange={(modeloId) => updateItemRow(idx, { modeloId })}
                          options={modelOptions}
                          disabled={disabled}
                          loading={catalogLoading}
                          emptyLabel="Elegir modelo…"
                          searchPlaceholder="Buscar modelo…"
                          modalTitle="Modelo fiscal"
                          preloadOptions
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 sm:contents">
                        <label className="block">
                          <FieldLabel>Cant.</FieldLabel>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            value={row.cantidad}
                            disabled={disabled}
                            onChange={(e) =>
                              updateItemRow(idx, { cantidad: e.target.value })
                            }
                            className={cn(inputClass, "font-mono")}
                          />
                        </label>
                        <label className="block">
                          <FieldLabel>Precio USD</FieldLabel>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            value={row.precioUnitario}
                            disabled={disabled}
                            onChange={(e) =>
                              updateItemRow(idx, { precioUnitario: e.target.value })
                            }
                            className={cn(inputClass, "font-mono")}
                            placeholder="1000.00"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end sm:block">
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          disabled={disabled}
                          aria-label={`Quitar fila ${idx + 1}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border text-muted transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-40"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {itemsSummary.validCount > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-foreground/[0.03] px-3 py-2 text-xs">
                    <span className="text-muted">
                      Total:{" "}
                      <strong className="font-semibold text-card-foreground">
                        {itemsSummary.totalUnits}{" "}
                        {itemsSummary.totalUnits === 1 ? "equipo" : "equipos"}
                      </strong>
                    </span>
                    <span className="font-mono text-sm font-semibold text-card-foreground">
                      {formatMoney(itemsSummary.totalAmount)}
                    </span>
                  </div>
                ) : null}
              </fieldset>
            ) : null}

            {/* 3. Mínimo inicial y Estrategia de facturación */}
            <fieldset className="space-y-4 rounded-xl border border-border p-3.5 sm:p-4">
              <legend className="px-1 text-sm font-semibold text-card-foreground">
                Mínimo para despachar y facturación inteligente
              </legend>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <FieldLabel>Mínimo en unidades</FieldLabel>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={form.unidadesMinimas}
                    disabled={saving}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, unidadesMinimas: e.target.value }));
                      setFieldErrors((prev) => ({
                        ...prev,
                        unidadesMinimas: undefined,
                      }));
                    }}
                    className={cn(inputClass, "font-mono")}
                    placeholder="Ej. 2"
                  />
                  {estimatedMinUsd != null && !form.montoMinimo.trim() ? (
                    <span className="mt-1 block text-xs text-muted">
                      Equivale a {formatMoney(estimatedMinUsd)} para habilitar la guía.
                    </span>
                  ) : (
                    <span className="mt-1 block text-xs text-muted">
                      Cuántos equipos deben pagarse antes de generar la guía.
                    </span>
                  )}
                  {fieldErrors.unidadesMinimas ? (
                    <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.unidadesMinimas}
                    </span>
                  ) : null}
                </label>

                <label className="block">
                  <FieldLabel>o Monto mínimo (USD)</FieldLabel>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={form.montoMinimo}
                    disabled={saving}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, montoMinimo: e.target.value }));
                      setFieldErrors((prev) => ({ ...prev, montoMinimo: undefined }));
                    }}
                    className={cn(inputClass, "font-mono")}
                    placeholder={
                      estimatedMinUsd != null
                        ? String(estimatedMinUsd)
                        : "Opcional (0 = sin mínimo)"
                    }
                  />
                  <span className="mt-1 block text-xs text-muted">
                    Déjalo vacío para calcularlo desde las unidades mínimas.
                  </span>
                  {fieldErrors.montoMinimo ? (
                    <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.montoMinimo}
                    </span>
                  ) : null}
                </label>
              </div>

              <div>
                <FieldLabel>Estrategia de facturación</FieldLabel>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  {BILLING_STRATEGIES.map((strategy: BillingStrategy) => {
                    const active = form.estrategiaFacturacion === strategy;
                    return (
                      <button
                        key={strategy}
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          setForm((f) => ({ ...f, estrategiaFacturacion: strategy }))
                        }
                        className={cn(
                          "rounded-lg border p-3 text-left transition",
                          active
                            ? "border-accent bg-accent/10 text-card-foreground"
                            : "border-border bg-background text-muted hover:bg-foreground/[0.03]",
                        )}
                      >
                        <p className="text-xs font-semibold text-card-foreground">
                          {BILLING_STRATEGY_LABELS[strategy]}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-muted">
                          {BILLING_STRATEGY_DESCRIPTIONS[strategy]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            {/* 4. Modalidad y Notas */}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <FieldLabel>Modalidad</FieldLabel>
                <NativeSelect
                  value={form.modalidad}
                  disabled={saving}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      modalidad: e.target
                        .value as CommercialInvoiceFormValues["modalidad"],
                    }))
                  }
                >
                  {COMMERCIAL_INVOICE_MODALITIES.map((modality) => (
                    <option key={modality} value={modality}>
                      {COMMERCIAL_INVOICE_MODALITY_LABELS[modality]}
                    </option>
                  ))}
                </NativeSelect>
              </label>

              <label className="block">
                <FieldLabel>Notas</FieldLabel>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.notas}
                  disabled={saving}
                  onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
                  className={formFieldTextareaClass}
                  placeholder="Condiciones, acuerdos o referencia interna…"
                />
              </label>
            </div>

            {/* 5. Ajustes opcionales / legado (colapsable) */}
            <div className="rounded-xl border border-border/80 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between text-left text-xs font-medium text-muted hover:text-card-foreground"
              >
                <span>Opciones avanzadas (referencia interna, estado manual)</span>
                <span>{showAdvanced ? "Ocultar" : "Mostrar"}</span>
              </button>

              {showAdvanced ? (
                <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-3">
                  <label className="block">
                    <FieldLabel>Número de orden</FieldLabel>
                    <input
                      type="text"
                      maxLength={30}
                      value={form.numeroFactura}
                      disabled={saving}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, numeroFactura: e.target.value }))
                      }
                      className={cn(inputClass, "font-mono")}
                      placeholder="Opcional"
                    />
                  </label>

                  <label className="block">
                    <FieldLabel>Monto total</FieldLabel>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      value={form.montoTotal}
                      disabled={saving || (mode === "create" && itemsSummary.validCount > 0)}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, montoTotal: e.target.value }))
                      }
                      className={cn(inputClass, "font-mono")}
                      placeholder={
                        itemsSummary.validCount > 0
                          ? String(itemsSummary.totalAmount)
                          : "Auto desde equipos"
                      }
                    />
                  </label>

                  <label className="block">
                    <FieldLabel>Estado de cobro</FieldLabel>
                    <NativeSelect
                      value={form.estadoCobro}
                      disabled={saving}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          estadoCobro: e.target
                            .value as CommercialInvoiceFormValues["estadoCobro"],
                        }))
                      }
                    >
                      {COMMERCIAL_INVOICE_COLLECTION_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                </div>
              ) : null}
            </div>
          </div>

          <div className="shrink-0 border-t border-border px-4 py-4 sm:px-6">
            <FormDialogFooter
              mode={mode}
              saving={saving}
              submitDisabled={catalogLoading}
              onClose={onClose}
              createLabel="Crear orden"
              saveLabel="Guardar cambios"
            />
          </div>
        </form>
      </div>
    </div>
  );
}
