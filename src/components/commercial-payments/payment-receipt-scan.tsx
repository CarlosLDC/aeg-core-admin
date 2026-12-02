"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardPaste, FileText, Loader2, Upload } from "lucide-react";
import type { PaymentExtractResult } from "@/lib/payment-extract";
import {
  PAYMENT_SCAN_ACCEPT,
  requestPaymentExtract,
} from "@/lib/payment-extract-client";
import { cn } from "@/lib/utils";

type PaymentReceiptScanProps = {
  onExtracted: (data: PaymentExtractResult) => void;
  onRequestManual?: () => void;
  disabled?: boolean;
  compact?: boolean;
  enableClipboardPaste?: boolean;
  className?: string;
};

export function PaymentReceiptScan({
  onExtracted,
  onRequestManual,
  disabled = false,
  compact = false,
  enableClipboardPaste = true,
  className,
}: PaymentReceiptScanProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);

  const analyze = useCallback(
    async (target: File) => {
      if (disabled || analyzing) return;
      setFile(target);
      setAnalyzing(true);
      setError(null);
      setNotConfigured(false);
      try {
        const data = await requestPaymentExtract(target);
        onExtracted(data);
      } catch (err) {
        const code =
          err instanceof Error
            ? (err as Error & { code?: string }).code
            : undefined;
        if (code === "GEMINI_NOT_CONFIGURED") {
          setNotConfigured(true);
          setError(
            "IA no configurada. Completa el pago manualmente o añade GEMINI_API_KEY.",
          );
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo analizar el comprobante.",
          );
        }
      } finally {
        setAnalyzing(false);
      }
    },
    [disabled, analyzing, onExtracted],
  );

  useEffect(() => {
    if (!enableClipboardPaste || disabled) return;
    function onPaste(event: ClipboardEvent) {
      if (analyzing) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            void analyze(pastedFile);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enableClipboardPaste, disabled, analyzing, analyze]);

  return (
    <div className={cn("space-y-2.5", className)}>
      <input
        ref={inputRef}
        type="file"
        accept={PAYMENT_SCAN_ACCEPT}
        className="sr-only"
        disabled={disabled || analyzing}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (!picked) return;
          void analyze(picked);
        }}
      />

      <div
        onDragOver={(e) => {
          if (disabled || analyzing) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (disabled || analyzing) return;
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) {
            void analyze(dropped);
          }
        }}
        className={cn(
          "rounded-xl border border-dashed transition-colors",
          compact ? "px-3.5 py-3" : "px-4 py-4",
          dragging
            ? "border-accent bg-accent/10"
            : "border-border bg-foreground/[0.02]",
          disabled && "opacity-60",
        )}
      >
        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent",
              compact ? "size-9" : "size-11",
            )}
          >
            {analyzing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : file?.type === "application/pdf" ? (
              <FileText className="size-4" aria-hidden />
            ) : (
              <Upload className="size-4" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-sm font-medium text-card-foreground">
              {analyzing
                ? "Analizando comprobante con IA…"
                : "Escanear o pegar comprobante"}
            </p>
            <p className="text-xs leading-relaxed text-muted">
              {enableClipboardPaste ? (
                <span className="inline-flex flex-wrap items-center justify-center gap-1 sm:justify-start">
                  <span>Sube, arrastra o pega con</span>
                  <kbd className="inline-flex items-center gap-0.5 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-medium text-card-foreground">
                    <ClipboardPaste className="size-2.5" aria-hidden />
                    Ctrl+V
                  </kbd>
                  <span>(solo extrae datos, no guarda archivos).</span>
                </span>
              ) : (
                "Elige imagen o PDF del comprobante; se analizará al instante."
              )}
            </p>
          </div>
          <div className="flex w-full shrink-0 flex-wrap items-center justify-center gap-2 sm:w-auto sm:justify-end">
            <button
              type="button"
              disabled={disabled || analyzing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
            >
              {file ? "Otro archivo" : "Elegir archivo"}
            </button>
            {onRequestManual ? (
              <button
                type="button"
                disabled={disabled || analyzing}
                onClick={onRequestManual}
                className="inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-foreground/5 hover:text-foreground disabled:opacity-50"
              >
                + Manual
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {notConfigured && (
        <p className="rounded-lg border border-amber-200/70 bg-amber-500/8 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/25 dark:text-amber-100">
          Configura <code className="text-[11px]">GEMINI_API_KEY</code> en el
          servidor para habilitar el análisis automático.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-amber-200/70 bg-amber-500/8 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/25 dark:text-amber-100"
        >
          {error}
        </p>
      )}
    </div>
  );
}
