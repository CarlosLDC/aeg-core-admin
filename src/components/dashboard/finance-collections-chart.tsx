"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { TrendingDown, TrendingUp } from "lucide-react";
import { CommercialInvoiceCollectionStatusBadge } from "@/components/commercial-invoices/commercial-invoice-badges";
import { CommercialPaymentMethodBadge } from "@/components/commercial-payments/commercial-payment-method-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatMoney } from "@/lib/datetime-form";
import type {
  FinanceMonthlyCollection,
  FinancePaymentMethodSummary,
  FinanceStatusBreakdownItem,
} from "@/lib/finance-dashboard-data";
import { commercialInvoicesListPath } from "@/lib/resource-routes";
import { cn } from "@/lib/utils";
import type { CommercialInvoiceCollectionStatus } from "@/types/commercial-invoice";

type FinanceCollectionsChartProps = {
  data: FinanceMonthlyCollection[];
  className?: string;
};

const STATUS_BAR_COLOR: Record<CommercialInvoiceCollectionStatus, string> = {
  PAGADO: "bg-emerald-500",
  PAGO_PARCIAL: "bg-sky-500",
  DEBE_IVA: "bg-amber-500",
  PENDIENTE_PAGO: "bg-rose-500",
  POR_FACTURAR: "bg-orange-500",
  SIN_CARGO: "bg-slate-400",
};

function collectionsTrend(data: FinanceMonthlyCollection[]): {
  delta: number;
  label: string;
} | null {
  if (data.length < 2) return null;
  const prev = data[data.length - 2]?.amount ?? 0;
  const last = data[data.length - 1]?.amount ?? 0;
  if (prev === 0 && last === 0) return null;
  const delta =
    prev === 0
      ? last > 0
        ? 100
        : 0
      : Math.round(((last - prev) / prev) * 100);
  return { delta, label: data[data.length - 2]?.label ?? "" };
}

function formatCompactMoneyTick(value: number): string {
  if (value <= 0) return "$0";
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  return `$${Math.round(value)}`;
}

export function FinanceCollectionsChart({
  data,
  className,
}: FinanceCollectionsChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const totalAmount = useMemo(
    () => data.reduce((sum, month) => sum + month.amount, 0),
    [data],
  );
  const totalPayments = useMemo(
    () => data.reduce((sum, month) => sum + month.count, 0),
    [data],
  );
  const monthlyAvg = data.length > 0 ? totalAmount / data.length : 0;
  const trend = useMemo(() => collectionsTrend(data), [data]);
  const maxAmount = Math.max(1, ...data.map((month) => month.amount));
  const hasCollections = totalAmount > 0 || totalPayments > 0;

  const width = 560;
  const height = 220;
  const padLeft = 52;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const barGap = 14;
  const barW = Math.max(
    20,
    (chartW - barGap * Math.max(data.length - 1, 0)) / Math.max(data.length, 1),
  );

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    t,
    value: maxAmount * t,
    y: padTop + chartH * (1 - t),
  }));

  const hovered = hoveredIndex != null ? data[hoveredIndex] : null;
  const hoveredX =
    hoveredIndex != null ? padLeft + hoveredIndex * (barW + barGap) + barW / 2 : null;

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6",
        className,
      )}
    >
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-card-foreground">
            Recaudación mensual
          </h3>
          <p className="mt-0.5 text-sm text-muted">
            Ingresos por pagos comerciales en los últimos 6 meses
          </p>
        </div>

        <dl className="flex flex-wrap gap-4 sm:gap-6 sm:text-right">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Total (6 meses)
            </dt>
            <dd className="text-xl font-semibold tabular-nums text-card-foreground sm:text-2xl">
              {formatMoney(totalAmount)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Promedio / mes
            </dt>
            <dd className="text-xl font-semibold tabular-nums text-card-foreground sm:text-2xl">
              {formatMoney(monthlyAvg)}
            </dd>
          </div>
          {trend ? (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                vs. {trend.label}
              </dt>
              <dd
                className={cn(
                  "inline-flex items-center justify-end gap-1 text-lg font-semibold tabular-nums",
                  trend.delta >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400",
                )}
              >
                {trend.delta >= 0 ? (
                  <TrendingUp className="size-4" aria-hidden />
                ) : (
                  <TrendingDown className="size-4" aria-hidden />
                )}
                {trend.delta >= 0 ? "+" : ""}
                {trend.delta}%
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {!hasCollections ? (
        <div className="mt-6 flex h-56 items-center justify-center rounded-lg border border-dashed border-border bg-foreground/[0.02]">
          <EmptyState
            compact
            className="py-8"
            title="Sin pagos registrados en los últimos 6 meses"
            description="Los abonos comerciales aparecerán aquí por mes de cobro."
          />
        </div>
      ) : (
        <div className="relative mt-6 w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full"
            preserveAspectRatio="xMidYMid meet"
            onMouseLeave={() => setHoveredIndex(null)}
            role="img"
            aria-label="Histograma de recaudación mensual"
          >
            <defs>
              <linearGradient id="finance-bar-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => (
              <g key={tick.t}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  className="stroke-border/60"
                  strokeWidth={1}
                  strokeDasharray={tick.t === 0 ? undefined : "4 4"}
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-current text-[10px] text-muted"
                >
                  {formatCompactMoneyTick(tick.value)}
                </text>
              </g>
            ))}

            {data.map((month, index) => {
              const barH = (month.amount / maxAmount) * chartH;
              const x = padLeft + index * (barW + barGap);
              const y = padTop + chartH - barH;
              const isHovered = hoveredIndex === index;

              return (
                <g key={month.key}>
                  <rect
                    x={x - 6}
                    y={padTop}
                    width={barW + 12}
                    height={chartH + padBottom}
                    fill="transparent"
                    onMouseEnter={() => setHoveredIndex(index)}
                  />
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(barH, month.amount > 0 ? 4 : 0)}
                    rx={4}
                    fill="url(#finance-bar-fill)"
                    opacity={isHovered ? 1 : 0.86}
                  />
                  <text
                    x={x + barW / 2}
                    y={height - 8}
                    textAnchor="middle"
                    className={cn(
                      "fill-current text-[10px] capitalize",
                      isHovered
                        ? "font-semibold text-card-foreground"
                        : "text-muted",
                    )}
                  >
                    {month.shortLabel}
                  </text>
                </g>
              );
            })}

            {hoveredX != null ? (
              <line
                x1={hoveredX}
                y1={padTop}
                x2={hoveredX}
                y2={padTop + chartH}
                className="stroke-emerald-500/40"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            ) : null}
          </svg>

          {hovered ? (
            <div
              className="pointer-events-none absolute top-0 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-lg"
              style={{
                left: `${(((hoveredX ?? 0) / width) * 100).toFixed(1)}%`,
                transform: "translateX(-50%)",
              }}
            >
              <p className="font-semibold capitalize text-card-foreground">
                {hovered.shortLabel}
              </p>
              <p className="mt-0.5 tabular-nums text-card-foreground">
                {formatMoney(hovered.amount)}
              </p>
              <p className="tabular-nums text-muted">
                {hovered.count} pago{hovered.count === 1 ? "" : "s"}
              </p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

type FinancePortfolioBreakdownProps = {
  statusBreakdown: FinanceStatusBreakdownItem[];
  paymentMethodBreakdown: FinancePaymentMethodSummary[];
  paymentMethodPeriodLabel: string;
  className?: string;
};

export function FinancePortfolioBreakdown({
  statusBreakdown,
  paymentMethodBreakdown,
  paymentMethodPeriodLabel,
  className,
}: FinancePortfolioBreakdownProps) {
  const totalOrders = useMemo(
    () => statusBreakdown.reduce((sum, item) => sum + item.count, 0),
    [statusBreakdown],
  );

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-6 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6",
        className,
      )}
    >
      <section>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-card-foreground">
              Cartera por estado de cobro
            </h3>
            <p className="mt-0.5 text-sm text-muted">
              Haz clic en un estado para abrir sus órdenes
            </p>
          </div>
          <span className="rounded-full bg-foreground/5 px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted">
            {totalOrders} {totalOrders === 1 ? "orden" : "órdenes"}
          </span>
        </div>

        <ul className="mt-4 space-y-2.5">
          {statusBreakdown.map((item) => {
            const pct =
              totalOrders > 0
                ? Math.round((item.count / totalOrders) * 100)
                : 0;
            return (
              <li key={item.status}>
                <Link
                  href={`${commercialInvoicesListPath}?estadoCobro=${item.status}`}
                  className="block rounded-lg border border-border/70 bg-background/40 px-3 py-2.5 transition-colors hover:border-accent/40 hover:bg-accent/[0.03]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CommercialInvoiceCollectionStatusBadge
                        status={item.status}
                      />
                      <span className="text-xs font-medium tabular-nums text-muted">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-card-foreground">
                      {item.pendingAmount > 0
                        ? `Pendiente: ${formatMoney(item.pendingAmount)}`
                        : item.totalAmount > 0
                          ? `Total: ${formatMoney(item.totalAmount)}`
                          : "—"}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        STATUS_BAR_COLOR[item.status],
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="border-t border-border pt-5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-card-foreground">
            Ingresos por método / banco
          </h4>
          <span className="text-xs text-muted">{paymentMethodPeriodLabel}</span>
        </div>

        {paymentMethodBreakdown.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Aún no hay pagos comerciales registrados.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {paymentMethodBreakdown.map((item) => (
              <li
                key={item.method}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/40 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <CommercialPaymentMethodBadge method={item.method} />
                  <span className="text-xs text-muted tabular-nums">
                    {item.count} pago{item.count === 1 ? "" : "s"} ·{" "}
                    {item.sharePct}%
                  </span>
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-card-foreground">
                  {formatMoney(item.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
