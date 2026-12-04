export type AutomaticBillingRequest = {
  enabled?: boolean;
  montoMinimo?: number | null;
};

export type AutomaticBillingResponse = {
  facturaComercialId: number;
  facturacionAutomatica: boolean;
  montoMinimo: number | null;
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
  facturaComercialItemId: number;
  precioUnitario: number | null;
};

export type DispatchGuideResponse = {
  id: number;
  facturaComercialId: number;
  nroGuia: string;
  fechaDespacho: string;
  estado: string;
  items: DispatchGuideItemResponse[];
  facturacion: BillingEvaluationResponse | null;
};

export type DispatchGuideItemRequest = {
  impresoraId: number;
  facturaComercialItemId: number;
};

export type DispatchGuideRequest = {
  nroGuia: string;
  items: DispatchGuideItemRequest[];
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
  items: EmittedInvoiceItemResponse[];
};

export type EmittedInvoiceNumberRequest = {
  numeroFactura?: string | null;
  nroControl?: string | null;
};
