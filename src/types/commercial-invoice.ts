import type { CommercialInvoiceItemRequest } from "@/types/commercial-billing";

export const COMMERCIAL_INVOICE_MODALITIES = [
  "VENTA",
  "CONSIGNACION",
  "DONACION_REGALO",
  "PRESTAMO",
  "MUESTRA_SENIAT",
] as const;

export type CommercialInvoiceModality = (typeof COMMERCIAL_INVOICE_MODALITIES)[number];

export const COMMERCIAL_INVOICE_COLLECTION_STATUSES = [
  "PAGADO",
  "PAGO_PARCIAL",
  "DEBE_IVA",
  "PENDIENTE_PAGO",
  "POR_FACTURAR",
  "SIN_CARGO",
] as const;

export type CommercialInvoiceCollectionStatus =
  (typeof COMMERCIAL_INVOICE_COLLECTION_STATUSES)[number];

export const BILLING_STRATEGIES = ["FIFO", "GREEDY"] as const;
export type BillingStrategy = (typeof BILLING_STRATEGIES)[number];

export const ORDER_OPERATIONAL_STAGES = [
  "BORRADOR",
  "ESPERANDO_PAGO_MINIMO",
  "LISTA_DESPACHO",
  "EN_COBRANZA",
  "POR_NUMERAR",
  "COMPLETADA",
] as const;

export type OrderOperationalStage = (typeof ORDER_OPERATIONAL_STAGES)[number];

export type CommercialInvoiceResponse = {
  id: number;
  numeroFactura: string | null;
  empresaId: number | null;
  empresaNombre: string | null;
  empresaRif: string | null;
  clienteComercialId: number | null;
  clienteComercialNombre: string | null;
  modalidad: CommercialInvoiceModality;
  estadoCobro: CommercialInvoiceCollectionStatus;
  montoTotal?: number | null;
  remainingBalance?: number | null;
  createdAt: string;
  paymentCount: number;
  paidAmountTotal: number;
  printerCount: number;
  completada?: boolean;
  facturacionAutomatica?: boolean;
  montoMinimo?: number | null;
  unidadesMinimas?: number | null;
  estrategiaFacturacion?: BillingStrategy | null;
  notas?: string | null;
  unidadesTotales?: number;
  unidadesDespachadas?: number;
  unidadesFacturadas?: number;
  unidadesEnConsignacion?: number;
  montoFacturado?: number;
  saldoPorFacturar?: number;
  minimoCubierto?: boolean;
  puedeDespachar?: boolean;
  facturasEmitidasCount?: number;
  facturasSinNumeroCount?: number;
  etapaOperativa?: OrderOperationalStage;
};

export type CommercialInvoiceCompleteRequest = {
  numeroFactura?: string | null;
  empresaId?: number | null;
  montoTotal?: number | null;
};

export type CommercialInvoiceRequest = {
  numeroFactura?: string | null;
  empresaId: number;
  modalidad?: CommercialInvoiceModality;
  estadoCobro?: CommercialInvoiceCollectionStatus;
  montoTotal?: number | null;
  montoMinimo?: number | null;
  unidadesMinimas?: number | null;
  facturacionAutomatica?: boolean;
  estrategiaFacturacion?: BillingStrategy;
  notas?: string | null;
  items?: CommercialInvoiceItemRequest[];
};

export type CommercialInvoiceFormItemRow = {
  modeloId: string;
  cantidad: string;
  precioUnitario: string;
};

export type CommercialInvoiceFormValues = {
  numeroFactura: string;
  empresaId: string;
  modalidad: CommercialInvoiceModality;
  estadoCobro: CommercialInvoiceCollectionStatus;
  montoTotal: string;
  facturacionAutomatica: boolean;
  montoMinimo: string;
  unidadesMinimas: string;
  estrategiaFacturacion: BillingStrategy;
  notas: string;
  items: CommercialInvoiceFormItemRow[];
};

export type CommercialInvoicePrintersRequest = {
  printerIds: number[];
};
