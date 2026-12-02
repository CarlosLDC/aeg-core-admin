"use client";

import { useEffect, useId, useState } from "react";
import { Loader2, RotateCw, Wifi, WifiOff, X } from "lucide-react";
import { useToast } from "@/context/toast-provider";
import type { PostDispositionConnectionState } from "@/lib/printer-disposition-wizard";
import {
  getToolsMqttErrorMessage,
  rebootToolsPrinter,
} from "@/lib/tools-mqtt-api";
import { cn } from "@/lib/utils";
import type { PrinterResponse } from "@/types/printer";

type PrinterEnajenacionNextStepDialogProps = {
  printer: Pick<PrinterResponse, "id" | "fiscalSerial">;
  connectionState: PostDispositionConnectionState;
  onClose: () => void;
  onConnectInTools: () => void;
};

/**
 * Post-enajenación prompt that checks printer connectivity and guides the user
 * to either reboot immediately or open Tools Wi-Fi setup.
 */
export function PrinterEnajenacionNextStepDialog({
  printer,
  connectionState,
  onClose,
  onConnectInTools,
}: PrinterEnajenacionNextStepDialogProps) {
  const toast = useToast();
  const titleId = useId();
  const descId = useId();
  const [rebooting, setRebooting] = useState(false);
  const [rebootError, setRebootError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !rebooting) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, rebooting]);

  async function handleRebootNow() {
    setRebootError(null);
    setRebooting(true);
    try {
      const result = await rebootToolsPrinter(printer.id);
      if (result.success) {
        toast.success(
          result.message ?? "Comando de reinicio enviado a la impresora.",
        );
        onClose();
      } else {
        const message = result.message ?? "No se pudo reiniciar la impresora.";
        setRebootError(message);
        toast.error(message);
      }
    } catch (err) {
      const message = getToolsMqttErrorMessage(err);
      setRebootError(message);
      toast.error(message);
    } finally {
      setRebooting(false);
    }
  }

  const isChecking = connectionState === "checking";
  const isConnected = connectionState === "connected";

  const title = isChecking
    ? "Verificando conexión de la impresora"
    : isConnected
      ? "¿Reiniciar impresora ahora?"
      : "¿Conectar impresora?";

  const message = isChecking
    ? "La configuración de enajenación ya fue guardada. Estamos comprobando si la impresora está conectada a la red…"
    : isConnected
      ? "Es necesario reiniciar la impresora para terminar el proceso de enajenación. ¿Reiniciar ahora?"
      : "Es necesario conectar la impresora a una red y reiniciarla para terminar el proceso de enajenación. ¿Conectar impresora?";

  const detail = isConnected
    ? "Al reiniciar, la impresora aplicará la configuración fiscal y completará la enajenación automáticamente."
    : !isChecking
      ? "Si aceptas, irás a Tools para conectar la impresora a una red Wi-Fi (o por USB) y poder reiniciarla."
      : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/55"
        aria-label="Cerrar"
        disabled={rebooting}
        onClick={onClose}
      />

      <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "inline-flex size-11 shrink-0 items-center justify-center rounded-xl",
                isChecking
                  ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : isConnected
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
              )}
              aria-hidden
            >
              {isChecking ? (
                <Loader2 className="size-5 animate-spin" />
              ) : isConnected ? (
                <RotateCw className="size-5" />
              ) : (
                <WifiOff className="size-5" />
              )}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  isChecking
                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : isConnected
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-800 dark:text-amber-200",
                )}
              >
                {isChecking
                  ? "Verificando conexión"
                  : isConnected
                    ? "Impresora conectada"
                    : "Impresora sin conexión"}
              </span>
              <span className="rounded-md bg-foreground/[0.06] px-2 py-0.5 font-mono text-xs font-medium text-card-foreground">
                {printer.fiscalSerial}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={rebooting}
            className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-foreground/5 disabled:opacity-50"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </div>

        <h2
          id={titleId}
          className="mt-4 text-lg font-semibold leading-snug text-card-foreground"
        >
          {title}
        </h2>

        <p
          id={descId}
          className="mt-2.5 text-[15px] leading-relaxed text-card-foreground/90"
        >
          {message}
        </p>

        {detail ? (
          <div className="mt-3.5 rounded-xl border border-border/80 bg-background/60 px-3.5 py-3 text-[13px] leading-relaxed text-card-foreground/80">
            {detail}
          </div>
        ) : null}

        {rebootError ? (
          <p
            role="alert"
            className="mt-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-200"
          >
            {rebootError}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {isChecking ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-card-foreground hover:bg-foreground/5 sm:h-10"
            >
              Omitir por ahora
            </button>
          ) : isConnected ? (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={rebooting}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-card-foreground hover:bg-foreground/5 disabled:opacity-50 sm:h-10"
              >
                Más tarde
              </button>
              <button
                type="button"
                onClick={() => void handleRebootNow()}
                disabled={rebooting}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10"
              >
                {rebooting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <RotateCw className="size-4" aria-hidden />
                )}
                Reiniciar ahora
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-card-foreground hover:bg-foreground/5 sm:h-10"
              >
                Más tarde
              </button>
              <button
                type="button"
                onClick={onConnectInTools}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90 sm:h-10"
              >
                <Wifi className="size-4" aria-hidden />
                Conectar impresora
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
