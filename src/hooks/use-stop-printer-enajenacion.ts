"use client";

import { useCallback, useState } from "react";
import { useConfirm } from "@/context/confirm-provider";
import { useToast } from "@/context/toast-provider";
import {
  PRINTER_STOP_ENAJENACION_LABEL,
  resolveStopEnajenacionTargetStatusLabel,
} from "@/lib/printer-enajenacion-ticket";
import { printerStatusLabel } from "@/lib/printer-status";
import {
  getPrintersErrorMessage,
  stopPrinterEnajenacion,
} from "@/lib/printers-api";
import { printerPath } from "@/lib/resource-routes";
import type { PrinterResponse } from "@/types/printer";

export function useStopPrinterEnajenacion(options?: {
  onStopped?: (updated: PrinterResponse) => Promise<void> | void;
}) {
  const confirm = useConfirm();
  const toast = useToast();
  const [stoppingId, setStoppingId] = useState<number | null>(null);
  const onStopped = options?.onStopped;

  const stopEnajenacion = useCallback(
    async (printer: PrinterResponse): Promise<PrinterResponse | null> => {
      const targetLabel = resolveStopEnajenacionTargetStatusLabel(printer);
      const confirmed = await confirm({
        title: PRINTER_STOP_ENAJENACION_LABEL,
        message: `¿Detener la enajenación de la impresora ${printer.fiscalSerial}? Volverá a estatus ${targetLabel}, se desvinculará el cliente y el ticket fiscal, y el servidor evitará enajenarla cuando envíe el comando.`,
        confirmLabel: PRINTER_STOP_ENAJENACION_LABEL,
        destructive: true,
      });
      if (!confirmed) {
        return null;
      }

      setStoppingId(printer.id);
      try {
        const updated = await stopPrinterEnajenacion(printer.id);
        toast.success(
          `Enajenación detenida para ${printer.fiscalSerial}. Estatus actual: ${printerStatusLabel(updated.status)}.`,
          { href: printerPath(updated.id) },
        );
        await onStopped?.(updated);
        return updated;
      } catch (err) {
        toast.error(getPrintersErrorMessage(err));
        return null;
      } finally {
        setStoppingId(null);
      }
    },
    [confirm, onStopped, toast],
  );

  return {
    stoppingId,
    stopEnajenacion,
  };
}
