import { apiFetch } from "@/lib/api";
import { parseInvoiceAmount } from "@/lib/commercial-invoice-form";
import { ApiError } from "@/types/auth";
import type {
  AutomaticBillingRequest,
  AutomaticBillingResponse,
  BillingEvaluationResponse,
  CommercialInvoiceItemRequest,
  CommercialInvoiceItemResponse,
  DispatchablePrinterResponse,
  DispatchGuideRequest,
  DispatchGuideResponse,
  EmittedInvoiceNumberRequest,
  EmittedInvoiceResponse,
} from "@/types/commercial-billing";
import type {
  CommercialInvoiceCompleteRequest,
  CommercialInvoiceFormValues,
  CommercialInvoicePrintersRequest,
  CommercialInvoiceRequest,
  CommercialInvoiceResponse,
} from "@/types/commercial-invoice";

const BASE = "/api/commercial-invoices";

export async function fetchCommercialInvoices(): Promise<CommercialInvoiceResponse[]> {
  return apiFetch<CommercialInvoiceResponse[]>(BASE);
}

export async function fetchCommercialInvoiceById(
  id: number,
): Promise<CommercialInvoiceResponse> {
  return apiFetch<CommercialInvoiceResponse>(`${BASE}/${id}`);
}

export async function createCommercialInvoice(
  body: CommercialInvoiceRequest,
): Promise<CommercialInvoiceResponse> {
  return apiFetch<CommercialInvoiceResponse>(BASE, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateCommercialInvoice(
  id: number,
  body: CommercialInvoiceRequest,
): Promise<CommercialInvoiceResponse> {
  return apiFetch<CommercialInvoiceResponse>(`${BASE}/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function deleteCommercialInvoice(id: number): Promise<void> {
  return apiFetch<void>(`${BASE}/${id}`, { method: "DELETE" });
}

export async function syncCommercialInvoicePrinters(
  id: number,
  printerIds: number[],
): Promise<CommercialInvoiceResponse> {
  const body: CommercialInvoicePrintersRequest = { printerIds };
  return apiFetch<CommercialInvoiceResponse>(`${BASE}/${id}/printers`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function unlinkCommercialInvoicePrinter(
  id: number,
  printerId: number,
): Promise<CommercialInvoiceResponse> {
  return apiFetch<CommercialInvoiceResponse>(`${BASE}/${id}/printers/${printerId}`, {
    method: "DELETE",
  });
}

export async function markCommercialInvoiceAsPaid(
  id: number,
): Promise<CommercialInvoiceResponse> {
  return apiFetch<CommercialInvoiceResponse>(`${BASE}/${id}/mark-paid`, {
    method: "POST",
  });
}

export async function completeCommercialInvoice(
  id: number,
  body: CommercialInvoiceCompleteRequest,
): Promise<CommercialInvoiceResponse> {
  return apiFetch<CommercialInvoiceResponse>(`${BASE}/${id}/complete`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateAutomaticBilling(
  id: number,
  body: AutomaticBillingRequest,
): Promise<AutomaticBillingResponse> {
  return apiFetch<AutomaticBillingResponse>(`${BASE}/${id}/automatic-billing`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function enableAutomaticBillingFromForm(
  invoiceId: number,
  values: Pick<
    CommercialInvoiceFormValues,
    "facturacionAutomatica" | "montoMinimo" | "unidadesMinimas" | "estrategiaFacturacion"
  >,
): Promise<void> {
  if (!values.facturacionAutomatica) return;
  const parsed = parseInvoiceAmount(values.montoMinimo);
  if (parsed === "invalid") {
    throw new Error("El monto mínimo debe ser un número mayor o igual a 0.");
  }
  const body: AutomaticBillingRequest = {
    enabled: true,
    estrategiaFacturacion: values.estrategiaFacturacion,
  };
  if (parsed != null) {
    body.montoMinimo = parsed;
  }
  const parsedUnits = values.unidadesMinimas?.trim()
    ? Number(values.unidadesMinimas.trim())
    : null;
  if (parsedUnits != null && Number.isInteger(parsedUnits) && parsedUnits >= 0) {
    body.unidadesMinimas = parsedUnits;
  }
  await updateAutomaticBilling(invoiceId, body);
}

export async function fetchCommercialInvoiceItems(
  id: number,
): Promise<CommercialInvoiceItemResponse[]> {
  return apiFetch<CommercialInvoiceItemResponse[]>(`${BASE}/${id}/items`);
}

export async function createCommercialInvoiceItem(
  id: number,
  body: CommercialInvoiceItemRequest,
): Promise<CommercialInvoiceItemResponse> {
  return apiFetch<CommercialInvoiceItemResponse>(`${BASE}/${id}/items`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function deleteCommercialInvoiceItem(
  id: number,
  itemId: number,
): Promise<void> {
  return apiFetch<void>(`${BASE}/${id}/items/${itemId}`, {
    method: "DELETE",
  });
}

export async function fetchAvailablePrintersForOrder(
  id: number,
): Promise<DispatchablePrinterResponse[]> {
  return apiFetch<DispatchablePrinterResponse[]>(`${BASE}/${id}/available-printers`);
}

export async function fetchDispatchGuides(
  id: number,
): Promise<DispatchGuideResponse[]> {
  return apiFetch<DispatchGuideResponse[]>(`${BASE}/${id}/dispatch-guides`);
}

export async function createDispatchGuide(
  id: number,
  body: DispatchGuideRequest,
): Promise<DispatchGuideResponse> {
  return apiFetch<DispatchGuideResponse>(`${BASE}/${id}/dispatch-guides`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function fetchEmittedInvoices(
  id: number,
): Promise<EmittedInvoiceResponse[]> {
  return apiFetch<EmittedInvoiceResponse[]>(`${BASE}/${id}/emitted-invoices`);
}

export async function updateEmittedInvoiceNumbers(
  invoiceId: number,
  emittedId: number,
  body: EmittedInvoiceNumberRequest,
): Promise<EmittedInvoiceResponse> {
  return apiFetch<EmittedInvoiceResponse>(
    `${BASE}/${invoiceId}/emitted-invoices/${emittedId}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
}

export async function evaluateBilling(id: number): Promise<BillingEvaluationResponse> {
  return apiFetch<BillingEvaluationResponse>(`${BASE}/${id}/evaluate-billing`, {
    method: "POST",
  });
}

export function getCommercialInvoicesErrorMessage(
  error: unknown,
  fallback = "Ha ocurrido un error inesperado.",
): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return error.message || "No tienes permiso para realizar esta acción en órdenes.";
    }
    if (error.status === 404) return "Orden no encontrada.";
    if (error.status === 409) {
      return error.message || "Esta operación no puede completarse por conflicto con el estado actual.";
    }
    if (error.status === 400) {
      return error.message || "Datos de la orden no válidos.";
    }
    return error.message;
  }
  if (error instanceof TypeError) {
    return "No se pudo conectar con el servidor.";
  }
  return fallback;
}
