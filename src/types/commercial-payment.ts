import type { BillingEvaluationResponse } from "@/types/commercial-billing";

export const COMMERCIAL_PAYMENT_METHODS = [
  "BNC",
  "BINANCE",
  "ZELLE",
  "DOLARES_EFECTIVO",
  "BCV",
  "OTRO",
] as const;

export type CommercialPaymentMethod =
  (typeof COMMERCIAL_PAYMENT_METHODS)[number];

export const PAYMENT_CURRENCIES = ["USD", "VES"] as const;
export type PaymentCurrency = (typeof PAYMENT_CURRENCIES)[number];

export type CommercialPaymentResponse = {
  id: number;
  facturaComercialId: number;
  numeroFactura: string | null;
  empresaId?: number | null;
  clienteComercialId: number | null;
  clienteComercialNombre: string | null;
  metodoBanco: CommercialPaymentMethod;
  referencia: string | null;
  monto: number | null;
  monedaOriginal?: string | null;
  montoOriginal?: number | null;
  tasaCambio?: number | null;
  cuentaDestino: string | null;
  fechaPago?: string | null;
  notas?: string | null;
  registeredById?: number | null;
  registeredByName?: string | null;
  createdAt: string;
  facturacion?: BillingEvaluationResponse | null;
};

export type CommercialPaymentRequest = {
  facturaComercialId: number;
  metodoBanco: CommercialPaymentMethod;
  referencia?: string | null;
  monto?: number | null;
  monedaOriginal?: string | null;
  montoOriginal?: number | null;
  tasaCambio?: number | null;
  cuentaDestino?: string | null;
  fechaPago?: string | null;
  notas?: string | null;
  markInvoiceAsPaid?: boolean;
};

export type CommercialPaymentFormValues = {
  facturaComercialId: string;
  metodoBanco: CommercialPaymentMethod;
  referencia: string;
  monto: string;
  monedaOriginal?: PaymentCurrency;
  montoOriginal?: string;
  tasaCambio?: string;
  cuentaDestino: string;
  fechaPago: string;
  notas: string;
  markInvoiceAsPaid?: boolean;
};
