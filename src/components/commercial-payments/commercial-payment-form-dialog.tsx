"use client";

import { FormEvent, useId, useMemo, useState } from "react";
import { Banknote, Loader2, X } from "lucide-react";
import { CommercialInvoiceCollectionStatusBadge } from "@/components/commercial-invoices/commercial-invoice-badges";
import { PaymentReceiptScan } from "@/components/commercial-payments/payment-receipt-scan";
import { FieldLabel } from "@/components/ui/field-label";
import { FormDialogFooterBar } from "@/components/ui/form-dialog-footer";
import { NativeSelect } from "@/components/ui/native-select";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import { formatCommercialInvoiceTitle } from "@/lib/commercial-invoice-form";
import {
  COMMERCIAL_PAYMENT_METHOD_LABELS,
  commercialPaymentToFormValues,
  emptyCommercialPaymentForm,
} from "@/lib/commercial-payment-form";
import { formatMoney } from "@/lib/datetime-form";
import { zodFieldErrors } from "@/lib/form-zod";
import { commercialPaymentFormSchema } from "@/lib/schemas/commercial-payment-form-schema";
import {
  formFieldInputClass,
  formFieldTextareaClass,
} from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type { CommercialInvoiceResponse } from "@/types/commercial-invoice";
import {
  COMMERCIAL_PAYMENT_METHODS,
  type CommercialPaymentFormValues,
  type CommercialPaymentResponse,
  type PaymentCurrency,
} from "@/types/commercial-payment";

type CommercialPaymentFormDialogProps = {
  mode: "create" | "edit";
  payment?: CommercialPaymentResponse;
  defaultInvoiceId?: number | null;
  lockInvoice?: boolean;
  invoices: CommercialInvoiceResponse[];
  invoicesLoading?: boolean;
  open: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: CommercialPaymentFormValues) => void;
};

function CommercialPaymentFormDialogContent({
  mode,
  payment,
  defaultInvoiceId,
  lockInvoice = false,
  invoices,
  invoicesLoading = false,
  saving,
  error,
  onClose,
  onSubmit,
}: Omit<CommercialPaymentFormDialogProps, "open">) {
  const formId = useId();
  const titleId = useId();
  const [form, setForm] = useState<CommercialPaymentFormValues>(() =>
    mode === "edit" && payment
      ? commercialPaymentToFormValues(payment)
      : emptyCommercialPaymentForm(defaultInvoiceId),
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof CommercialPaymentFormValues, string>>
  >({});

  const selectedInvoice = useMemo(() => {
    const id = Number(form.facturaComercialId.trim());
    if (!Number.isInteger(id) || id <= 0) return null;
    return invoices.find((inv) => inv.id === id) ?? null;
  }, [invoices, form.facturaComercialId]);

  const invoiceOptions: SearchableSelectOption[] = useMemo(
    () =>
      invoices.map((inv) => ({
        value: String(inv.id),
        label: formatCommercialInvoiceTitle(inv),
        description: [
          inv.empresaNombre ?? inv.clienteComercialNombre,
          inv.montoTotal != null
            ? `${formatMoney(inv.paidAmountTotal)} / ${formatMoney(inv.montoTotal)}`
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
        badge: <CommercialInvoiceCollectionStatusBadge status={inv.estadoCobro} />,
        searchText: [
          String(inv.id),
          inv.numeroFactura,
          inv.empresaNombre,
          inv.empresaRif,
          inv.clienteComercialNombre,
        ]
          .filter(Boolean)
          .join(" "),
      })),
    [invoices],
  );

  const currency: PaymentCurrency = form.monedaOriginal === "VES" ? "VES" : "USD";

  function handleVesChange(nextVes: string, nextRate: string) {
    const vesNum = Number(nextVes.replace(",", "."));
    const rateNum = Number(nextRate.replace(",", "."));
    let computedUsd = form.monto;
    if (
      nextVes.trim() &&
      nextRate.trim() &&
      Number.isFinite(vesNum) &&
      Number.isFinite(rateNum) &&
      rateNum > 0
    ) {
      computedUsd = String(Math.round((vesNum / rateNum) * 100) / 100);
    }
    setForm((prev) => ({
      ...prev,
      montoOriginal: nextVes,
      tasaCambio: nextRate,
      monto: computedUsd,
    }));
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = commercialPaymentFormSchema.safeParse(form);
    const errors = zodFieldErrors(parsed);
    if (errors) {
      setFieldErrors(errors);
      return;
    }
    if (!parsed.success) return;
    setFieldErrors({});
    onSubmit(form);
  }

  const inputClass = formFieldInputClass;
  const disabled = saving || invoicesLoading;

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
              <h2
                id={titleId}
                className="flex items-center gap-2 text-base font-semibold leading-snug text-card-foreground sm:text-lg"
              >
                <Banknote className="size-5 text-accent" aria-hidden />
                {mode === "create" ? "Registrar pago" : "Editar pago"}
              </h2>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                El monto en USD se suma a la orden y genera facturas automáticamente si cubre equipos despachados.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg p-1.5 text-muted hover:bg-foreground/5 disabled:opacity-50"
              aria-label="Cerrar"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        <form
          id={formId}
          noValidate
          onSubmit={handleFormSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            {mode === "create" ? (
              <PaymentReceiptScan
                compact
                disabled={saving}
                onExtracted={(data) => {
                  setForm((prev) => ({
                    ...prev,
                    metodoBanco: data.metodoBanco ?? prev.metodoBanco,
                    referencia: data.referencia ?? prev.referencia,
                    monto: data.monto != null ? String(data.monto) : prev.monto,
                    cuentaDestino: data.cuentaDestino ?? prev.cuentaDestino,
                    fechaPago: data.fechaPago ?? prev.fechaPago,
                  }));
                  setFieldErrors({});
                }}
              />
            ) : null}

            {/* Orden */}
            <div className="block">
              <FieldLabel required>Orden</FieldLabel>
              {invoiceOptions.length > 0 ? (
                <SearchableSelect
                  value={form.facturaComercialId}
                  onChange={(facturaComercialId) => {
                    setForm((f) => ({
                      ...f,
                      facturaComercialId,
                      markInvoiceAsPaid: false,
                    }));
                    setFieldErrors((prev) => ({
                      ...prev,
                      facturaComercialId: undefined,
                    }));
                  }}
                  options={invoiceOptions}
                  disabled={disabled || lockInvoice}
                  loading={invoicesLoading}
                  required
                  preloadOptions
                  emptyLabel="Seleccionar orden"
                  searchPlaceholder="Buscar por orden o empresa…"
                  modalTitle="Orden"
                />
              ) : (
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={form.facturaComercialId}
                  disabled={disabled || lockInvoice}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, facturaComercialId: e.target.value }));
                    setFieldErrors((prev) => ({
                      ...prev,
                      facturaComercialId: undefined,
                    }));
                  }}
                  className={cn(inputClass, "font-mono")}
                  placeholder="ID de orden"
                />
              )}
              {fieldErrors.facturaComercialId ? (
                <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.facturaComercialId}
                </span>
              ) : null}
            </div>

            {/* Contexto rápido de la orden seleccionada */}
            {selectedInvoice ? (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-foreground/[0.025] p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted">Abonado / Total</span>
                  <p className="mt-0.5 font-mono font-semibold text-card-foreground">
                    {formatMoney(selectedInvoice.paidAmountTotal)}
                    {selectedInvoice.montoTotal != null
                      ? ` / ${formatMoney(selectedInvoice.montoTotal)}`
                      : ""}
                  </p>
                </div>
                <div>
                  <span className="text-muted">Bolsa p/ facturar</span>
                  <p className="mt-0.5 font-mono font-semibold text-card-foreground">
                    {formatMoney(selectedInvoice.saldoPorFacturar ?? 0)}
                  </p>
                </div>
                {selectedInvoice.montoMinimo != null &&
                selectedInvoice.montoMinimo > 0 ? (
                  <div className="col-span-2 sm:col-span-1">
                    <span className="text-muted">Mínimo para guía</span>
                    <p className="mt-0.5 font-mono font-semibold text-card-foreground">
                      {formatMoney(selectedInvoice.montoMinimo)}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Moneda + Método */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Moneda del pago</FieldLabel>
                <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-background p-1">
                  {(["USD", "VES"] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          monedaOriginal: curr,
                          ...(curr === "USD"
                            ? { montoOriginal: "", tasaCambio: "" }
                            : {}),
                        }))
                      }
                      className={cn(
                        "rounded-md py-1.5 text-xs font-medium transition",
                        currency === curr
                          ? "bg-accent text-accent-foreground shadow-xs"
                          : "text-muted hover:text-foreground",
                      )}
                    >
                      {curr === "USD" ? "Dólares (USD)" : "Bolívares (VES)"}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <FieldLabel required>Método / Banco</FieldLabel>
                <NativeSelect
                  required
                  value={form.metodoBanco}
                  disabled={disabled}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      metodoBanco: e.target
                        .value as CommercialPaymentFormValues["metodoBanco"],
                    }))
                  }
                >
                  {COMMERCIAL_PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {COMMERCIAL_PAYMENT_METHOD_LABELS[method]}
                    </option>
                  ))}
                </NativeSelect>
                {fieldErrors.metodoBanco ? (
                  <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.metodoBanco}
                  </span>
                ) : null}
              </label>
            </div>

            {currency === "VES" ? (
              <div className="grid gap-4 rounded-xl border border-border/80 bg-background/50 p-3 sm:grid-cols-2">
                <label className="block">
                  <FieldLabel>Monto en Bs. (VES)</FieldLabel>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={form.montoOriginal ?? ""}
                    disabled={disabled}
                    onChange={(e) =>
                      handleVesChange(e.target.value, form.tasaCambio ?? "")
                    }
                    className={cn(inputClass, "font-mono")}
                    placeholder="0.00"
                  />
                </label>
                <label className="block">
                  <FieldLabel>Tasa de cambio (Bs/USD)</FieldLabel>
                  <input
                    type="number"
                    min={0}
                    step="0.0001"
                    inputMode="decimal"
                    value={form.tasaCambio ?? ""}
                    disabled={disabled}
                    onChange={(e) =>
                      handleVesChange(form.montoOriginal ?? "", e.target.value)
                    }
                    className={cn(inputClass, "font-mono")}
                    placeholder="Ej. 52.40"
                  />
                </label>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <FieldLabel required>Monto (USD)</FieldLabel>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={form.monto}
                  disabled={disabled}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, monto: e.target.value }));
                    setFieldErrors((prev) => ({ ...prev, monto: undefined }));
                  }}
                  className={cn(inputClass, "font-mono")}
                  placeholder="0.00"
                />
                {fieldErrors.monto ? (
                  <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.monto}
                  </span>
                ) : null}
              </label>

              <label className="block">
                <FieldLabel>Fecha de pago</FieldLabel>
                <input
                  type="date"
                  value={form.fechaPago}
                  disabled={disabled}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, fechaPago: e.target.value }));
                    setFieldErrors((prev) => ({ ...prev, fechaPago: undefined }));
                  }}
                  className={inputClass}
                />
                {fieldErrors.fechaPago ? (
                  <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.fechaPago}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <FieldLabel>Referencia</FieldLabel>
                <input
                  type="text"
                  maxLength={100}
                  value={form.referencia}
                  disabled={disabled}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, referencia: e.target.value }));
                    setFieldErrors((prev) => ({
                      ...prev,
                      referencia: undefined,
                    }));
                  }}
                  className={cn(inputClass, "font-mono")}
                  placeholder="N° de operación o comprobante"
                />
                {fieldErrors.referencia ? (
                  <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.referencia}
                  </span>
                ) : null}
              </label>

              <label className="block">
                <FieldLabel>Cuenta destino</FieldLabel>
                <input
                  type="text"
                  maxLength={100}
                  value={form.cuentaDestino}
                  disabled={disabled}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, cuentaDestino: e.target.value }));
                    setFieldErrors((prev) => ({
                      ...prev,
                      cuentaDestino: undefined,
                    }));
                  }}
                  className={inputClass}
                  placeholder="Cuenta receptora, correo Zelle, wallet…"
                />
                {fieldErrors.cuentaDestino ? (
                  <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.cuentaDestino}
                  </span>
                ) : null}
              </label>
            </div>

            <label className="block">
              <FieldLabel>Notas</FieldLabel>
              <textarea
                rows={2}
                maxLength={500}
                value={form.notas}
                disabled={disabled}
                onChange={(e) => {
                  setForm((f) => ({ ...f, notas: e.target.value }));
                  setFieldErrors((prev) => ({ ...prev, notas: undefined }));
                }}
                className={formFieldTextareaClass}
                placeholder="Observaciones o detalles adicionales (opcional)"
              />
              {fieldErrors.notas ? (
                <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.notas}
                </span>
              ) : null}
            </label>
          </div>

          <div className="shrink-0 border-t border-border px-4 py-4 sm:px-6">
            <FormDialogFooterBar>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end [&_button]:w-full sm:[&_button]:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium text-muted hover:bg-foreground/5 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form={formId}
                  disabled={disabled}
                  className={cn(
                    "flex h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground",
                    disabled && "cursor-not-allowed opacity-70",
                  )}
                >
                  {saving && <Loader2 className="size-4 animate-spin" />}
                  {mode === "create" ? "Registrar pago" : "Guardar cambios"}
                </button>
              </div>
            </FormDialogFooterBar>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CommercialPaymentFormDialog({
  open,
  mode,
  payment,
  defaultInvoiceId,
  ...rest
}: CommercialPaymentFormDialogProps) {
  if (!open) return null;
  const dialogKey = `${mode}-${payment?.id ?? "new"}-${defaultInvoiceId ?? "none"}`;
  return (
    <CommercialPaymentFormDialogContent
      key={dialogKey}
      mode={mode}
      payment={payment}
      defaultInvoiceId={defaultInvoiceId}
      {...rest}
    />
  );
}
