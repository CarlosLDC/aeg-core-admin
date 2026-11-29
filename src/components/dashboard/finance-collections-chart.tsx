"use client";

import { useMemo, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatMoney } from "@/lib/datetime-form";
import type { FinanceMonthlyCollection } from "@/lib/finance-dashboard-data";
import { cn } from "@/lib/utils";

type FinanceCollectionsChartProps = {
  data: FinanceMonthlyCollection[];
  className?: string;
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

/**
 * Gráfico compacto de recaudación mensual para los últimos 6 meses.
 */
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
  const trend = useMemo(() => collectionsTrend(data), [data]);
  const maxAmount = Math.max(1, ...data.map((month) => month.amount));
  const hasCollections = totalAmount > 0 || totalPayments > 0;

  const width = 520;
  const height = 190;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const barGap = 16;
  const barW = Math.max(
    22,
    (chartW - barGap * Math.max(data.length - 1, 0)) / Math.max(data.length, 1),
  );

  const yTicks = [0, 0.5, 1].map((t) => ({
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
        "rounded-xl border border-border bg-card p-5 shadow-sm",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-card-foreground">
            Recaudación
          </h3>
          <p className="text-xs text-muted">Últimos 6 meses</p>
        </div>

        <div className="flex items-baseline gap-2.5 text-right">
          <span className="text-lg font-semibold tabular-nums text-card-foreground">
            {formatMoney(totalAmount)}
          </span>
          {trend ? (
            <span
              title={`Variación respecto a ${trend.label}`}
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
                trend.delta >= 0
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-500/10 text-rose-700 dark:text-rose-300",
              )}
            >
              {trend.delta >= 0 ? (
                <TrendingUp className="size-3" aria-hidden />
              ) : (
                <TrendingDown className="size-3" aria-hidden />
              )}
              {trend.delta >= 0 ? "+" : ""}
              {trend.delta}%
            </span>
          ) : null}
        </div>
      </div>

      {!hasCollections ? (
        <div className="mt-4 flex h-44 items-center justify-center rounded-lg border border-dashed border-border bg-foreground/[0.02]">
          <EmptyState
            compact
            className="py-6"
            title="Sin pagos en los últimos 6 meses"
            description="Los abonos comerciales aparecerán aquí por mes."
          />
        </div>
      ) : (
        <div className="relative mt-4 w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full"
            preserveAspectRatio="xMidYMid meet"
            onMouseLeave={() => setHoveredIndex(null)}
            role="img"
            aria-label="Recaudación mensual de los últimos 6 meses"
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
                  className="stroke-border/50"
                  strokeWidth={1}
                  strokeDasharray={tick.t === 0 ? undefined : "4 4"}
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 3}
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
                    rx={6}
                    fill="url(#finance-bar-fill)"
                    opacity={isHovered ? 1 : 0.85}
                  />
                  <text
                    x={x + barW / 2}
                    y={height - 6}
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
          </svg>

          {hovered ? (
            <div
              className="pointer-events-none absolute top-0 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs shadow-md"
              style={{
                left: `${(((hoveredX ?? 0) / width) * 100).toFixed(1)}%`,
                transform: "translateX(-50%)",
              }}
            >
              <p className="font-semibold capitalize text-card-foreground">
                {hovered.shortLabel}
              </p>
              <p className="tabular-nums text-card-foreground">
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
