import {
  isPrinterAssignedToDistributor,
  isPrinterDisposed,
  isPrinterLaboratorio,
  normalizePrinterStatus,
} from "@/lib/printer-status";
import type { PrinterResponse, PrinterTicketSection } from "@/types/printer";

export const PRINTER_TICKET_RECONFIGURE_LABEL = "Reconfigurar ticket";
export const PRINTER_PENDING_MQTT_ENAJENACION_LABEL = "Enajenando...";
export const PRINTER_PENDING_MQTT_ENAJENACION_TITLE =
  "Pendiente enajenación Remoto: ticket fiscal guardado; falta completar el ritual en la impresora.";
export const PRINTER_STOP_ENAJENACION_LABEL = "Detener enajenación";

export function hasPrinterTicketConfig(
  printer: Pick<PrinterResponse, "header"> &
    Partial<Pick<PrinterResponse, "hasTicketConfig">>,
): boolean {
  if (typeof printer.hasTicketConfig === "boolean") {
    return printer.hasTicketConfig;
  }
  return (printer.header?.lines?.length ?? 0) > 0;
}

export function isPrinterPendingMqttEnajenacion(
  printer: Pick<PrinterResponse, "status" | "header" | "clientId"> &
    Partial<Pick<PrinterResponse, "hasTicketConfig">>,
): boolean {
  return (
    isPrinterAssignedToDistributor(printer.status) &&
    printer.clientId != null &&
    hasPrinterTicketConfig(printer)
  );
}

export function canStopPrinterEnajenacion(
  printer: Pick<PrinterResponse, "status" | "header" | "clientId"> &
    Partial<Pick<PrinterResponse, "hasTicketConfig">>,
  options: {
    canDispose: boolean;
    isAdminOrSupport: boolean;
  },
): boolean {
  if (!options.canDispose) {
    return false;
  }
  if (isPrinterDisposed(printer.status)) {
    return options.isAdminOrSupport;
  }
  return (
    (isPrinterAssignedToDistributor(printer.status) ||
      isPrinterLaboratorio(printer.status)) &&
    (printer.clientId != null || hasPrinterTicketConfig(printer))
  );
}

export function resolveStopEnajenacionTargetStatusLabel(
  printer: Pick<
    PrinterResponse,
    "status" | "paid" | "distributorId" | "facturaComercialEstadoCobro"
  >,
): string {
  const normalized = normalizePrinterStatus(printer.status);
  if (normalized === "en_consignacion" || normalized === "a_credito") {
    return printer.facturaComercialEstadoCobro?.toUpperCase() === "PAGADO"
      ? "Asignada"
      : "En consignación";
  }
  if (normalized === "laboratorio") {
    return printer.distributorId != null && printer.paid
      ? "Asignada"
      : "Laboratorio";
  }
  return "Asignada";
}

export function formatPrinterTicketSectionJson(
  section: PrinterTicketSection | null | undefined,
): string {
  return JSON.stringify(section ?? { lines: [] }, null, 2);
}
