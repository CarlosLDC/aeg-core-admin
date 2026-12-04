"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { useToast } from "@/context/toast-provider";
import { formatDate, todayIsoDate } from "@/lib/datetime-form";
import { downloadReport } from "@/lib/reports-api";
import { addIsoDays, weeklyReportEnd } from "@/lib/report-period";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import { ApiError } from "@/types/auth";

type ReportKey = "weekly" | "monthly" | "seniat";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const downloadButtonClass =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:border-accent/40 hover:bg-accent/5 disabled:cursor-not-allowed disabled:opacity-50";

export function ReportsPanel() {
  const toast = useToast();
  const [from, setFrom] = useState(() => addIsoDays(todayIsoDate(), -7));
  const [period, setPeriod] = useState(currentMonth);
  const [busy, setBusy] = useState<ReportKey | null>(null);
  const weekEnd = weeklyReportEnd(from);

  async function run(key: ReportKey, path: string, fallback: string) {
    setBusy(key);
    try {
      await downloadReport(path, fallback);
      toast.success("Descarga lista.");
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : "No se pudo descargar el reporte.";
      toast.error(message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <li className="flex flex-col gap-4 p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 lg:pb-1">
          <h2 className="text-sm font-semibold">Semanal</h2>
          <p className="mt-1 text-sm text-muted">
            Enajenaciones de la semana, por estado.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="w-full sm:w-44">
            <FieldLabel>Inicio</FieldLabel>
            <input
              type="date"
              className={formFieldInputClass}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <p className="flex h-10 items-center text-sm text-muted tabular-nums">
            Hasta {formatDate(weekEnd)}
          </p>
          <button
            type="button"
            className={cn(downloadButtonClass, "w-full sm:w-auto")}
            disabled={busy !== null || !from}
            onClick={() =>
              void run(
                "weekly",
                `/api/reports/weekly?from=${from}&to=${weekEnd}`,
                "reporte-semanal.xlsx",
              )
            }
          >
            {busy === "weekly" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Descargar
          </button>
        </div>
      </li>

      <li className="flex flex-col gap-4 p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 lg:pb-1">
          <h2 className="text-sm font-semibold">Mensual</h2>
          <p className="mt-1 text-sm text-muted">Declaración XML del mes.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="w-full sm:w-44">
            <FieldLabel>Periodo</FieldLabel>
            <input
              type="month"
              className={formFieldInputClass}
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={cn(downloadButtonClass, "w-full sm:w-auto")}
            disabled={busy !== null || !period}
            onClick={() =>
              void run(
                "monthly",
                `/api/reports/monthly?period=${period}`,
                `reporte-mensual-${period}.xml`,
              )
            }
          >
            {busy === "monthly" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Descargar
          </button>
        </div>
      </li>

      <li className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Libro SENIAT</h2>
          <p className="mt-1 text-sm text-muted">
            Equipos, inspecciones, distribuidores y software.
          </p>
        </div>
        <button
          type="button"
          className={cn(downloadButtonClass, "w-full sm:w-auto")}
          disabled={busy !== null}
          onClick={() =>
            void run("seniat", "/api/reports/seniat", "reporte-seniat.xlsx")
          }
        >
          {busy === "seniat" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          Descargar
        </button>
      </li>
    </ul>
  );
}
