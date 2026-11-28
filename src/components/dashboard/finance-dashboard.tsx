"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  FileClock,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { StatCard } from "@/components/admin/stat-card";
import {
  CommercialInvoiceCollectionStatusBadge,
  CommercialInvoiceModalityBadge,
} from "@/components/commercial-invoices/commercial-invoice-badges";
import { CommercialInvoiceFormDialog } from "@/components/commercial-invoices/commercial-invoice-form-dialog";
import { CommercialPaymentFormDialog } from "@/components/commercial-payments/commercial-payment-form-dialog";
import { CommercialPaymentMethodBadge } from "@/components/commercial-payments/commercial-payment-method-badge";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import {
  FinanceCollectionsChart,
  FinancePortfolioBreakdown,
} from "@/components/dashboard/finance-collections-chart";
import { ClickableTableRow } from "@/components/ui/clickable-table-row";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  TableQuickFilterButton,
  TableQuickFilters,
} from "@/components/ui/table-quick-filters";
import { TableScroll } from "@/components/ui/table-scroll";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useAuth } from "@/context/auth-provider";
import { useCompanyScope } from "@/context/company-scope-provider";
import { useToast } from "@/context/toast-provider";
import {
  COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS,
  formatCommercialInvoiceTitle,
  toCommercialInvoiceRequest,
} from "@/lib/commercial-invoice-form";
import {
  createCommercialInvoice,
  getCommercialInvoicesErrorMessage,
} from "@/lib/commercial-invoices-api";
import { toCommercialPaymentRequest } from "@/lib/commercial-payment-form";
import {
  createCommercialPayment,
  getCommercialPaymentsErrorMessage,
} from "@/lib/commercial-payments-api";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import {
  FINANCE_PENDING_PRIORITY,
  FINANCE_PENDING_STATUSES,
  isFinancePendingStatus,
  loadFinanceDashboardData,
  type FinanceDashboardSnapshot,
  type FinancePendingStatus,
} from "@/lib/finance-dashboard-data";
import {
  branchPath,
  commercialInvoicePath,
  commercialInvoicesListPath,
  commercialPaymentPath,
  commercialPaymentsListPath,
  companyPath,
  printersListPath,
} from "@/lib/resource-routes";
import { cn } from "@/lib/utils";
import type { CommercialInvoiceFormValues } from "@/types/commercial-invoice";
import type { CommercialPaymentFormValues } from "@/types/commercial-payment";

type PendingStatusFilter = "all" | FinancePendingStatus;

function ageBadgeClass(ageDays: number): string {
  if (ageDays >= 30) {
    return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
  }
  if (ageDays >= 15) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200";
  }
  return "border-border bg-foreground/5 text-muted";
}

function alertToneClass(tone: "rose" | "amber" | "sky"): string {
  switch (tone) {
    case "rose":
      return "border-rose-500/25 bg-rose-500/[0.06] hover:border-rose-500/45";
    case "amber":
      return "border-amber-500/25 bg-amber-500/[0.06] hover:border-amber-500/45";
    case "sky":
      return "border-sky-500/25 bg-sky-500/[0.06] hover:border-sky-500/45";
  }
}

function alertIconClass(tone: "rose" | "amber" | "sky"): string {
  switch (tone) {
    case "rose":
      return "text-rose-600 dark:text-rose-400";
    case "amber":
      return "text-amber-600 dark:text-amber-400";
    case "sky":
      return "text-sky-600 dark:text-sky-400";
  }
}

export function FinanceDashboard() {
  const { user } = useAuth();
  const { scope, loading: scopeLoading } = useCompanyScope();
  const toast = useToast();

  const [snapshot, setSnapshot] = useState<FinanceDashboardSnapshot | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pendingStatusFilter, setPendingStatusFilter] =
    useState<PendingStatusFilter>("all");

  // Modal de pago comercial
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentDefaultInvoiceId, setPaymentDefaultInvoiceId] = useState<
    number | null
  >(null);
  const [paymentLockInvoice, setPaymentLockInvoice] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentFormError, setPaymentFormError] = useState<string | null>(null);

  // Modal de nueva orden
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [invoiceFormError, setInvoiceFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await loadFinanceDashboardData({
        branches: scope?.branches ?? [],
        companies: scope?.companies ?? [],
      });
      setSnapshot(data);
    } catch (err) {
      setSnapshot(null);
      setLoadError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar el panel de cobranza.",
      );
    } finally {
      setLoading(false);
    }
  }, [user, scope]);

  useEffect(() => {
    if (!user || scopeLoading) return;
    queueMicrotask(() => {
      void load();
    });
  }, [user, scopeLoading, load]);

  const pendingCountsByStatus = useMemo(() => {
    const counts: Record<FinancePendingStatus, number> = {
      PENDIENTE_PAGO: 0,
      PAGO_PARCIAL: 0,
      DEBE_IVA: 0,
      POR_FACTURAR: 0,
    };
    if (!snapshot) return counts;
    for (const row of snapshot.pendingInvoices) {
      counts[row.status] += 1;
    }
    return counts;
  }, [snapshot]);

  const filteredPendingRows = useMemo(() => {
    if (!snapshot) return [];
    const rows =
      pendingStatusFilter === "all"
        ? snapshot.pendingInvoices
        : snapshot.pendingInvoices.filter(
            (row) => row.status === pendingStatusFilter,
          );
    return rows.slice(0, 10);
  }, [snapshot, pendingStatusFilter]);

  const totalFilteredPendingCount = useMemo(() => {
    if (!snapshot) return 0;
    return pendingStatusFilter === "all"
      ? snapshot.pendingInvoices.length
      : pendingCountsByStatus[pendingStatusFilter];
  }, [snapshot, pendingStatusFilter, pendingCountsByStatus]);

  const prioritizedInvoicesForPayment = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.allInvoices].sort((a, b) => {
      const aPending = isFinancePendingStatus(a.estadoCobro);
      const bPending = isFinancePendingStatus(b.estadoCobro);
      if (aPending !== bPending) return aPending ? -1 : 1;
      if (aPending && bPending) {
        const pDiff =
          FINANCE_PENDING_PRIORITY[a.estadoCobro as FinancePendingStatus] -
          FINANCE_PENDING_PRIORITY[b.estadoCobro as FinancePendingStatus];
        if (pDiff !== 0) return pDiff;
      }
      return b.createdAt.localeCompare(a.createdAt, "es");
    });
  }, [snapshot]);

  function openQuickPayment(invoiceId?: number) {
    setPaymentFormError(null);
    if (invoiceId != null) {
      setPaymentDefaultInvoiceId(invoiceId);
      setPaymentLockInvoice(true);
    } else {
      setPaymentDefaultInvoiceId(
        snapshot?.pendingInvoices[0]?.invoice.id ?? null,
      );
      setPaymentLockInvoice(false);
    }
    setPaymentDialogOpen(true);
  }

  async function handlePaymentSubmit(values: CommercialPaymentFormValues) {
    const bodyOrError = toCommercialPaymentRequest(values);
    if (typeof bodyOrError === "string") {
      setPaymentFormError(bodyOrError);
      return;
    }

    setSavingPayment(true);
    setPaymentFormError(null);
    try {
      const created = await createCommercialPayment(bodyOrError);
      toast.success("Pago comercial registrado.", {
        href: commercialPaymentPath(created.id),
      });
      setPaymentDialogOpen(false);
      await load();
    } catch (err) {
      const message = getCommercialPaymentsErrorMessage(err);
      setPaymentFormError(message);
      toast.error(message);
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleInvoiceSubmit(values: CommercialInvoiceFormValues) {
    const bodyOrError = toCommercialInvoiceRequest(values);
    if (typeof bodyOrError === "string") {
      setInvoiceFormError(bodyOrError);
      return;
    }

    setSavingInvoice(true);
    setInvoiceFormError(null);
    try {
      const created = await createCommercialInvoice(bodyOrError);
      toast.success(
        `Orden ${formatCommercialInvoiceTitle(created)} creada.`,
        { href: commercialInvoicePath(created.id) },
      );
      setInvoiceDialogOpen(false);
      await load();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setInvoiceFormError(message);
      toast.error(message);
    } finally {
      setSavingInvoice(false);
    }
  }

  if (!user) return null;

  const kpis = snapshot?.kpis;
  const quickLinks = [
    {
      label: "Por cobrar",
      href: `${commercialInvoicesListPath}?filter=pending`,
      icon: Wallet,
    },
    {
      label: "Todas las órdenes",
      href: commercialInvoicesListPath,
      icon: ReceiptText,
    },
    {
      label: "Pagos",
      href: commercialPaymentsListPath,
      icon: Banknote,
    },
    {
      label: "Empresas",
      href: "/branches",
      icon: Building2,
    },
    {
      label: "Impresoras",
      href: printersListPath,
      icon: Printer,
    },
  ];

  const heroSummary = kpis
    ? kpis.pendingInvoicesCount > 0
      ? `Tienes ${kpis.pendingInvoicesCount} ${kpis.pendingInvoicesCount === 1 ? "orden por cobrar" : "órdenes por cobrar"} en ${kpis.debtorCompaniesCount} ${kpis.debtorCompaniesCount === 1 ? "empresa" : "empresas"} · Saldo pendiente conocido: ${formatMoney(kpis.totalPendingBalance)}.`
      : "No hay órdenes pendientes de cobro en este momento."
    : "Resumen de cobranza, saldos pendientes y recaudación comercial.";

  return (
    <div className="admin-content-stack">
      <section className="relative overflow-hidden rounded-xl border border-border bg-gradient-to-br from-card via-card to-accent/5 p-5 shadow-sm sm:p-6">
        <div
          className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-accent/10 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-tight text-card-foreground sm:text-2xl">
              Control de cobranza
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              {heroSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => openQuickPayment()}
              disabled={!snapshot || snapshot.allInvoices.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-4" aria-hidden />
              Registrar pago
            </button>
            <button
              type="button"
              onClick={() => {
                setInvoiceFormError(null);
                setInvoiceDialogOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-foreground/5"
            >
              <ReceiptText className="size-4" aria-hidden />
              Nueva orden
            </button>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
            >
              <RefreshCw
                className={cn("size-4", loading && "animate-spin")}
                aria-hidden
              />
              Actualizar
            </button>
          </div>
        </div>

        <nav
          className="relative mt-5 flex flex-wrap gap-2 border-t border-border/80 pt-5"
          aria-label="Accesos rápidos de cobranza"
        >
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-background/80 px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/40 hover:bg-accent/5"
              >
                <Icon className="size-4 text-accent" aria-hidden />
                {item.label}
                <ArrowRight className="size-3.5 text-muted" aria-hidden />
              </Link>
            );
          })}
        </nav>
      </section>

      {loadError && (
        <ErrorState
          message={loadError}
          onRetry={() => void load()}
          retrying={loading}
        />
      )}

      {snapshot && snapshot.loadWarnings.length > 0 && (
        <p
          role="status"
          className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200"
        >
          {snapshot.loadWarnings.join(" ")}
        </p>
      )}

      {loading && !snapshot ? (
        <DashboardSkeleton />
      ) : snapshot && kpis ? (
        <>
          <section aria-labelledby="finance-kpis">
            <h2 id="finance-kpis" className="sr-only">
              Indicadores financieros clave
            </h2>
            <div className="grid grid-cols-2 items-stretch gap-4 sm:gap-6 lg:grid-cols-4">
              <StatCard
                title="Saldo por cobrar"
                value={formatMoney(kpis.totalPendingBalance)}
                icon={Wallet}
                href={`${commercialInvoicesListPath}?filter=pending`}
                hint={`${kpis.pendingInvoicesCount} órdenes en ${kpis.debtorCompaniesCount} empresas${kpis.unpricedPendingCount > 0 ? ` · ${kpis.unpricedPendingCount} sin monto` : ""}`}
              />
              <StatCard
                title="Cobrado este mes"
                value={formatMoney(kpis.collectedThisMonth)}
                icon={Banknote}
                href={commercialPaymentsListPath}
                change={
                  kpis.collectedMonthDeltaPct != null
                    ? `${kpis.collectedMonthDeltaPct >= 0 ? "+" : ""}${kpis.collectedMonthDeltaPct}%`
                    : undefined
                }
                trend={
                  kpis.collectedMonthDeltaPct != null
                    ? kpis.collectedMonthDeltaPct >= 0
                      ? "up"
                      : "down"
                    : undefined
                }
                hint={
                  kpis.collectedMonthDeltaPct == null
                    ? `${kpis.paymentsThisMonthCount} pago${kpis.paymentsThisMonthCount === 1 ? "" : "s"} en ${kpis.currentMonthLabel}`
                    : undefined
                }
              />
              <StatCard
                title="Por facturar"
                value={String(kpis.toInvoiceCount)}
                icon={FileClock}
                href={`${commercialInvoicesListPath}?estadoCobro=POR_FACTURAR`}
                hint={`${kpis.missingNumberPendingCount} sin N° orden · ${kpis.unpricedPendingCount} sin monto`}
              />
              <StatCard
                title="Equipos a crédito"
                value={String(kpis.creditPrintersCount)}
                icon={Printer}
                href={`${printersListPath}?status=a_credito`}
                hint={`${kpis.consignmentPrintersCount} en consignación · ${kpis.unlinkedBillablePrintersCount} sin orden`}
              />
            </div>
          </section>

          <section
            aria-labelledby="finance-collections-queue"
            className="grid grid-cols-1 gap-6 xl:grid-cols-3 xl:items-start"
          >
            <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm xl:col-span-2">
              <div className="flex flex-col gap-2 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2
                    id="finance-collections-queue"
                    className="text-base font-semibold text-card-foreground"
                  >
                    Quiénes faltan por pagar
                  </h2>
                  <p className="text-xs text-muted">
                    Ordenado por prioridad de cobro y antigüedad
                  </p>
                </div>
                <Link
                  href={`${commercialInvoicesListPath}?filter=pending`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  Ver todas ({snapshot.pendingInvoices.length})
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>

              {snapshot.pendingInvoices.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    compact
                    icon={CheckCircle2}
                    title="¡Todo cobrado!"
                    description="No hay órdenes con saldo pendiente, pago parcial, deuda de IVA o por facturar."
                  />
                </div>
              ) : (
                <>
                  <TableQuickFilters>
                    <TableQuickFilterButton
                      active={pendingStatusFilter === "all"}
                      onClick={() => setPendingStatusFilter("all")}
                    >
                      Todas ({snapshot.pendingInvoices.length})
                    </TableQuickFilterButton>
                    {FINANCE_PENDING_STATUSES.map((status) => (
                      <TableQuickFilterButton
                        key={status}
                        active={pendingStatusFilter === status}
                        onClick={() => setPendingStatusFilter(status)}
                      >
                        {COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[status]} (
                        {pendingCountsByStatus[status]})
                      </TableQuickFilterButton>
                    ))}
                  </TableQuickFilters>

                  {filteredPendingRows.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        compact
                        title="Sin órdenes en este estado"
                        description="Prueba con otra pestaña para ver el resto de órdenes pendientes."
                      />
                    </div>
                  ) : (
                    <TableScroll>
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                            <th className="px-4 py-2.5 font-medium">Empresa</th>
                            <th className="px-4 py-2.5 font-medium">Orden</th>
                            <th className="px-4 py-2.5 font-medium">
                              Estado · Antigüedad
                            </th>
                            <th className="px-4 py-2.5 font-medium">
                              Saldo / Avance
                            </th>
                            <th className="px-4 py-2.5 text-right font-medium">
                              Acción
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPendingRows.map((row) => {
                            const companyHref =
                              row.branchId != null
                                ? branchPath(row.branchId)
                                : row.companyId != null
                                  ? companyPath(row.companyId)
                                  : undefined;
                            const invoiceLabel = formatCommercialInvoiceTitle(
                              row.invoice,
                            );

                            return (
                              <tr
                                key={row.invoice.id}
                                className="border-b border-border/70 transition-colors last:border-b-0 hover:bg-foreground/[0.02]"
                              >
                                <td className="max-w-[200px] px-4 py-3">
                                  <TruncatedText
                                    href={companyHref}
                                    maxClassName="max-w-[180px]"
                                    className="font-medium text-card-foreground"
                                  >
                                    {row.companyName}
                                  </TruncatedText>
                                  <p className="mt-0.5 truncate font-mono text-xs text-muted">
                                    {row.companyRif ?? "Sin RIF"}
                                    {row.contactSummary
                                      ? ` · ${row.contactSummary}`
                                      : ""}
                                  </p>
                                </td>
                                <td className="px-4 py-3">
                                  <Link
                                    href={commercialInvoicePath(row.invoice.id)}
                                    className="font-mono font-medium text-accent hover:underline"
                                  >
                                    {invoiceLabel}
                                  </Link>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <CommercialInvoiceModalityBadge
                                      modality={row.invoice.modalidad}
                                    />
                                    <span className="text-xs text-muted tabular-nums">
                                      {row.invoice.printerCount}{" "}
                                      {row.invoice.printerCount === 1
                                        ? "imp."
                                        : "imps."}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <CommercialInvoiceCollectionStatusBadge
                                      status={row.invoice.estadoCobro}
                                    />
                                    <span
                                      className={cn(
                                        "inline-flex shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums",
                                        ageBadgeClass(row.ageDays),
                                      )}
                                      title={`Creada el ${formatDate(row.invoice.createdAt)}`}
                                    >
                                      {row.ageDays} d
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-mono text-sm font-semibold tabular-nums text-card-foreground">
                                    {row.remainingAmount != null
                                      ? formatMoney(row.remainingAmount)
                                      : "Sin monto"}
                                  </div>
                                  {row.invoice.montoTotal != null ? (
                                    <div className="mt-1 space-y-1">
                                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-foreground/10">
                                        <div
                                          className="h-full rounded-full bg-emerald-500"
                                          style={{
                                            width: `${row.paidPct ?? 0}%`,
                                          }}
                                        />
                                      </div>
                                      <p className="font-mono text-[11px] tabular-nums text-muted">
                                        Abonado{" "}
                                        {formatMoney(
                                          row.invoice.paidAmountTotal,
                                        )}{" "}
                                        / {formatMoney(row.invoice.montoTotal)}
                                      </p>
                                    </div>
                                  ) : (
                                    <p className="mt-0.5 text-xs text-muted">
                                      Abonado{" "}
                                      {formatMoney(row.invoice.paidAmountTotal)}
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openQuickPayment(row.invoice.id)
                                    }
                                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90"
                                  >
                                    <Plus className="size-3.5" aria-hidden />
                                    Registrar pago
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </TableScroll>
                  )}

                  {totalFilteredPendingCount > filteredPendingRows.length ? (
                    <div className="border-t border-border bg-foreground/[0.015] px-4 py-3 text-right sm:px-5">
                      <Link
                        href={
                          pendingStatusFilter === "all"
                            ? `${commercialInvoicesListPath}?filter=pending`
                            : `${commercialInvoicesListPath}?estadoCobro=${pendingStatusFilter}`
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        Ver las {totalFilteredPendingCount} órdenes en el
                        listado
                        <ArrowRight className="size-3.5" aria-hidden />
                      </Link>
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5 xl:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-card-foreground">
                    Empresas con saldo pendiente
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    Deuda agrupada por cliente para gestión de cobranza
                  </p>
                </div>
                <span className="rounded-full bg-foreground/5 px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted">
                  {snapshot.debtors.length}
                </span>
              </div>

              {snapshot.debtors.length === 0 ? (
                <p className="mt-5 text-sm text-muted">
                  Ninguna empresa presenta saldos pendientes.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {snapshot.debtors.slice(0, 8).map((debtor) => {
                    const href =
                      debtor.branchId != null
                        ? branchPath(debtor.branchId)
                        : debtor.companyId != null
                          ? companyPath(debtor.companyId)
                          : undefined;
                    return (
                      <li
                        key={debtor.key}
                        className="rounded-lg border border-border bg-background/50 p-3 transition-colors hover:border-accent/35"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            {href ? (
                              <Link
                                href={href}
                                className="block truncate text-sm font-semibold text-card-foreground hover:text-accent hover:underline"
                              >
                                {debtor.companyName}
                              </Link>
                            ) : (
                              <p className="truncate text-sm font-semibold text-card-foreground">
                                {debtor.companyName}
                              </p>
                            )}
                            <p className="mt-0.5 truncate font-mono text-xs text-muted">
                              {debtor.companyRif ?? "Sin RIF"}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-sm font-semibold tabular-nums text-card-foreground">
                              {debtor.totalPendingBalance > 0
                                ? formatMoney(debtor.totalPendingBalance)
                                : "Sin monto"}
                            </p>
                            {debtor.unpricedOrdersCount > 0 &&
                            debtor.totalPendingBalance > 0 ? (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                +{debtor.unpricedOrdersCount} sin monto
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                          <span>
                            {debtor.pendingOrdersCount}{" "}
                            {debtor.pendingOrdersCount === 1
                              ? "orden"
                              : "órdenes"}{" "}
                            · {debtor.printersCount}{" "}
                            {debtor.printersCount === 1 ? "imp." : "imps."}
                          </span>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
                              ageBadgeClass(debtor.oldestAgeDays),
                            )}
                          >
                            Máx. {debtor.oldestAgeDays} d
                          </span>
                        </div>

                        {debtor.contactPersonName || debtor.contactPhone ? (
                          <p className="mt-1.5 truncate text-xs text-muted">
                            {[debtor.contactPersonName, debtor.contactPhone]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section
            aria-labelledby="finance-analytics"
            className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-stretch"
          >
            <h2 id="finance-analytics" className="sr-only">
              Analítica financiera
            </h2>
            <FinanceCollectionsChart data={snapshot.monthlyCollections} />
            <FinancePortfolioBreakdown
              statusBreakdown={snapshot.statusBreakdown}
              paymentMethodBreakdown={snapshot.paymentMethodBreakdown}
              paymentMethodPeriodLabel={snapshot.paymentMethodPeriodLabel}
            />
          </section>

          <section
            aria-labelledby="finance-operations"
            className="grid grid-cols-1 gap-6 xl:grid-cols-3 xl:items-start"
          >
            <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5 xl:col-span-1">
              <h2
                id="finance-operations"
                className="text-base font-semibold text-card-foreground"
              >
                Atención requerida
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Recordatorios automáticos de facturación y seguimiento
              </p>

              {snapshot.alerts.length === 0 ? (
                <div className="mt-4 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-4 text-sm text-emerald-800 dark:text-emerald-200">
                  Sin alertas pendientes. Todas las órdenes y equipos vinculados
                  están al día.
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {snapshot.alerts.map((alert) => (
                    <li key={alert.id}>
                      <Link
                        href={alert.href}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border p-3 transition-colors",
                          alertToneClass(alert.tone),
                        )}
                      >
                        <AlertTriangle
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            alertIconClass(alert.tone),
                          )}
                          aria-hidden
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-card-foreground">
                            {alert.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {alert.description}
                          </p>
                        </div>
                        <ArrowRight
                          className="mt-0.5 size-4 shrink-0 text-muted"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm xl:col-span-2">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-4 sm:px-5">
                <div>
                  <h3 className="text-base font-semibold text-card-foreground">
                    Últimos pagos registrados
                  </h3>
                  <p className="text-xs text-muted">
                    Abonos comerciales más recientes
                  </p>
                </div>
                <Link
                  href={commercialPaymentsListPath}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  Ver todos
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>

              {snapshot.recentPayments.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    compact
                    title="Aún no hay pagos comerciales registrados"
                    description="Registra el primer abono desde el botón superior o desde cualquier orden pendiente."
                  />
                </div>
              ) : (
                <TableScroll>
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                        <th className="px-4 py-2.5 font-medium">Fecha</th>
                        <th className="px-4 py-2.5 font-medium">Empresa</th>
                        <th className="px-4 py-2.5 font-medium">Orden</th>
                        <th className="px-4 py-2.5 font-medium">Método</th>
                        <th className="px-4 py-2.5 font-medium">Referencia</th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Monto
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.recentPayments.map((payment) => (
                        <ClickableTableRow
                          key={payment.id}
                          href={commercialPaymentPath(payment.id)}
                        >
                          <td className="px-4 py-3 whitespace-nowrap text-muted">
                            {formatDate(payment.fechaPago ?? payment.createdAt)}
                          </td>
                          <td className="max-w-[180px] px-4 py-3 text-card-foreground">
                            <TruncatedText maxClassName="max-w-[160px]">
                              {payment.clienteComercialNombre ?? "—"}
                            </TruncatedText>
                          </td>
                          <td
                            className="px-4 py-3 whitespace-nowrap"
                            data-row-click="ignore"
                          >
                            <Link
                              href={commercialInvoicePath(
                                payment.facturaComercialId,
                              )}
                              className="font-mono text-xs font-medium text-accent hover:underline"
                            >
                              {formatCommercialInvoiceTitle({
                                id: payment.facturaComercialId,
                                numeroFactura: payment.numeroFactura,
                              })}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <CommercialPaymentMethodBadge
                              method={payment.metodoBanco}
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted">
                            <TruncatedText mono maxClassName="max-w-[130px]">
                              {payment.referencia ?? "—"}
                            </TruncatedText>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold whitespace-nowrap text-card-foreground">
                            {formatMoney(payment.monto)}
                          </td>
                        </ClickableTableRow>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              )}
            </div>
          </section>
        </>
      ) : null}

      <CommercialPaymentFormDialog
        mode="create"
        defaultInvoiceId={paymentDefaultInvoiceId}
        lockInvoice={paymentLockInvoice}
        invoices={prioritizedInvoicesForPayment}
        invoicesLoading={loading && !snapshot}
        open={paymentDialogOpen}
        saving={savingPayment}
        error={paymentFormError}
        onClose={() => {
          if (!savingPayment) {
            setPaymentDialogOpen(false);
            setPaymentDefaultInvoiceId(null);
            setPaymentLockInvoice(false);
          }
        }}
        onSubmit={(values) => void handlePaymentSubmit(values)}
      />

      <CommercialInvoiceFormDialog
        mode="create"
        open={invoiceDialogOpen}
        saving={savingInvoice}
        error={invoiceFormError}
        onClose={() => {
          if (!savingInvoice) setInvoiceDialogOpen(false);
        }}
        onSubmit={(values) => void handleInvoiceSubmit(values)}
      />
    </div>
  );
}
