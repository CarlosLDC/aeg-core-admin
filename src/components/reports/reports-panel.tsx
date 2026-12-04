"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { FieldLabel } from "@/components/ui/field-label";
import { pageToolbarButtonClass } from "@/components/ui/page-toolbar";
import { useToast } from "@/context/toast-provider";
import { downloadReport } from "@/lib/reports-api";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import { ApiError } from "@/types/auth";

type ReportKey = "weekly" | "monthly" | "seniat";

function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function ReportsPanel() {
  const toast = useToast();
  const [from, setFrom] = useState(() => {
    const start = new Date();
    start.setDate(start.getDate() - 6);
    return isoDate(start);
  });
  const [to, setTo] = useState(() => isoDate(new Date()));
  const [period, setPeriod] = useState(currentMonth);
  const [busy, setBusy] = useState<ReportKey | null>(null);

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
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <div>
          <h2 className="text-base font-semibold">Reporte semanal</h2>
          <p className="mt-1 text-sm text-muted">
            Máquinas enajenadas en el rango, por estado, con detalle, precios
            e inventario. El tránsito en aduanas queda en 0.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <label>
            <FieldLabel>Desde</FieldLabel>
            <input
              type="date"
              className={formFieldInputClass}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label>
            <FieldLabel>Hasta</FieldLabel>
            <input
              type="date"
              className={formFieldInputClass}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          className={cn(
            pageToolbarButtonClass,
            "bg-accent text-accent-foreground disabled:opacity-50",
          )}
          disabled={busy !== null || !from || !to}
          onClick={() => {
            if (from > to) {
              toast.error("La fecha inicial no puede ser posterior a la final.");
              return;
            }
            void run(
              "weekly",
              `/api/reports/weekly?from=${from}&to=${to}`,
              "reporte-semanal.xlsx",
            );
          }}
        >
          {busy === "weekly" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          Descargar Excel
        </button>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <div>
          <h2 className="text-base font-semibold">Reporte mensual</h2>
          <p className="mt-1 text-sm text-muted">
            Declaración XML del proveedor, con las enajenaciones del mes
            agrupadas por distribuidor.
          </p>
        </div>
        <label>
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
          className={cn(
            pageToolbarButtonClass,
            "mt-auto bg-accent text-accent-foreground disabled:opacity-50",
          )}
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
          Descargar XML
        </button>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
        <div>
          <h2 className="text-base font-semibold">Libro SENIAT</h2>
          <p className="mt-1 text-sm text-muted">
            Equipos enajenados, inspecciones, distribuidores y software.
            Repuestos y estatus de transmisión salen solo con el encabezado.
          </p>
        </div>
        <button
          type="button"
          className={cn(
            pageToolbarButtonClass,
            "mt-auto bg-accent text-accent-foreground disabled:opacity-50",
          )}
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
          Descargar Excel
        </button>
      </section>
    </div>
  );
}
