import { parseNonNegativeDecimal } from "@/lib/datetime-form";
import {
  COMMERCIAL_INVOICE_COLLECTION_STATUSES,
  COMMERCIAL_INVOICE_MODALITIES,
  type CommercialInvoiceCollectionStatus,
  type CommercialInvoiceFormValues,
  type CommercialInvoiceModality,
  type CommercialInvoiceRequest,
  type CommercialInvoiceResponse,
} from "@/types/commercial-invoice";

export const COMMERCIAL_INVOICE_MODALITY_LABELS: Record<
  CommercialInvoiceModality,
  string
> = {
  VENTA: "Venta",
  CONSIGNACION: "Consignación",
  DONACION_REGALO: "Donación / Regalo",
  PRESTAMO: "Préstamo",
  MUESTRA_SENIAT: "Muestra SENIAT",
};

export const COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS: Record<
  CommercialInvoiceCollectionStatus,
  string
> = {
  PAGADO: "Pagado",
  PAGO_PARCIAL: "Pago parcial",
  DEBE_IVA: "Debe IVA",
  PENDIENTE_PAGO: "Pendiente de pago",
  POR_FACTURAR: "Por facturar",
  SIN_CARGO: "Sin cargo",
};

export function formatCommercialInvoiceTitle(invoice: {
  id: number;
  numeroFactura?: string | null;
}): string {
  const numero = invoice.numeroFactura?.trim();
  if (numero) {
    return numero;
  }
  return "Sin número";
}

export const parseInvoiceAmount = parseNonNegativeDecimal;

export const emptyCommercialInvoiceForm = (): CommercialInvoiceFormValues => ({
  numeroFactura: "",
  empresaId: "",
  modalidad: "VENTA",
  estadoCobro: "PAGADO",
  montoTotal: "",
  facturacionAutomatica: false,
  montoMinimo: "",
});

export function commercialInvoiceToFormValues(
  invoice: CommercialInvoiceResponse,
): CommercialInvoiceFormValues {
  return {
    numeroFactura: invoice.numeroFactura ?? "",
    empresaId: invoice.empresaId != null ? String(invoice.empresaId) : "",
    modalidad: COMMERCIAL_INVOICE_MODALITIES.includes(invoice.modalidad)
      ? invoice.modalidad
      : "VENTA",
    estadoCobro: COMMERCIAL_INVOICE_COLLECTION_STATUSES.includes(invoice.estadoCobro)
      ? invoice.estadoCobro
      : "PAGADO",
    montoTotal: invoice.montoTotal != null ? String(invoice.montoTotal) : "",
    facturacionAutomatica: Boolean(invoice.facturacionAutomatica),
    montoMinimo: invoice.montoMinimo != null ? String(invoice.montoMinimo) : "",
  };
}

function parseOptionalId(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function toCommercialInvoiceRequest(
  values: CommercialInvoiceFormValues,
): CommercialInvoiceRequest | string {
  const numeroFactura = values.numeroFactura.trim();
  if (numeroFactura.length > 30) {
    return "El número de orden no puede superar los 30 caracteres.";
  }

  const empresaId = parseOptionalId(values.empresaId);
  if (empresaId == null) {
    return "La empresa es obligatoria.";
  }

  if (!COMMERCIAL_INVOICE_MODALITIES.includes(values.modalidad)) {
    return "Modalidad no válida.";
  }
  if (!COMMERCIAL_INVOICE_COLLECTION_STATUSES.includes(values.estadoCobro)) {
    return "Estado de cobro no válido.";
  }

  const parsedMontoTotal = parseInvoiceAmount(values.montoTotal);
  if (parsedMontoTotal === "invalid") {
    return "El monto total debe ser un número mayor o igual a 0.";
  }

  return {
    numeroFactura: numeroFactura || null,
    empresaId,
    modalidad: values.modalidad,
    estadoCobro: values.estadoCobro,
    montoTotal: parsedMontoTotal,
  };
}

/** Determina si la orden cuenta con todos los campos clave requeridos por Finanzas. */
export function isCommercialInvoiceCompleted(
  invoice: Pick<
    CommercialInvoiceResponse,
    "completada" | "numeroFactura" | "montoTotal" | "empresaId"
  > & { facturacionAutomatica?: boolean },
): boolean {
  if (invoice.facturacionAutomatica) {
    return invoice.montoTotal != null && invoice.empresaId != null;
  }
  if (typeof invoice.completada === "boolean") {
    return invoice.completada;
  }
  return (
    Boolean(invoice.numeroFactura?.trim()) &&
    invoice.montoTotal != null &&
    invoice.empresaId != null
  );
}

/** Indica qué campos clave le faltan por llenar a una orden comercial. */
export function getCommercialInvoiceMissingFields(
  invoice: Pick<
    CommercialInvoiceResponse,
    "numeroFactura" | "montoTotal" | "empresaId"
  > & { facturacionAutomatica?: boolean },
): {
  missingNumeroFactura: boolean;
  missingMontoTotal: boolean;
  missingEmpresa: boolean;
} {
  return {
    missingNumeroFactura: invoice.facturacionAutomatica
      ? false
      : !invoice.numeroFactura?.trim(),
    missingMontoTotal: invoice.montoTotal == null,
    missingEmpresa: invoice.empresaId == null,
  };
}
