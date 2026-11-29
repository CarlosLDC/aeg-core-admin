"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { ToolsPrinterMacGuard } from "@/components/tools/tools-printer-sub-page";
import {
  ToolsPage,
  ToolsSectionHeading,
  toolsActionButtonClass,
  toolsPanelSectionClass,
  toolsPrimaryButtonClass,
  toolsSubsectionClass,
} from "@/components/tools/tools-ui";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/context/toast-provider";
import { useEnajenacionSse } from "@/hooks/use-enajenacion-sse";
import { activityResultLabel, directionLabel } from "@/lib/enajenacion-activity";
import {
  ENAJENACION_FLOW_STEPS,
  compactMac,
} from "@/lib/enajenacion-mqtt-protocol";
import {
  getEnajenacionActiveSessions,
  getEnajenacionActivity,
  precheckEnajenacionMqtt,
  retryEnajenacionMqtt,
} from "@/lib/mqtt-api";
import { TOOLS_SECTIONS } from "@/lib/tools-sections";
import { cn } from "@/lib/utils";
import { useToolsPrinters } from "@/modules/tools/printers/use-tools-printers";
import type { ToolsPrinter } from "@/modules/tools/shared/types";
import type { EnajenacionSseEvent } from "@/types/enajenacion-sse";
import type {
  EnajenacionActiveSession,
  EnajenacionActivityEntry,
  EnajenacionActivityResult,
  EnajenacionMqttPrecheckResponse,
} from "@/types/mqtt";

const ENAJENACION_ELIGIBLE_STATUSES = new Set([
  "asignada",
  "en_consignacion",
  "laboratorio",
]);

const SERVER_RITUAL_STEPS = ENAJENACION_FLOW_STEPS.filter(
  (step) => step.id !== "request",
);

const STATE_TO_STEP_ID: Record<string, string> = {
  DNF_SENT: "dnf",
  DNF_OK: "dnf",
  FISCAL_RIF_SENT: "fiscal-rif",
  FISCAL_RIF_OK: "fiscal-rif",
  HEADER_SENT: "header",
  HEADER_OK: "header",
  CONFIG_SENT: "config",
  CONFIG_OK: "config",
  REG_STATUS_SENT: "reg-status",
  REG_STATUS_OK: "reg-status",
  INVOICE_SENT: "invoice",
  INVOICE_OK: "invoice",
  CREDIT_NOTE_SENT: "credit-note",
  CREDIT_NOTE_OK: "credit-note",
  REPORT_Z_SENT: "report-z",
};

function activityResultBadgeClass(result: EnajenacionActivityResult): string {
  switch (result) {
    case "COMPLETED":
    case "PROCESSED":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "PUBLISHED":
    case "RECEIVED":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
    case "FAILED":
    case "REJECTED":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
    case "IGNORED":
    default:
      return "bg-amber-500/15 text-amber-800 dark:text-amber-300";
  }
}

function sseStatusLabel(status: string): string {
  switch (status) {
    case "open":
      return "SSE conectado";
    case "connecting":
      return "Conectando SSE…";
    case "reconnecting":
      return "Reconectando SSE…";
    case "closed":
      return "SSE desconectado";
    default:
      return "SSE inactivo";
  }
}

function formatActivityTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-VE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

type StepVisualStatus = "completed" | "active" | "failed" | "pending";

function deriveLatestSessionProgress(
  eventLog: EnajenacionSseEvent[],
  activeSession: EnajenacionActiveSession | null,
) {
  let latestStartIdx = -1;
  for (let i = eventLog.length - 1; i >= 0; i -= 1) {
    if (eventLog[i]?.type === "session_started") {
      latestStartIdx = i;
      break;
    }
  }
  const relevantEvents =
    latestStartIdx >= 0 ? eventLog.slice(latestStartIdx) : eventLog;

  const acceptedStepIds = new Set<string>();
  let latestPublishedStepId: string | null = null;
  let failedAtState: string | null = null;
  let sessionError: string | null = null;
  let isCompleted = false;

  for (const event of relevantEvents) {
    if (event.type === "session_started") {
      latestPublishedStepId = event.publishedStepId ?? "dnf";
      failedAtState = null;
      sessionError = null;
      isCompleted = false;
    } else if (event.type === "step_transition") {
      if (event.acceptedStepId) {
        acceptedStepIds.add(event.acceptedStepId);
      }
      if (event.publishedStepId) {
        latestPublishedStepId = event.publishedStepId;
      }
    } else if (event.type === "session_completed") {
      acceptedStepIds.add("report-z");
      latestPublishedStepId = null;
      isCompleted = true;
    } else if (event.type === "session_failed") {
      failedAtState = event.failedAtState ?? null;
      sessionError = event.reason ?? "Error desconocido en la sesión.";
      latestPublishedStepId = null;
    }
  }

  const activeStepId =
    isCompleted || failedAtState
      ? null
      : (latestPublishedStepId ??
        (activeSession?.state ? (STATE_TO_STEP_ID[activeSession.state] ?? null) : null));
  const failedStepId = failedAtState ? (STATE_TO_STEP_ID[failedAtState] ?? null) : null;

  const statuses: Record<string, StepVisualStatus> = {};
  for (const step of SERVER_RITUAL_STEPS) {
    if (isCompleted || acceptedStepIds.has(step.id)) {
      statuses[step.id] = "completed";
    } else if (failedStepId === step.id) {
      statuses[step.id] = "failed";
    } else if (activeStepId === step.id) {
      statuses[step.id] = "active";
    } else {
      statuses[step.id] = "pending";
    }
  }

  return { statuses, isCompleted, sessionError };
}

async function fetchDiagnosticsData(
  serial: string,
  macAddress: string,
  normalizedMac: string,
) {
  const [precheck, sessions, activityList] = await Promise.all([
    precheckEnajenacionMqtt(serial, macAddress),
    getEnajenacionActiveSessions(),
    getEnajenacionActivity({ mac: normalizedMac, limit: 15 }),
  ]);
  const activeSession =
    sessions.find((item) => item.mac.toUpperCase() === normalizedMac) ?? null;
  return {
    precheck,
    activeSession,
    activity: activityList.entries,
  };
}

export function ToolsEnajenacionRecoveryPanel({
  printer,
}: {
  printer: ToolsPrinter;
}) {
  const toast = useToast();
  const { reload: reloadPrinters } = useToolsPrinters();
  const section = TOOLS_SECTIONS.enajenacionRecovery;
  const normalizedMac = printer.macAddress ? compactMac(printer.macAddress) : "";
  const isEligibleStatus = ENAJENACION_ELIGIBLE_STATUSES.has(printer.status);

  const sse = useEnajenacionSse(
    printer.macAddress,
    Boolean(printer.macAddress) && isEligibleStatus,
  );

  const [precheck, setPrecheck] =
    useState<EnajenacionMqttPrecheckResponse | null>(null);
  const [activeSession, setActiveSession] =
    useState<EnajenacionActiveSession | null>(null);
  const [activity, setActivity] = useState<EnajenacionActivityEntry[]>([]);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);
  const [diagnosticsError, setDiagnosticsError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const refreshDiagnostics = useCallback(async () => {
    if (!printer.macAddress) return;
    setLoadingDiagnostics(true);
    setDiagnosticsError(null);
    try {
      const result = await fetchDiagnosticsData(
        printer.serial,
        printer.macAddress,
        normalizedMac,
      );
      setPrecheck(result.precheck);
      setActiveSession(result.activeSession);
      setActivity(result.activity);
    } catch (err) {
      setDiagnosticsError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el estado de enajenación.",
      );
    } finally {
      setLoadingDiagnostics(false);
    }
  }, [normalizedMac, printer.macAddress, printer.serial]);

  useEffect(() => {
    if (!printer.macAddress) return;
    let cancelled = false;
    void fetchDiagnosticsData(printer.serial, printer.macAddress, normalizedMac)
      .then((result) => {
        if (cancelled) return;
        setPrecheck(result.precheck);
        setActiveSession(result.activeSession);
        setActivity(result.activity);
        setDiagnosticsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setDiagnosticsError(
          err instanceof Error
            ? err.message
            : "No se pudo consultar el estado de enajenación.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [normalizedMac, printer.macAddress, printer.serial]);

  useEffect(() => {
    const type = sse.lastEvent?.type;
    if (!type || !printer.macAddress) return;
    let cancelled = false;

    if (type === "session_completed") {
      toast.success("Enajenación completada correctamente.");
      void reloadPrinters();
    }

    if (type === "session_completed" || type === "session_failed") {
      void fetchDiagnosticsData(printer.serial, printer.macAddress, normalizedMac)
        .then((result) => {
          if (cancelled) return;
          setPrecheck(result.precheck);
          setActiveSession(result.activeSession);
          setActivity(result.activity);
        })
        .catch(() => {});
    } else if (type === "session_started" || type === "step_transition") {
      void getEnajenacionActivity({ mac: normalizedMac, limit: 15 })
        .then((res) => {
          if (!cancelled) setActivity(res.entries);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [
    normalizedMac,
    printer.macAddress,
    printer.serial,
    reloadPrinters,
    sse.lastEvent,
    toast,
  ]);

  const {
    statuses: stepStatuses,
    isCompleted,
    sessionError,
  } = useMemo(
    () => deriveLatestSessionProgress(sse.eventLog, activeSession),
    [activeSession, sse.eventLog],
  );

  const displayedError = sessionError ?? sse.sessionError;

  const handleConfirmRetry = async () => {
    setSubmitting(true);
    try {
      const started = await retryEnajenacionMqtt(printer.id);
      setActiveSession(started);
      setConfirmOpen(false);
      toast.success(
        "Reintento de enajenación iniciado. Esperando respuesta de la impresora…",
      );
      void refreshDiagnostics();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo iniciar el reintento de enajenación.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ToolsPage>
      <section className={toolsSubsectionClass}>
        <ToolsSectionHeading
          icon={section.icon}
          tone={section.tone}
          title={section.title}
          description={section.description}
          actions={
            printer.macAddress ? (
              <button
                type="button"
                onClick={() => void refreshDiagnostics()}
                disabled={loadingDiagnostics}
                className={toolsActionButtonClass}
              >
                <RefreshCw
                  className={cn("size-4", loadingDiagnostics && "animate-spin")}
                  aria-hidden
                />
                Actualizar
              </button>
            ) : null
          }
        />

        <ToolsPrinterMacGuard macAddress={printer.macAddress}>
          {!isEligibleStatus ? (
            <EmptyState
              compact
              title="Impresora no elegible para enajenación MQTT"
              description={`El estatus actual es "${printer.estado}". Esta herramienta solo aplica a impresoras en estatus Asignada, En consignación o Laboratorio.`}
            />
          ) : (
            <div className="space-y-4">
              {diagnosticsError ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{diagnosticsError}</span>
                </div>
              ) : null}

              <div className={toolsPanelSectionClass}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-card-foreground">
                        Precheck de requisitos
                      </span>
                      {precheck ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                            precheck.ready
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300",
                          )}
                        >
                          {precheck.ready ? (
                            <CheckCircle2 className="size-3.5" aria-hidden />
                          ) : (
                            <XCircle className="size-3.5" aria-hidden />
                          )}
                          {precheck.ready ? "Lista para reintentar" : "Bloqueada"}
                        </span>
                      ) : null}
                      {activeSession ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300">
                          <Loader2 className="size-3 animate-spin" aria-hidden />
                          Sesión activa: {activeSession.state}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted sm:text-sm">
                      {precheck
                        ? precheck.ready
                          ? "La impresora cumple cliente, RIF, dirección, encabezado de ticket y estatus de pago. Asegúrate de que esté encendida y conectada al broker MQTT."
                          : precheck.message ?? "Faltan requisitos para enajenar."
                        : "Verificando precondiciones de enajenación…"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    disabled={!precheck?.ready || submitting || loadingDiagnostics}
                    className={cn(toolsPrimaryButtonClass, "shrink-0")}
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : (
                      <RotateCcw className="size-4" aria-hidden />
                    )}
                    Reintentar enajenación MQTT
                  </button>
                </div>
              </div>

              {isCompleted ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <div>
                    <p className="font-medium">
                      Enajenación completada correctamente
                    </p>
                    <p className="mt-0.5 text-xs opacity-90">
                      El Reporte Z fue aceptado y el estatus de la impresora se actualizó en AEG Core.
                    </p>
                  </div>
                </div>
              ) : null}

              {displayedError ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                  <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <div>
                    <p className="font-medium">Sesión fallida</p>
                    <p className="mt-0.5 text-xs">{displayedError}</p>
                  </div>
                </div>
              ) : null}

              <div className={toolsPanelSectionClass}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-card-foreground">
                      Progreso del ritual en vivo
                    </h3>
                    <p className="text-xs text-muted">
                      Secuencia de comandos enviados por AEG Core hacia la impresora ({normalizedMac}).
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      sse.status === "open"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-500/15 text-slate-700 dark:text-slate-300",
                    )}
                  >
                    {sseStatusLabel(sse.status)}
                  </span>
                </div>

                <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {SERVER_RITUAL_STEPS.map((step) => {
                    const status = stepStatuses[step.id] ?? "pending";
                    return (
                      <li
                        key={step.id}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs",
                          status === "completed" &&
                            "border-emerald-500/30 bg-emerald-500/[0.06]",
                          status === "active" &&
                            "border-sky-500/40 bg-sky-500/[0.08]",
                          status === "failed" &&
                            "border-rose-500/40 bg-rose-500/[0.08]",
                          status === "pending" &&
                            "border-border bg-background/60 text-muted",
                        )}
                      >
                        <span className="mt-0.5 shrink-0">
                          {status === "completed" ? (
                            <CheckCircle2
                              className="size-4 text-emerald-600 dark:text-emerald-400"
                              aria-hidden
                            />
                          ) : status === "active" ? (
                            <Loader2
                              className="size-4 animate-spin text-sky-600 dark:text-sky-400"
                              aria-hidden
                            />
                          ) : status === "failed" ? (
                            <XCircle
                              className="size-4 text-rose-600 dark:text-rose-400"
                              aria-hidden
                            />
                          ) : (
                            <Clock className="size-4 text-muted" aria-hidden />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-card-foreground">
                            Paso {step.step} · {step.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {status === "completed"
                              ? "Aceptado"
                              : status === "active"
                                ? "Esperando respuesta…"
                                : status === "failed"
                                  ? "Falló en este paso"
                                  : "Pendiente"}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className={toolsPanelSectionClass}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-card-foreground">
                      Actividad reciente de enajenación
                    </h3>
                    <p className="text-xs text-muted">
                      Últimos eventos registrados para {printer.serial} ({normalizedMac}).
                    </p>
                  </div>
                </div>

                {activity.length === 0 ? (
                  <p className="text-xs text-muted">
                    No hay eventos recientes de enajenación para esta impresora.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {activity.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-lg border border-border bg-background px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-medium",
                                activityResultBadgeClass(entry.result),
                              )}
                            >
                              {activityResultLabel(entry.result)}
                            </span>
                            <span className="font-medium text-card-foreground">
                              {directionLabel(entry.direction)}
                            </span>
                            {entry.sessionState ? (
                              <span className="font-mono text-[11px] text-muted">
                                {entry.sessionState}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[11px] text-muted">
                            {formatActivityTime(entry.at)}
                          </span>
                        </div>
                        {entry.detail ? (
                          <p className="mt-1 text-card-foreground">
                            {entry.detail}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </ToolsPrinterMacGuard>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        loading={submitting}
        title="¿Reintentar enajenación por MQTT?"
        message={
          activeSession
            ? `Hay una sesión activa en estado ${activeSession.state} que será reemplazada. El servidor enviará la secuencia completa (DNF, RIF, encabezado, configuración, StaInf, factura y NC de prueba y Reporte Z) directamente a ${printer.serial}.`
            : `El servidor iniciará la secuencia completa de enajenación por MQTT (DNF, RIF, encabezado, configuración, StaInf, factura y NC de prueba y Reporte Z) directamente hacia ${printer.serial} sin esperar ptrEnajenar.`
        }
        confirmLabel="Iniciar reintento"
        onConfirm={() => void handleConfirmRetry()}
        onCancel={() => {
          if (!submitting) setConfirmOpen(false);
        }}
      />
    </ToolsPage>
  );
}
