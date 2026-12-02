import { CircleStop, Cpu, Loader2 } from "lucide-react";
import type { TableRowActionsMenuProps } from "@/components/ui/table-row-actions-menu";
import {
  canStopPrinterEnajenacion,
  PRINTER_STOP_ENAJENACION_LABEL,
} from "@/lib/printer-enajenacion-ticket";
import type { PrinterResponse } from "@/types/printer";

export function buildPrinterRowCustomActions(params: {
  printer: PrinterResponse;
  canDispose: boolean;
  isAdminOrSupport: boolean;
  stoppingId: number | null;
  onStopEnajenacion: (printer: PrinterResponse) => void;
  canAssignSoftware: boolean;
  onManageSoftware: (printer: PrinterResponse) => void;
}): TableRowActionsMenuProps["customActions"] {
  const {
    printer,
    canDispose,
    isAdminOrSupport,
    stoppingId,
    onStopEnajenacion,
    canAssignSoftware,
    onManageSoftware,
  } = params;

  const actions: NonNullable<TableRowActionsMenuProps["customActions"]> = [];

  if (canStopPrinterEnajenacion(printer, { canDispose, isAdminOrSupport })) {
    const stopping = stoppingId === printer.id;
    actions.push({
      label: PRINTER_STOP_ENAJENACION_LABEL,
      icon: stopping ? (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
      ) : (
        <CircleStop className="size-4 shrink-0" aria-hidden />
      ),
      disabled: stopping,
      className: "text-amber-800 hover:bg-amber-500/10 dark:text-amber-200",
      onClick: () => onStopEnajenacion(printer),
    });
  }

  if (canAssignSoftware) {
    actions.push({
      label: "Gestionar software",
      icon: <Cpu className="size-4 shrink-0" aria-hidden />,
      onClick: () => onManageSoftware(printer),
    });
  }

  return actions.length > 0 ? actions : undefined;
}
