import { apiFetch } from "@/lib/api";
import { parseInvoiceAmount } from "@/lib/commercial-invoice-form";
import { ApiError } from "@/types/auth";
import type {
  AutomaticBillingRequest,
  AutomaticBillingResponse,
  BillingEvaluationResponse,
  CommercialInvoiceItemRequest,
  CommercialInvoiceItemResponse,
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
  values: Pick<CommercialInvoiceFormValues, "facturacionAutomatica" | "montoMinimo">,
): Promise<void> {
  if (!values.facturacionAutomatica) return;
  const parsed = parseInvoiceAmount(values.montoMinimo);
  if (parsed === "invalid") {
    throw new Error("El monto mínimo debe ser un número mayor o igual a 0.");
  }
  const body: AutomaticBillingRequest = { enabled: true };
  if (parsed != null) {
    body.montoMinimo = parsed;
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
      return "No tienes permiso para gestionar órdenes.";
    }
    if (error.status === 404) return "Orden no encontrada.";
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
