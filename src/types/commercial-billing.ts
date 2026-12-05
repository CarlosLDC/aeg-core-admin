import type { BillingStrategy } from "@/types/commercial-invoice";

export type AutomaticBillingRequest = {
  enabled?: boolean;
  montoMinimo?: number | null;
  unidadesMinimas?: number | null;
  estrategiaFacturacion?: BillingStrategy;
};

export type AutomaticBillingResponse = {
  facturaComercialId: number;
  facturacionAutomatica: boolean;
  montoMinimo: number | null;
  unidadesMinimas?: number | null;
  estrategiaFacturacion?: BillingStrategy | null;
};

export type BillingEvaluationResponse = {
  facturaComercialId: number;
  facturacionAutomatica: boolean;
  emitida: boolean;
  saldoDisponibleUsd?: number | null;
  facturaEmitidaId?: number | null;
  totalUsd?: number | null;
  seriales: string[];
};

export type CommercialInvoiceItemResponse = {
  id: number;
  facturaComercialId: number;
  modeloId: number;
  modeloCodigo: string | null;
  cantidad: number;
  precioUnitario: number;
  unidadesDespachadas?: number;
  unidadesPendientes?: number;
  createdAt: string;
};

export type CommercialInvoiceItemRequest = {
  modeloId: number;
  cantidad: number;
  precioUnitario: number;
};

export type DispatchGuideItemResponse = {
  id: number;
  impresoraId: number;
  serialFiscal: string | null;
  modeloId?: number | null;
  modeloCodigo?: string | null;
  facturaComercialItemId: number;
  precioUnitario: number | null;
  printerStatus?: string | null;
  printerPaid?: boolean | null;
  facturada?: boolean;
  numeroFacturaEmitida?: string | null;
};

export type DispatchGuideResponse = {
  id: number;
  facturaComercialId: number;
  nroGuia: string;
  fechaDespacho: string;
  estado: string;
  distributorId?: number | null;
  distributorName?: string | null;
  createdById?: number | null;
  createdByName?: string | null;
  notas?: string | null;
  items: DispatchGuideItemResponse[];
  facturacion: BillingEvaluationResponse | null;
};

export type DispatchGuideItemRequest = {
  impresoraId: number;
  facturaComercialItemId: number;
};

export type DispatchGuideRequest = {
  nroGuia?: string | null;
  distributorId?: number | null;
  notas?: string | null;
  items: DispatchGuideItemRequest[];
};

export type DispatchablePrinterResponse = {
  id: number;
  fiscalSerial: string;
  modelId: number | null;
  modelCode: string | null;
  status: string | null;
  boxNumber: number | null;
  alreadyLinkedToOrder: boolean;
};

export type EmittedInvoiceItemResponse = {
  id: number;
  guiaDespachoItemId: number;
  serialFiscal: string | null;
  precioUnitario: number | null;
};

export type EmittedInvoiceResponse = {
  id: number;
  facturaComercialId: number;
  numeroFactura: string | null;
  nroControl: string | null;
  totalUsd: number | null;
  tasaBcv: number | null;
  estado: string;
  fechaEmision: string;
  numberedById?: number | null;
  numberedByName?: string | null;
  numberedAt?: string | null;
  items: EmittedInvoiceItemResponse[];
};

export type EmittedInvoiceNumberRequest = {
  numeroFactura?: string | null;
  nroControl?: string | null;
  tasaBcv?: number | null;
};
