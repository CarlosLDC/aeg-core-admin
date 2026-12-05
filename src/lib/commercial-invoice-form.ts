import { parseNonNegativeDecimal } from "@/lib/datetime-form";
import type { CommercialInvoiceItemRequest } from "@/types/commercial-billing";
import {
  BILLING_STRATEGIES,
  COMMERCIAL_INVOICE_COLLECTION_STATUSES,
  COMMERCIAL_INVOICE_MODALITIES,
  type BillingStrategy,
  type CommercialInvoiceCollectionStatus,
  type CommercialInvoiceFormItemRow,
  type CommercialInvoiceFormValues,
  type CommercialInvoiceModality,
  type CommercialInvoiceRequest,
  type CommercialInvoiceResponse,
  type OrderOperationalStage,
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

export const BILLING_STRATEGY_LABELS: Record<BillingStrategy, string> = {
  FIFO: "FIFO (orden de guía)",
  GREEDY: "Greedy (aprovechar saldo)",
};

export const BILLING_STRATEGY_DESCRIPTIONS: Record<BillingStrategy, string> = {
  FIFO: "Factura los seriales en el mismo orden en que se despacharon. Si el siguiente no cabe en el saldo, espera.",
  GREEDY:
    "Elige primero los equipos de mayor precio que quepan en el saldo para emitir facturas sin quedar bloqueado.",
};

export const ORDER_STAGE_LABELS: Record<OrderOperationalStage, string> = {
  BORRADOR: "Sin equipos",
  ESPERANDO_PAGO_MINIMO: "Esperando pago mínimo",
  LISTA_DESPACHO: "Lista para despachar",
  EN_COBRANZA: "En cobranza",
  POR_NUMERAR: "Por numerar SENIAT",
  COMPLETADA: "Completada",
};

export const ORDER_STAGE_OWNER: Record<
  OrderOperationalStage,
  "Finanzas" | "Soporte" | null
> = {
  BORRADOR: "Finanzas",
  ESPERANDO_PAGO_MINIMO: "Finanzas",
  LISTA_DESPACHO: "Soporte",
  EN_COBRANZA: "Finanzas",
  POR_NUMERAR: "Finanzas",
  COMPLETADA: null,
};

export function resolveOrderStage(
  invoice: Partial<CommercialInvoiceResponse>,
): OrderOperationalStage {
  if (invoice.etapaOperativa) return invoice.etapaOperativa;
  const units = invoice.unidadesTotales ?? 0;
  const dispatched = invoice.unidadesDespachadas ?? 0;
  const billed = invoice.unidadesFacturadas ?? 0;
  const unnumbered = invoice.facturasSinNumeroCount ?? 0;
  if (units === 0 && (invoice.montoTotal == null || invoice.montoTotal <= 0)) {
    return "BORRADOR";
  }
  const paid = invoice.paidAmountTotal ?? 0;
  const minRequired = invoice.montoMinimo ?? 0;
  if (minRequired > 0 && paid < minRequired && dispatched === 0) {
    return "ESPERANDO_PAGO_MINIMO";
  }
  if (units > 0 && dispatched < units && (invoice.puedeDespachar ?? paid >= minRequired)) {
    return "LISTA_DESPACHO";
  }
  if (unnumbered > 0) return "POR_NUMERAR";
  if (units > 0 && billed < units) return "EN_COBRANZA";
  if (invoice.estadoCobro === "PAGADO" && unnumbered === 0) return "COMPLETADA";
  return "EN_COBRANZA";
}

export function formatCommercialInvoiceTitle(invoice: {
  id: number;
  numeroFactura?: string | null;
}): string {
  const numero = invoice.numeroFactura?.trim();
  if (numero) {
    return numero;
  }
  return `Orden #${invoice.id}`;
}

export const parseInvoiceAmount = parseNonNegativeDecimal;

export function emptyOrderItemRow(): CommercialInvoiceFormItemRow {
  return { modeloId: "", cantidad: "1", precioUnitario: "" };
}

export const emptyCommercialInvoiceForm = (): CommercialInvoiceFormValues => ({
  numeroFactura: "",
  empresaId: "",
  modalidad: "VENTA",
  estadoCobro: "PENDIENTE_PAGO",
  montoTotal: "",
  facturacionAutomatica: true,
  montoMinimo: "",
  unidadesMinimas: "",
  estrategiaFacturacion: "FIFO",
  notas: "",
  items: [emptyOrderItemRow()],
});

export function commercialInvoiceToFormValues(
  invoice: CommercialInvoiceResponse,
): CommercialInvoiceFormValues {
  const estrategia =
    invoice.estrategiaFacturacion &&
    BILLING_STRATEGIES.includes(invoice.estrategiaFacturacion)
      ? invoice.estrategiaFacturacion
      : "FIFO";
  return {
    numeroFactura: invoice.numeroFactura ?? "",
    empresaId: invoice.empresaId != null ? String(invoice.empresaId) : "",
    modalidad: COMMERCIAL_INVOICE_MODALITIES.includes(invoice.modalidad)
      ? invoice.modalidad
      : "VENTA",
    estadoCobro: COMMERCIAL_INVOICE_COLLECTION_STATUSES.includes(invoice.estadoCobro)
      ? invoice.estadoCobro
      : "PENDIENTE_PAGO",
    montoTotal: invoice.montoTotal != null ? String(invoice.montoTotal) : "",
    facturacionAutomatica: invoice.facturacionAutomatica !== false,
    montoMinimo: invoice.montoMinimo != null ? String(invoice.montoMinimo) : "",
    unidadesMinimas:
      invoice.unidadesMinimas != null ? String(invoice.unidadesMinimas) : "",
    estrategiaFacturacion: estrategia,
    notas: invoice.notas ?? "",
    items: [],
  };
}

function parseOptionalId(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function computeOrderItemsSummary(
  rows: CommercialInvoiceFormItemRow[],
): { totalUnits: number; totalAmount: number; validCount: number } {
  let totalUnits = 0;
  let totalAmount = 0;
  let validCount = 0;
  for (const row of rows) {
    const modelId = parseOptionalId(row.modeloId);
    const qty = Number(row.cantidad.trim());
    const price = parseInvoiceAmount(row.precioUnitario);
    if (
      modelId != null &&
      Number.isInteger(qty) &&
      qty > 0 &&
      price !== "invalid" &&
      price != null
    ) {
      validCount += 1;
      totalUnits += qty;
      totalAmount += qty * price;
    }
  }
  return {
    totalUnits,
    totalAmount: Math.round(totalAmount * 100) / 100,
    validCount,
  };
}

export function estimateMinimumAmountFromUnits(
  rows: CommercialInvoiceFormItemRow[],
  unitsText: string,
): number | null {
  const units = Number(unitsText.trim());
  if (!unitsText.trim() || !Number.isInteger(units) || units <= 0) return null;
  const expanded: number[] = [];
  for (const row of rows) {
    const qty = Number(row.cantidad.trim());
    const price = parseInvoiceAmount(row.precioUnitario);
    if (
      parseOptionalId(row.modeloId) != null &&
      Number.isInteger(qty) &&
      qty > 0 &&
      price !== "invalid" &&
      price != null
    ) {
      for (let i = 0; i < qty; i += 1) expanded.push(price);
    }
  }
  if (expanded.length === 0) return null;
  expanded.sort((a, b) => a - b);
  const count = Math.min(units, expanded.length);
  let sum = 0;
  for (let i = 0; i < count; i += 1) sum += expanded[i]!;
  return Math.round(sum * 100) / 100;
}

export function toCommercialInvoiceRequest(
  values: CommercialInvoiceFormValues,
  options?: { includeItems?: boolean },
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

  const parsedMontoMinimo = parseInvoiceAmount(values.montoMinimo);
  if (parsedMontoMinimo === "invalid") {
    return "El monto mínimo debe ser un número mayor o igual a 0.";
  }

  const unitsTrimmed = values.unidadesMinimas.trim();
  let parsedUnidadesMinimas: number | null = null;
  if (unitsTrimmed) {
    const num = Number(unitsTrimmed);
    if (!Number.isInteger(num) || num < 0) {
      return "Las unidades mínimas deben ser un entero mayor o igual a 0.";
    }
    parsedUnidadesMinimas = num;
  }

  const estrategia: BillingStrategy = BILLING_STRATEGIES.includes(
    values.estrategiaFacturacion,
  )
    ? values.estrategiaFacturacion
    : "FIFO";

  const notas = values.notas.trim() || null;

  let parsedItems: CommercialInvoiceItemRequest[] | undefined;
  if (options?.includeItems) {
    const nonEmptyRows = (values.items ?? []).filter(
      (row) =>
        row.modeloId.trim() !== "" ||
        row.precioUnitario.trim() !== "" ||
        (row.cantidad.trim() !== "" && row.cantidad.trim() !== "1"),
    );
    if (nonEmptyRows.length > 0) {
      const list: CommercialInvoiceItemRequest[] = [];
      for (let i = 0; i < nonEmptyRows.length; i += 1) {
        const row = nonEmptyRows[i]!;
        const modeloId = parseOptionalId(row.modeloId);
        if (modeloId == null) {
          return `Selecciona un modelo en la línea ${i + 1}.`;
        }
        const qty = Number(row.cantidad.trim());
        if (!Number.isInteger(qty) || qty < 1) {
          return `La cantidad de la línea ${i + 1} debe ser al menos 1.`;
        }
        const price = parseInvoiceAmount(row.precioUnitario);
        if (price === "invalid" || price == null) {
          return `Ingresa un precio unitario válido en la línea ${i + 1}.`;
        }
        list.push({
          modeloId,
          cantidad: qty,
          precioUnitario: price,
        });
      }
      parsedItems = list;
    }
  }

  const computedTotalFromItems =
    parsedItems && parsedItems.length > 0
      ? Math.round(
          parsedItems.reduce(
            (sum, item) => sum + item.cantidad * item.precioUnitario,
            0,
          ) * 100,
        ) / 100
      : null;

  return {
    numeroFactura: numeroFactura || null,
    empresaId,
    modalidad: values.modalidad,
    estadoCobro: values.estadoCobro,
    montoTotal: computedTotalFromItems ?? parsedMontoTotal,
    montoMinimo: parsedMontoMinimo,
    unidadesMinimas: parsedUnidadesMinimas,
    facturacionAutomatica: values.facturacionAutomatica,
    estrategiaFacturacion: estrategia,
    notas,
    ...(parsedItems && parsedItems.length > 0 ? { items: parsedItems } : {}),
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
