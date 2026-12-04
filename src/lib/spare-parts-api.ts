import { apiFetch } from "@/lib/api";
import { ApiError } from "@/types/auth";
import type { SparePartRequest, SparePartResponse } from "@/types/spare-part";

const BASE = "/api/spare-parts";

export async function fetchSpareParts(): Promise<SparePartResponse[]> {
  return apiFetch<SparePartResponse[]>(BASE);
}

export async function createSparePart(
  body: SparePartRequest,
): Promise<SparePartResponse> {
  return apiFetch<SparePartResponse>(BASE, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateSparePart(
  id: number,
  body: SparePartRequest,
): Promise<SparePartResponse> {
  return apiFetch<SparePartResponse>(`${BASE}/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function deleteSparePart(id: number): Promise<void> {
  return apiFetch<void>(`${BASE}/${id}`, { method: "DELETE" });
}

export function getSparePartsErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return "No tienes permiso para gestionar repuestos.";
    }
    if (error.status === 404) return "Repuesto no encontrado.";
    if (error.status === 400) {
      return error.message || "Datos del repuesto no válidos.";
    }
    return error.message;
  }
  if (error instanceof TypeError) {
    return "No se pudo conectar con el servidor.";
  }
  return "Ha ocurrido un error inesperado.";
}
