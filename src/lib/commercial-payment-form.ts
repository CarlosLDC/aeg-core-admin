import { parseNonNegativeDecimal, todayIsoDate } from "@/lib/datetime-form";
import {
  COMMERCIAL_PAYMENT_METHODS,
  type CommercialPaymentFormValues,
  type CommercialPaymentMethod,
  type CommercialPaymentRequest,
  type CommercialPaymentResponse,
  type PaymentCurrency,
} from "@/types/commercial-payment";

export const COMMERCIAL_PAYMENT_METHOD_LABELS: Record<
  CommercialPaymentMethod,
  string
> = {
  BNC: "BNC",
  BINANCE: "Binance",
  ZELLE: "Zelle",
  DOLARES_EFECTIVO: "Dólares en efectivo",
  BCV: "BCV",
  OTRO: "Otro",
};

export function emptyCommercialPaymentForm(
  defaultInvoiceId?: number | null,
): CommercialPaymentFormValues {
  return {
    facturaComercialId:
      defaultInvoiceId != null ? String(defaultInvoiceId) : "",
    metodoBanco: "ZELLE",
    referencia: "",
    monto: "",
    monedaOriginal: "USD",
    montoOriginal: "",
    tasaCambio: "",
    cuentaDestino: "",
    fechaPago: todayIsoDate(),
    notas: "",
  };
}

export function commercialPaymentToFormValues(
  payment: CommercialPaymentResponse,
): CommercialPaymentFormValues {
  const fechaPago =
    payment.fechaPago?.trim() ||
    (payment.createdAt ? payment.createdAt.slice(0, 10) : todayIsoDate());
  const moneda: PaymentCurrency =
    payment.monedaOriginal?.toUpperCase() === "VES" ? "VES" : "USD";
  return {
    facturaComercialId: String(payment.facturaComercialId),
    metodoBanco: COMMERCIAL_PAYMENT_METHODS.includes(payment.metodoBanco)
      ? payment.metodoBanco
      : "OTRO",
    referencia: payment.referencia ?? "",
    monto: payment.monto != null ? String(payment.monto) : "",
    monedaOriginal: moneda,
    montoOriginal:
      payment.montoOriginal != null ? String(payment.montoOriginal) : "",
    tasaCambio: payment.tasaCambio != null ? String(payment.tasaCambio) : "",
    cuentaDestino: payment.cuentaDestino ?? "",
    fechaPago,
    notas: payment.notas ?? "",
  };
}

function trimToNull(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

export const parsePaymentAmount = parseNonNegativeDecimal;

export function toCommercialPaymentRequest(
  values: CommercialPaymentFormValues,
): CommercialPaymentRequest | string {
  const invoiceId = Number(values.facturaComercialId.trim());
  if (!values.facturaComercialId.trim() || !Number.isInteger(invoiceId) || invoiceId <= 0) {
    return "Selecciona una orden válida.";
  }
  if (!COMMERCIAL_PAYMENT_METHODS.includes(values.metodoBanco)) {
    return "Método / banco no válido.";
  }

  const parsedMonto = parsePaymentAmount(values.monto);
  if (parsedMonto === "invalid") {
    return "El monto debe ser un número mayor o igual a 0.";
  }

  const currency = values.monedaOriginal === "VES" ? "VES" : "USD";
  let parsedMontoOriginal: number | null | undefined;
  let parsedTasaCambio: number | null | undefined;

  if (currency === "VES") {
    const mo = parsePaymentAmount(values.montoOriginal ?? "");
    if (mo === "invalid") {
      return "El monto en bolívares debe ser un número válido.";
    }
    const tc = parsePaymentAmount(values.tasaCambio ?? "");
    if (tc === "invalid" || (tc != null && tc <= 0)) {
      return "La tasa de cambio debe ser mayor a 0.";
    }
    parsedMontoOriginal = mo;
    parsedTasaCambio = tc;
  }

  const referencia = trimToNull(values.referencia);
  if (referencia && referencia.length > 100) {
    return "La referencia no puede superar los 100 caracteres.";
  }
  const cuentaDestino = trimToNull(values.cuentaDestino);
  if (cuentaDestino && cuentaDestino.length > 100) {
    return "La cuenta destino no puede superar los 100 caracteres.";
  }

  const fechaPago = trimToNull(values.fechaPago);
  if (fechaPago && !/^\d{4}-\d{2}-\d{2}$/.test(fechaPago)) {
    return "La fecha de pago debe tener formato YYYY-MM-DD.";
  }

  const notas = trimToNull(values.notas);
  if (notas && notas.length > 500) {
    return "Las notas no pueden superar los 500 caracteres.";
  }

  return {
    facturaComercialId: invoiceId,
    metodoBanco: values.metodoBanco,
    referencia,
    monto: parsedMonto,
    ...(currency === "VES"
      ? {
          monedaOriginal: "VES",
          montoOriginal: parsedMontoOriginal ?? null,
          tasaCambio: parsedTasaCambio ?? null,
        }
      : {}),
    cuentaDestino,
    fechaPago,
    notas,
    ...(values.markInvoiceAsPaid === true ? { markInvoiceAsPaid: true } : {}),
  };
}
