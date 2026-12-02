import type {
  AssignmentPaymentPayload,
  PrinterBatchAssignCondition,
} from "@/types/printer";
import type { CommercialPaymentMethod } from "@/types/commercial-payment";
import { todayIsoDate } from "@/lib/datetime-form";

export type AssignmentWizardStep = 1 | 2 | 3;

export type AssignmentOrderMode = "new" | "existing";

export type InlinePaymentDraft = {
  key: string;
  metodoBanco: CommercialPaymentMethod;
  monto: string;
  referencia: string;
  cuentaDestino: string;
  fechaPago: string;
  notas: string;
};

let draftCounter = 0;

export function createInlinePaymentDraft(
  overrides?: Partial<Omit<InlinePaymentDraft, "key">>,
): InlinePaymentDraft {
  draftCounter += 1;
  return {
    key: `pay-${Date.now()}-${draftCounter}`,
    metodoBanco: overrides?.metodoBanco ?? "ZELLE",
    monto: overrides?.monto ?? "",
    referencia: overrides?.referencia ?? "",
    cuentaDestino: overrides?.cuentaDestino ?? "",
    fechaPago: overrides?.fechaPago ?? todayIsoDate(),
    notas: overrides?.notas ?? "",
  };
}

export function getAssignmentWizardSteps(
  includePaymentsStep = true,
): {
  step: AssignmentWizardStep;
  label: string;
}[] {
  const base: { step: AssignmentWizardStep; label: string }[] = [
    { step: 1, label: "Distribuidora" },
    { step: 2, label: "Orden y condición" },
  ];
  if (includePaymentsStep) {
    base.push({ step: 3, label: "Comprobantes" });
  }
  return base;
}

export function resolveAssignmentStepSubtitle(
  step: AssignmentWizardStep,
  printerCount = 1,
): string {
  const plural = printerCount > 1;
  switch (step) {
    case 1:
      return plural
        ? `Selecciona la distribuidora para las ${printerCount} impresoras.`
        : "Selecciona la distribuidora a la que asignarás esta impresora.";
    case 2:
      return plural
        ? "Define la orden, condición comercial y datos opcionales."
        : "Define la orden, condición comercial y datos opcionales.";
    case 3:
      return "Opcional: pega o sube comprobantes para extraer los datos con IA, o continúa sin pagos.";
  }
}

export function resolveAssignmentSubmitLabel(
  step: AssignmentWizardStep,
  lastStep: AssignmentWizardStep = 2,
  printerCount = 1,
): string {
  if (step < lastStep) return "Siguiente";
  return printerCount > 1
    ? `Asignar ${printerCount} impresoras`
    : "Asignar impresora";
}

export function resolveResultingStatusForNewOrder(
  condition: PrinterBatchAssignCondition,
): "asignada" | "en_consignacion" {
  return condition === "PAID" ? "asignada" : "en_consignacion";
}

export function toAssignmentPaymentPayloads(
  drafts: InlinePaymentDraft[],
): AssignmentPaymentPayload[] | string {
  const result: AssignmentPaymentPayload[] = [];
  for (const draft of drafts) {
    const rawMonto = draft.monto.trim();
    let parsedMonto: number | null = null;
    if (rawMonto !== "") {
      const normalized = Number(rawMonto.replace(",", "."));
      if (!Number.isFinite(normalized) || normalized < 0) {
        return "Revisa el monto de los pagos: debe ser un número mayor o igual a 0.";
      }
      parsedMonto = normalized;
    }
    result.push({
      metodoBanco: draft.metodoBanco,
      referencia: draft.referencia.trim() || null,
      monto: parsedMonto,
      cuentaDestino: draft.cuentaDestino.trim() || null,
      fechaPago: draft.fechaPago.trim() || null,
      notas: draft.notas.trim() || null,
    });
  }
  return result;
}
