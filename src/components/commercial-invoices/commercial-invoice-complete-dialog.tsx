"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { X } from "lucide-react";
import {
  CommercialInvoiceCollectionStatusBadge,
  CommercialInvoiceModalityBadge,
} from "@/components/commercial-invoices/commercial-invoice-badges";
import { FieldLabel } from "@/components/ui/field-label";
import { FormDialogFooter } from "@/components/ui/form-dialog-footer";
import {
  SearchableSelect,
  type SearchableSelectOption,
} from "@/components/ui/searchable-select";
import {
  formatCommercialInvoiceTitle,
  getCommercialInvoiceMissingFields,
  parseInvoiceAmount,
} from "@/lib/commercial-invoice-form";
import { getCommercialInvoicesErrorMessage } from "@/lib/commercial-invoices-api";
import { fetchCompanies } from "@/lib/companies-api";
import { formatMoney } from "@/lib/datetime-form";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import type {
  CommercialInvoiceCompleteRequest,
  CommercialInvoiceResponse,
} from "@/types/commercial-invoice";
import type { CompanyResponse } from "@/types/company";

type CommercialInvoiceCompleteDialogProps = {
  invoice: CommercialInvoiceResponse | null;
  open: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (body: CommercialInvoiceCompleteRequest) => void;
};

type CompleteFieldErrors = {
  numeroFactura?: string;
  montoTotal?: string;
  empresaId?: string;
};

/**
 * Modal enfocado en completar los campos faltantes de una orden comercial
 * sin pasar por la pantalla o formulario completo de edición.
 */
export function CommercialInvoiceCompleteDialog(
  props: CommercialInvoiceCompleteDialogProps,
) {
  if (!props.open || !props.invoice) return null;
  return (
    <CommercialInvoiceCompleteDialogContent
      key={props.invoice.id}
      {...props}
      invoice={props.invoice}
    />
  );
}

function CommercialInvoiceCompleteDialogContent({
  invoice,
  saving,
  error,
  onClose,
  onSubmit,
}: Omit<CommercialInvoiceCompleteDialogProps, "open" | "invoice"> & {
  invoice: CommercialInvoiceResponse;
}) {
  const formId = useId();
  const titleId = useId();
  const missing = getCommercialInvoiceMissingFields(invoice);

  const [numeroFactura, setNumeroFactura] = useState(
    invoice.numeroFactura?.trim() ?? "",
  );
  const [montoTotal, setMontoTotal] = useState(
    invoice.montoTotal != null ? String(invoice.montoTotal) : "",
  );
  const [empresaId, setEmpresaId] = useState(
    invoice.empresaId != null ? String(invoice.empresaId) : "",
  );
  const [fieldErrors, setFieldErrors] = useState<CompleteFieldErrors>({});

  const [companies, setCompanies] = useState<CompanyResponse[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(missing.missingEmpresa);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  useEffect(() => {
    if (!missing.missingEmpresa) return;
    let active = true;
    fetchCompanies()
      .then((list) => {
        if (!active) return;
        setCompanies(list);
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
  }, [missing.missingEmpresa]);

  const companyOptions: SearchableSelectOption[] = useMemo(
    () =>
      companies
        .map((c) => {
          const label = c.businessName?.trim() || c.rif;
          return {
            value: String(c.id),
            label,
            description: c.rif ? `RIF: ${c.rif}` : undefined,
            searchText: [String(c.id), c.businessName, c.rif]
              .filter(Boolean)
              .join(" "),
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [companies],
  );

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: CompleteFieldErrors = {};
    const body: CommercialInvoiceCompleteRequest = {};

    if (missing.missingNumeroFactura) {
      const trimmed = numeroFactura.trim();
      if (!trimmed) {
        nextErrors.numeroFactura = "El número de orden es obligatorio.";
      } else if (trimmed.length > 30) {
        nextErrors.numeroFactura = "Máximo 30 caracteres.";
      } else {
        body.numeroFactura = trimmed;
      }
    }

    if (missing.missingMontoTotal) {
      const trimmedAmount = montoTotal.trim();
      const parsed = parseInvoiceAmount(trimmedAmount);
      if (!trimmedAmount) {
        nextErrors.montoTotal = "El monto total es obligatorio.";
      } else if (parsed === "invalid" || parsed == null) {
        nextErrors.montoTotal = "Ingresa un monto numérico mayor o igual a 0.";
      } else {
        body.montoTotal = parsed;
      }
    }

    if (missing.missingEmpresa) {
      const parsedId = Number(empresaId.trim());
      if (!empresaId.trim() || !Number.isInteger(parsedId) || parsedId <= 0) {
        nextErrors.empresaId = "La empresa es obligatoria.";
      } else {
        body.empresaId = parsedId;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    onSubmit(body);
  }

  const displayError = error || catalogError;
  const companyName =
    invoice.empresaNombre?.trim() ||
    invoice.clienteComercialNombre?.trim() ||
    "—";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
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
      <div className="relative flex max-h-[min(92vh,100dvh)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xl">
        <div className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id={titleId}
                className="text-lg font-semibold text-card-foreground"
              >
                Completar orden
              </h2>
              <p className="mt-1 text-sm text-muted">
                Completa los datos faltantes para marcar esta orden como
                completada.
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
            {displayError ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {displayError}
              </p>
            ) : null}

            {/* Resumen compacto de datos ya cargados en la orden */}
            <div className="rounded-xl border border-border bg-background/60 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-card-foreground">
                  {companyName}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <CommercialInvoiceModalityBadge
                    modality={invoice.modalidad}
                  />
                  <CommercialInvoiceCollectionStatusBadge
                    status={invoice.estadoCobro}
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted">
                <span>
                  Orden #{invoice.id}
                  {!missing.missingNumeroFactura
                    ? ` · ${formatCommercialInvoiceTitle(invoice)}`
                    : ""}
                </span>
                {!missing.missingMontoTotal && invoice.montoTotal != null ? (
                  <span>Monto: {formatMoney(invoice.montoTotal)}</span>
                ) : null}
                <span>
                  {invoice.printerCount}{" "}
                  {invoice.printerCount === 1 ? "impresora" : "impresoras"}
                </span>
              </div>
            </div>

            <fieldset className="space-y-4 rounded-xl border border-border p-4">
              <legend className="px-1 text-sm font-semibold text-card-foreground">
                Campos faltantes
              </legend>

              {missing.missingEmpresa ? (
                <div className="block">
                  <FieldLabel required>Empresa</FieldLabel>
                  <SearchableSelect
                    required
                    value={empresaId}
                    onChange={(value) => {
                      setEmpresaId(value);
                      setFieldErrors((prev) => ({
                        ...prev,
                        empresaId: undefined,
                      }));
                    }}
                    options={companyOptions}
                    disabled={saving || catalogLoading}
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
              ) : null}

              {missing.missingNumeroFactura ? (
                <label className="block">
                  <FieldLabel required>Número de orden</FieldLabel>
                  <input
                    type="text"
                    maxLength={30}
                    autoFocus
                    value={numeroFactura}
                    disabled={saving}
                    onChange={(e) => {
                      setNumeroFactura(e.target.value);
                      setFieldErrors((prev) => ({
                        ...prev,
                        numeroFactura: undefined,
                      }));
                    }}
                    className={cn(formFieldInputClass, "font-mono")}
                    placeholder="FAC-000123"
                  />
                  {fieldErrors.numeroFactura ? (
                    <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.numeroFactura}
                    </span>
                  ) : null}
                </label>
              ) : null}

              {missing.missingMontoTotal ? (
                <label className="block">
                  <FieldLabel required>Monto total</FieldLabel>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    autoFocus={!missing.missingNumeroFactura}
                    value={montoTotal}
                    disabled={saving}
                    onChange={(e) => {
                      setMontoTotal(e.target.value);
                      setFieldErrors((prev) => ({
                        ...prev,
                        montoTotal: undefined,
                      }));
                    }}
                    className={cn(formFieldInputClass, "font-mono")}
                    placeholder="Ej. 900.00"
                  />
                  {fieldErrors.montoTotal ? (
                    <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.montoTotal}
                    </span>
                  ) : null}
                </label>
              ) : null}
            </fieldset>
          </div>

          <div className="shrink-0 border-t border-border px-4 py-4 sm:px-6">
            <FormDialogFooter
              mode="edit"
              saving={saving}
              submitDisabled={catalogLoading}
              onClose={onClose}
              saveLabel="Completar orden"
            />
          </div>
        </form>
      </div>
    </div>
  );
}
