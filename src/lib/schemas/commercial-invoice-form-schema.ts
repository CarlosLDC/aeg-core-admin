import { z } from "zod";
import { parseInvoiceAmount } from "@/lib/commercial-invoice-form";
import {
  BILLING_STRATEGIES,
  COMMERCIAL_INVOICE_COLLECTION_STATUSES,
  COMMERCIAL_INVOICE_MODALITIES,
} from "@/types/commercial-invoice";

export const commercialInvoiceFormSchema = z.object({
  numeroFactura: z
    .string()
    .trim()
    .max(30, "Máximo 30 caracteres."),
  empresaId: z
    .string()
    .trim()
    .min(1, "La empresa es obligatoria."),
  modalidad: z.enum(COMMERCIAL_INVOICE_MODALITIES, {
    message: "Modalidad no válida.",
  }),
  estadoCobro: z.enum(COMMERCIAL_INVOICE_COLLECTION_STATUSES, {
    message: "Estado de cobro no válido.",
  }),
  montoTotal: z
    .string()
    .refine(
      (value) => parseInvoiceAmount(value) !== "invalid",
      "Ingresa un monto numérico mayor o igual a 0.",
    ),
  facturacionAutomatica: z.boolean(),
  montoMinimo: z
    .string()
    .refine(
      (value) => parseInvoiceAmount(value) !== "invalid",
      "Ingresa un monto numérico mayor o igual a 0.",
    ),
  unidadesMinimas: z
    .string()
    .trim()
    .refine((value) => {
      if (!value) return true;
      const n = Number(value);
      return Number.isInteger(n) && n >= 0;
    }, "Ingresa un entero mayor o igual a 0."),
  estrategiaFacturacion: z.enum(BILLING_STRATEGIES, {
    message: "Estrategia no válida.",
  }),
  notas: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres."),
});

export type CommercialInvoiceFormSchemaValues = z.infer<
  typeof commercialInvoiceFormSchema
>;
