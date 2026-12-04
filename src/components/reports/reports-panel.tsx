"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, type LucideIcon } from "lucide-react";
import { useToast } from "@/context/toast-provider";
import { todayIsoDate } from "@/lib/datetime-form";
import { downloadReport, fetchReportSettings } from "@/lib/reports-api";
import { addIsoDays, weeklyReportEnd } from "@/lib/report-period";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import { ApiError } from "@/types/auth";

type ReportKey = "weekly" | "monthly" | "seniat";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatDay(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

const dateFieldClass = "w-40 min-w-40 max-w-40 shrink-0";
const customsFieldClass = "w-28 min-w-28 max-w-28 shrink-0";
const periodFieldClass = "w-56 min-w-56 max-w-56 shrink-0";

const downloadButtonClass =
  "inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-32";

export function ReportsPanel() {
  const toast = useToast();
  const [from, setFrom] = useState(() => addIsoDays(todayIsoDate(), -7));
  const [period, setPeriod] = useState(currentMonth);
  const [customs, setCustoms] = useState("0");
  const [busy, setBusy] = useState<ReportKey | null>(null);
  const weekEnd = weeklyReportEnd(from);
  const customsCount = /^\d+$/.test(customs) ? Number(customs) : null;

  useEffect(() => {
    let cancelled = false;
    fetchReportSettings()
      .then((settings) => {
        if (cancelled) return;
        const stored = Number.isInteger(settings.customsInventory)
          ? settings.customsInventory
          : 0;
        setCustoms(String(Math.max(0, stored)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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
      <ReportRow
        icon={FileSpreadsheet}
        title="Reporte semanal"
        description="Enajenaciones de la semana, por estado."
        format="XLSX"
        controls={
          <div className="flex w-max max-w-full flex-wrap items-end gap-2 lg:flex-nowrap">
            <label className={dateFieldClass}>
              <ControlLabel>Inicio</ControlLabel>
              <input
                type="date"
                className={cn(formFieldInputClass, "min-w-0")}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </label>
            <span className="flex h-10 items-center text-muted" aria-hidden>
              —
            </span>
            <div className={dateFieldClass}>
              <ControlLabel>Cierre</ControlLabel>
              <div
                className={cn(
                  formFieldInputClass,
                  "flex items-center bg-foreground/[0.03] tabular-nums text-card-foreground",
                )}
                aria-readonly="true"
              >
                {formatDay(weekEnd)}
              </div>
            </div>
            <label className={customsFieldClass}>
              <ControlLabel>En aduanas</ControlLabel>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                className={formFieldInputClass}
                value={customs}
                onChange={(event) => {
                  const next = event.target.value;
                  if (next === "" || /^\d+$/.test(next)) setCustoms(next);
                }}
              />
            </label>
          </div>
        }
        busy={busy === "weekly"}
        disabled={busy !== null || !from || customsCount === null}
        onDownload={() =>
          void run(
            "weekly",
            `/api/reports/weekly?from=${from}&to=${weekEnd}&customs=${customsCount}`,
            "reporte-semanal.xlsx",
          )
        }
      />

      <ReportRow
        icon={FileText}
        title="Reporte mensual"
        description="Declaración XML del proveedor."
        format="XML"
        controls={
          <label className={periodFieldClass}>
            <ControlLabel>Periodo</ControlLabel>
            <input
              type="month"
              className={formFieldInputClass}
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            />
          </label>
        }
        busy={busy === "monthly"}
        disabled={busy !== null || !period}
        onDownload={() =>
          void run(
            "monthly",
            `/api/reports/monthly?period=${period}`,
            `reporte-mensual-${period}.xml`,
          )
        }
      />

      <ReportRow
        icon={FileSpreadsheet}
        title="Libro SENIAT"
        description="Equipos, inspecciones, distribuidores y software."
        format="XLSX"
        busy={busy === "seniat"}
        disabled={busy !== null}
        onDownload={() =>
          void run("seniat", "/api/reports/seniat", "reporte-seniat.xlsx")
        }
      />
    </ul>
  );
}

function ReportRow({
  icon: Icon,
  title,
  description,
  format,
  controls,
  busy,
  disabled,
  onDownload,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  format: string;
  controls?: ReactNode;
  busy: boolean;
  disabled: boolean;
  onDownload: () => void;
}) {
  return (
    <li className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:px-6">
      <div className="flex min-w-0 items-start gap-3 lg:max-w-sm">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-accent">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-card-foreground">{title}</h2>
            <span className="rounded bg-foreground/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-muted">
              {format}
            </span>
          </div>
          <p className="mt-0.5 text-sm leading-5 text-muted">{description}</p>
        </div>
      </div>

      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
        {controls}
        <button
          type="button"
          className={downloadButtonClass}
          disabled={disabled}
          onClick={onDownload}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          Descargar
        </button>
      </div>
    </li>
  );
}

function ControlLabel({ children }: { children: ReactNode }) {
  return (
    <span className="mb-1.5 block text-xs font-medium text-muted">{children}</span>
  );
}
