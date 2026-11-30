import type { AssignmentPaymentPayload } from "@/lib/printer-assignment-wizard";
import type { PrinterModelResponse } from "@/types/printer-model";
import type {
  PrinterRequest,
  PrinterResponse,
  PrinterStatus,
} from "@/types/printer";
import {
  isPrinterOnConsignment,
  normalizePrinterStatus,
} from "@/lib/printer-status";
import { PRINTER_STATUSES } from "@/types/printer";

export type PrinterFormValues = {
  modelId: string;
  softwareId: string;
  clientId: string;
  distributorId: string;
  fiscalSerial: string;
  paid: boolean;
  installationDate: string;
  firmwareId?: string;
  versionFirmware: string;
  macAddress: string;
  status: PrinterStatus;
  boxId: string;
};

function definedPrinterFormDefaults(
  defaults?: Partial<PrinterFormValues>,
): Partial<PrinterFormValues> {
  if (!defaults) return {};
  return Object.fromEntries(
    Object.entries(defaults).filter(([, value]) => value !== undefined),
  ) as Partial<PrinterFormValues>;
}

const FISCAL_SERIAL_RE = /^[A-Z]{3}[0-9]{7}$/i;
const FIRMWARE_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const MAC_RE = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i;

export const PRINTER_PAID_LABEL = "Pagada";
export const PRINTER_UNPAID_LABEL = "No pagada";

export const PRINTER_UNPAID_DISPOSITION_MESSAGE =
  "Solo se pueden enajenar impresoras con estatus de pago Pagada.";

export const PRINTER_CONSIGNMENT_PERMISSION_REQUIRED_MESSAGE =
  "Esta impresora en consignación requiere autorización del administrador antes de poder enajenarse.";

export function printerPaidLabel(paid: boolean): string {
  return paid ? PRINTER_PAID_LABEL : PRINTER_UNPAID_LABEL;
}

export function derivePrinterPaidFromStatus(status: PrinterStatus): boolean {
  return status === "asignada" || status === "enajenada";
}

export function isPrinterPaidForDisposition(printer: PrinterResponse): boolean {
  if (printer.status != null && isPrinterOnConsignment(printer.status)) {
    return printer.enajenacionAutorizada === true;
  }
  if (
    printer.status != null &&
    normalizePrinterStatus(printer.status) === "a_credito"
  ) {
    return true;
  }
  return printer.paid === true;
}

export function getPrinterDispositionBlockedMessage(
  printer: PrinterResponse,
): string {
  if (printer.status != null && isPrinterOnConsignment(printer.status)) {
    return PRINTER_CONSIGNMENT_PERMISSION_REQUIRED_MESSAGE;
  }
  return PRINTER_UNPAID_DISPOSITION_MESSAGE;
}

export const PRINTER_STATUS_LABELS: Record<PrinterStatus, string> = {
  sin_asignar: "Sin asignar",
  asignada: "Asignada",
  en_consignacion: "En consignación",
  enajenada: "Enajenada",
  a_credito: "A crédito",
  desincorporada: "Desincorporada",
  laboratorio: "Laboratorio",
};

export const DEFAULT_PRINTER_MODEL_CODE = "AEG-R1";

export function defaultPrinterModelId(
  modelOptions: readonly { id: number; label: string }[],
): string {
  const exact = modelOptions.find(
    (opt) => opt.label.trim().toUpperCase() === DEFAULT_PRINTER_MODEL_CODE,
  );
  if (exact) return String(exact.id);
  const partial = modelOptions.find((opt) =>
    opt.label.trim().toUpperCase().includes(DEFAULT_PRINTER_MODEL_CODE),
  );
  return partial ? String(partial.id) : "";
}

export function printerModelLabel(model: PrinterModelResponse): string {
  return model.modelCode.trim();
}

export function printerToFormValues(
  printer: PrinterResponse,
  defaults?: Partial<PrinterFormValues>,
): PrinterFormValues {
  const status = normalizePrinterStatus(printer.status);
  return {
    modelId: String(printer.modelId),
    softwareId: printer.softwareId != null ? String(printer.softwareId) : "",
    clientId: printer.clientId != null ? String(printer.clientId) : "",
    distributorId:
      printer.distributorId != null ? String(printer.distributorId) : "",
    fiscalSerial: printer.fiscalSerial,
    paid: derivePrinterPaidFromStatus(status),
    installationDate: toDatetimeLocalValue(printer.installationDate),
    firmwareId: printer.firmwareId != null ? String(printer.firmwareId) : "",
    versionFirmware: printer.versionFirmware ?? "",
    macAddress: printer.macAddress ?? "",
    status,
    boxId: printer.boxId != null ? String(printer.boxId) : "",
    ...definedPrinterFormDefaults(defaults),
  };
}

export const emptyPrinterForm = (
  defaults?: Partial<PrinterFormValues>,
): PrinterFormValues => ({
  modelId: "",
  softwareId: "",
  clientId: "",
  distributorId: "",
  fiscalSerial: "",
  paid: false,
  installationDate: "",
  firmwareId: "",
  versionFirmware: "",
  macAddress: "",
  status: "sin_asignar",
  boxId: "",
  ...definedPrinterFormDefaults(defaults),
});

export function printerToAssignmentRequest(
  printer: PrinterResponse,
  distributorId: number,
  paid: boolean = printer.paid,
  assignmentPayments?: AssignmentPaymentPayload[],
): PrinterRequest {
  return {
    modelId: printer.modelId,
    softwareId: printer.softwareId,
    clientId: printer.clientId,
    distributorId,
    fiscalSerial: printer.fiscalSerial,
    finalSalePrice: printer.finalSalePrice,
    paid,
    installationDate: printer.installationDate,
    firmwareId: printer.firmwareId ?? null,
    versionFirmware: printer.versionFirmware,
    macAddress: printer.macAddress,
    status: paid ? "asignada" : "en_consignacion",
    boxId: printer.boxId ?? null,
    ...(assignmentPayments && assignmentPayments.length > 0
      ? { assignmentPayments }
      : {}),
  };
}

export function printerDispositionModalTitle(fiscalSerial: string): string {
  const serial = fiscalSerial.trim() || "—";
  return `Enajenar ${serial}`;
}

export function printerToDispositionRequest(
  printer: PrinterResponse,
  clientId: number,
): PrinterRequest {
  return {
    modelId: printer.modelId,
    softwareId: printer.softwareId,
    clientId,
    distributorId: printer.distributorId,
    fiscalSerial: printer.fiscalSerial,
    finalSalePrice: printer.finalSalePrice,
    paid: printer.paid,
    installationDate: new Date().toISOString(),
    firmwareId: printer.firmwareId ?? null,
    versionFirmware: printer.versionFirmware,
    macAddress: printer.macAddress,
    status: "enajenada",
    boxId: printer.boxId ?? null,
  };
}

function clearsPrinterAssignments(status: PrinterStatus): boolean {
  return status === "sin_asignar";
}

export function toPrinterRequest(
  values: PrinterFormValues,
  options?: { finalSalePrice?: number | null },
): PrinterRequest | string {
  const modelId = Number(values.modelId);
  if (!Number.isFinite(modelId) || modelId <= 0) {
    return "Selecciona un modelo fiscal válido.";
  }

  const fiscalSerial = values.fiscalSerial.trim().toUpperCase();
  if (!FISCAL_SERIAL_RE.test(fiscalSerial)) {
    return "El serial fiscal debe tener 3 letras y 7 dígitos (ej. ABC1234567).";
  }

  const firmwareIdRaw = values.firmwareId?.trim() ?? "";
  const firmwareId = firmwareIdRaw ? Number(firmwareIdRaw) : null;
  if (firmwareIdRaw && (!Number.isFinite(firmwareId!) || firmwareId! <= 0)) {
    return "Versión de firmware no válida.";
  }

  const versionFirmware = values.versionFirmware.trim();
  if (!firmwareId && versionFirmware && !FIRMWARE_RE.test(versionFirmware)) {
    return "La versión de firmware debe tener el formato mayor.menor.parche (ej. 1.0.0).";
  }

  const macAddress = values.macAddress.trim().toUpperCase();
  if (macAddress && !MAC_RE.test(macAddress)) {
    return "La dirección MAC debe tener el formato AA:BB:CC:DD:EE:FF.";
  }

  let installationDate: string | null = null;
  if (values.installationDate.trim()) {
    const parsed = new Date(values.installationDate);
    if (Number.isNaN(parsed.getTime())) {
      return "La fecha de enajenación no es válida.";
    }
    installationDate = parsed.toISOString();
  }

  const softwareId = values.softwareId.trim()
    ? Number(values.softwareId)
    : null;
  if (values.softwareId.trim() && (!Number.isFinite(softwareId!) || softwareId! <= 0)) {
    return "Software no válido.";
  }

  const clientId = values.clientId.trim() ? Number(values.clientId) : null;
  if (values.clientId.trim() && (!Number.isFinite(clientId!) || clientId! <= 0)) {
    return "Cliente no válido.";
  }

  const distributorId = values.distributorId.trim()
    ? Number(values.distributorId)
    : null;
  if (
    values.distributorId.trim() &&
    (!Number.isFinite(distributorId!) || distributorId! <= 0)
  ) {
    return "Distribuidor no válido.";
  }

  const boxId = values.boxId.trim() ? Number(values.boxId) : null;
  if (values.boxId.trim() && (!Number.isFinite(boxId!) || boxId! <= 0)) {
    return "Caja de inventario no válida.";
  }

  if (!PRINTER_STATUSES.includes(values.status)) {
    return "Estatus no válido.";
  }

  return {
    modelId,
    softwareId,
    clientId,
    distributorId,
    fiscalSerial,
    finalSalePrice: options?.finalSalePrice ?? null,
    paid: derivePrinterPaidFromStatus(values.status),
    installationDate,
    ...(firmwareId != null ? { firmwareId } : {}),
    versionFirmware: versionFirmware || null,
    macAddress: macAddress || null,
    status: values.status,
    boxId,
  };
}

/** PUT de edición: conserva relaciones existentes si el wizard no las envió. */
export function toPrinterEditRequest(
  values: PrinterFormValues,
  printer: PrinterResponse,
  options?: { finalSalePrice?: number | null },
): PrinterRequest | string {
  const bodyOrError = toPrinterRequest(values, {
    finalSalePrice: options?.finalSalePrice ?? printer.finalSalePrice,
  });
  if (typeof bodyOrError === "string") {
    return bodyOrError;
  }

  const clearAssignments = clearsPrinterAssignments(bodyOrError.status);
  const wasEnajenadaAndReverted =
    printer.status === "enajenada" && bodyOrError.status !== "enajenada";

  return {
    ...bodyOrError,
    distributorId: clearAssignments ? null : bodyOrError.distributorId,
    clientId: clearAssignments ? null : bodyOrError.clientId,
    softwareId: bodyOrError.softwareId ?? printer.softwareId,
    installationDate: clearAssignments
      ? null
      : wasEnajenadaAndReverted
        ? (bodyOrError.installationDate ?? null)
        : (bodyOrError.installationDate ?? printer.installationDate ?? null),
    finalSalePrice:
      options?.finalSalePrice ?? printer.finalSalePrice ?? null,
  };
}

export function formatPrinterDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
