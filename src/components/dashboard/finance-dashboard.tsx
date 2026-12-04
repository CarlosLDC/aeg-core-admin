"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Plus,
  Printer,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { StatCard } from "@/components/admin/stat-card";
import {
  CommercialInvoiceCollectionStatusBadge,
  CommercialInvoiceCompleteActionButton,
  CommercialInvoiceModalityBadge,
} from "@/components/commercial-invoices/commercial-invoice-badges";
import { CommercialInvoiceCompleteDialog } from "@/components/commercial-invoices/commercial-invoice-complete-dialog";
import { CommercialInvoiceFormDialog } from "@/components/commercial-invoices/commercial-invoice-form-dialog";
import { CommercialPaymentFormDialog } from "@/components/commercial-payments/commercial-payment-form-dialog";
import { CommercialPaymentMethodBadge } from "@/components/commercial-payments/commercial-payment-method-badge";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { FinanceCollectionsChart } from "@/components/dashboard/finance-collections-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { TableScroll } from "@/components/ui/table-scroll";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useAuth } from "@/context/auth-provider";
import { useCompanyScope } from "@/context/company-scope-provider";
import { useToast } from "@/context/toast-provider";
import { canModifyCommercialInvoiceRecord } from "@/lib/api-permissions";
import {
  COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS,
  formatCommercialInvoiceTitle,
  isCommercialInvoiceCompleted,
  toCommercialInvoiceRequest,
} from "@/lib/commercial-invoice-form";
import {
  completeCommercialInvoice,
  createCommercialInvoice,
  enableAutomaticBillingFromForm,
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
  commercialInvoicePath,
  commercialInvoicesListPath,
  commercialPaymentPath,
  commercialPaymentsListPath,
  companyPath,
  printersListPath,
} from "@/lib/resource-routes";
import { cn } from "@/lib/utils";
import type {
  CommercialInvoiceCompleteRequest,
  CommercialInvoiceFormValues,
  CommercialInvoiceResponse,
} from "@/types/commercial-invoice";
import type { CommercialPaymentFormValues } from "@/types/commercial-payment";

type PendingViewMode = "debtors" | "orders";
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

function alertChipClass(tone: "rose" | "amber" | "sky"): string {
  switch (tone) {
    case "rose":
      return "border-rose-500/30 bg-rose-500/[0.07] text-rose-700 hover:border-rose-500/50 dark:text-rose-300";
    case "amber":
      return "border-amber-500/30 bg-amber-500/[0.07] text-amber-800 hover:border-amber-500/50 dark:text-amber-200";
    case "sky":
      return "border-sky-500/30 bg-sky-500/[0.07] text-sky-700 hover:border-sky-500/50 dark:text-sky-300";
  }
}

/**
 * Dashboard minimalista de cobranza enfocado en quiénes faltan por pagar,
 * métricas inmediatas y registro rápido de pagos.
 */
export function FinanceDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { scope, loading: scopeLoading } = useCompanyScope();
  const toast = useToast();

  const [snapshot, setSnapshot] = useState<FinanceDashboardSnapshot | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<PendingViewMode>("debtors");
  const [statusFilter, setStatusFilter] = useState<PendingStatusFilter>("all");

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

  // Modal de completar orden
  const [completingInvoice, setCompletingInvoice] =
    useState<CommercialInvoiceResponse | null>(null);
  const [completingSaving, setCompletingSaving] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const canModifyInvoice = user
    ? canModifyCommercialInvoiceRecord(user.role)
    : false;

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

  const visibleOrders = useMemo(() => {
    if (!snapshot) return [];
    const list =
      statusFilter === "all"
        ? snapshot.pendingInvoices
        : snapshot.pendingInvoices.filter((row) => row.status === statusFilter);
    return list.slice(0, 10);
  }, [snapshot, statusFilter]);

  const visibleDebtors = useMemo(
    () => (snapshot ? snapshot.debtors.slice(0, 10) : []),
    [snapshot],
  );

  const recentPayments = useMemo(
    () => (snapshot ? snapshot.recentPayments.slice(0, 5) : []),
    [snapshot],
  );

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

  function openPaymentModal(invoiceId?: number, lockInvoice = true) {
    setPaymentFormError(null);
    if (invoiceId != null) {
      setPaymentDefaultInvoiceId(invoiceId);
      setPaymentLockInvoice(lockInvoice);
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
      router.push(commercialPaymentPath(created.id));
      return;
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
      if (values.facturacionAutomatica) {
        try {
          await enableAutomaticBillingFromForm(created.id, values);
        } catch (billingErr) {
          toast.error(
            `La orden se creó, pero no se activó la facturación por seriales. ${getCommercialInvoicesErrorMessage(billingErr)}`,
          );
        }
      }
      toast.success(
        `Orden ${formatCommercialInvoiceTitle(created)} creada.`,
        { href: commercialInvoicePath(created.id) },
      );
      setInvoiceDialogOpen(false);
      router.push(commercialInvoicePath(created.id));
      return;
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setInvoiceFormError(message);
      toast.error(message);
    } finally {
      setSavingInvoice(false);
    }
  }

  async function handleCompleteSubmit(body: CommercialInvoiceCompleteRequest) {
    if (!completingInvoice) return;
    setCompletingSaving(true);
    setCompleteError(null);
    try {
      const updated = await completeCommercialInvoice(
        completingInvoice.id,
        body,
      );
      toast.success(
        `Orden ${formatCommercialInvoiceTitle(updated)} completada.`,
        { href: commercialInvoicePath(updated.id) },
      );
      setCompletingInvoice(null);
      await load();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setCompleteError(message);
      toast.error(message);
    } finally {
      setCompletingSaving(false);
    }
  }

  if (!user) return null;

  const kpis = snapshot?.kpis;

  return (
    <div className="space-y-6">
      {/* Cabecera simple con acciones principales */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Cobranza
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Control de pagos pendientes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            title="Actualizar datos"
            aria-label="Actualizar datos"
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted transition hover:bg-foreground/5 hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw
              className={cn("size-4", loading && "animate-spin")}
              aria-hidden
            />
          </button>

          <button
            type="button"
            onClick={() => {
              setInvoiceFormError(null);
              setInvoiceDialogOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-card-foreground transition hover:bg-foreground/5"
          >
            <Plus className="size-4" aria-hidden />
            Nueva orden
          </button>

          <button
            type="button"
            onClick={() => openPaymentModal(undefined, false)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-foreground shadow-sm transition hover:opacity-95"
          >
            <Banknote className="size-4" aria-hidden />
            Registrar pago
          </button>
        </div>
      </header>

      {loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : null}

      {(loading || scopeLoading) && !snapshot && !loadError ? (
        <DashboardSkeleton />
      ) : null}

      {snapshot && kpis ? (
        <>
          {snapshot.loadWarnings.length > 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              <span>
                Vista parcial: {snapshot.loadWarnings.join(" ")}
              </span>
            </div>
          ) : null}

          {/* 3 KPIs esenciales */}
          <section
            aria-label="Métricas principales de cobranza"
            className="grid gap-4 sm:grid-cols-3"
          >
            <StatCard
              title="Por cobrar"
              value={formatMoney(kpis.totalPendingBalance)}
              icon={Wallet}
              hint={`${kpis.debtorCompaniesCount} empresa${kpis.debtorCompaniesCount === 1 ? "" : "s"} · ${kpis.pendingInvoicesCount} orden${kpis.pendingInvoicesCount === 1 ? "" : "es"}`}
              href={commercialInvoicesListPath}
            />
            <StatCard
              title="Cobrado este mes"
              value={formatMoney(kpis.collectedThisMonth)}
              icon={Banknote}
              hint={`${kpis.paymentsThisMonthCount} pago${kpis.paymentsThisMonthCount === 1 ? "" : "s"} en ${kpis.currentMonthLabel}`}
              change={
                kpis.collectedMonthDeltaPct != null
                  ? `${kpis.collectedMonthDeltaPct >= 0 ? "+" : ""}${kpis.collectedMonthDeltaPct}% vs. mes ant.`
                  : undefined
              }
              trend={
                kpis.collectedMonthDeltaPct != null
                  ? kpis.collectedMonthDeltaPct >= 0
                    ? "up"
                    : "down"
                  : undefined
              }
              href={commercialPaymentsListPath}
            />
            <StatCard
              title="Equipos a crédito"
              value={String(kpis.creditPrintersCount)}
              icon={Printer}
              hint={
                kpis.consignmentPrintersCount > 0
                  ? `+ ${kpis.consignmentPrintersCount} en consignación`
                  : "Equipos en cartera pendiente"
              }
              href={printersListPath}
            />
          </section>

          {/* Alertas compactas opcionales */}
          {snapshot.alerts.length > 0 ? (
            <div
              aria-label="Avisos de seguimiento"
              className="flex flex-wrap gap-2"
            >
              {snapshot.alerts.map((alert) => (
                <Link
                  key={alert.id}
                  href={alert.href}
                  title={alert.description}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition",
                    alertChipClass(alert.tone),
                  )}
                >
                  <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                  <span>{alert.title}</span>
                  <span className="rounded-full bg-background/70 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">
                    {alert.count}
                  </span>
                </Link>
              ))}
            </div>
          ) : null}

          {/* Bloque principal: Quiénes faltan por pagar */}
          <section className="rounded-xl border border-border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-card-foreground">
                  Quiénes faltan por pagar
                </h2>
                <p className="text-xs text-muted">
                  Ordenados por mayor saldo y antigüedad para cobro inmediato
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("debtors")}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium transition",
                    viewMode === "debtors"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  Por empresa ({snapshot.debtors.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("orders")}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium transition",
                    viewMode === "orders"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  Por orden ({snapshot.pendingInvoices.length})
                </button>
              </div>
            </div>

            {viewMode === "orders" && snapshot.pendingInvoices.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-border/70 px-5 py-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={cn(
                    "rounded-full border px-2.5 py-1 font-medium transition",
                    statusFilter === "all"
                      ? "border-foreground/20 bg-foreground/10 text-foreground"
                      : "border-transparent text-muted hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  Todas ({snapshot.pendingInvoices.length})
                </button>
                {FINANCE_PENDING_STATUSES.map((st) => {
                  const count = pendingCountsByStatus[st];
                  if (count === 0) return null;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 font-medium transition",
                        statusFilter === st
                          ? "border-foreground/20 bg-foreground/10 text-foreground"
                          : "border-transparent text-muted hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      {COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[st]} ({count})
                    </button>
                  );
                })}
              </div>
            ) : null}

            {snapshot.pendingInvoices.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  compact
                  icon={CheckCircle2}
                  title="Todo al día"
                  description="No hay empresas ni órdenes con saldo pendiente por cobrar."
                />
              </div>
            ) : viewMode === "debtors" ? (
              <TableScroll>
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted">
                      <th className="px-5 py-3">Empresa</th>
                      <th className="px-4 py-3">Contacto</th>
                      <th className="px-4 py-3">Órdenes</th>
                      <th className="px-4 py-3">Antigüedad</th>
                      <th className="px-4 py-3 text-right">Por cobrar</th>
                      <th className="px-5 py-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {visibleDebtors.map((debtor) => (
                      <tr
                        key={debtor.key}
                        className="transition hover:bg-foreground/[0.02]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <Building2
                              className="size-4 shrink-0 text-muted"
                              aria-hidden
                            />
                            <div className="min-w-0">
                              {debtor.companyId != null ? (
                                <Link
                                  href={companyPath(debtor.companyId)}
                                  className="font-medium text-card-foreground hover:text-accent hover:underline"
                                >
                                  <TruncatedText maxClassName="max-w-[220px]">
                                    {debtor.companyName}
                                  </TruncatedText>
                                </Link>
                              ) : (
                                <TruncatedText maxClassName="max-w-[220px] font-medium text-card-foreground">
                                  {debtor.companyName}
                                </TruncatedText>
                              )}
                              {debtor.companyRif ? (
                                <p className="font-mono text-xs text-muted">
                                  {debtor.companyRif}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-muted">
                          {debtor.contactPersonName || debtor.contactPhone ? (
                            <div>
                              <p className="font-medium text-card-foreground">
                                {debtor.contactPersonName ?? "Contacto"}
                              </p>
                              {debtor.contactPhone ? (
                                <p>{debtor.contactPhone}</p>
                              ) : null}
                            </div>
                          ) : (
                            <span>—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-card-foreground">
                              {debtor.pendingOrdersCount}{" "}
                              {debtor.pendingOrdersCount === 1
                                ? "orden"
                                : "órdenes"}
                            </span>
                            {debtor.statuses[0] ? (
                              <CommercialInvoiceCollectionStatusBadge
                                status={debtor.statuses[0]}
                              />
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums",
                              ageBadgeClass(debtor.oldestAgeDays),
                            )}
                          >
                            {debtor.oldestAgeDays} d
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <span className="font-mono text-sm font-semibold text-card-foreground">
                            {formatMoney(debtor.totalPendingBalance)}
                          </span>
                          {debtor.unpricedOrdersCount > 0 ? (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                              +{debtor.unpricedOrdersCount} sin monto
                            </p>
                          ) : null}
                        </td>

                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              openPaymentModal(
                                debtor.primaryInvoiceId,
                                debtor.pendingOrdersCount === 1,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                          >
                            <Banknote className="size-3.5" aria-hidden />
                            Cobrar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            ) : visibleOrders.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  compact
                  title="Sin órdenes en este estado"
                  description="Prueba cambiando el filtro o revisa otra vista."
                />
              </div>
            ) : (
              <TableScroll>
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted">
                      <th className="px-5 py-3">Orden</th>
                      <th className="px-4 py-3">Empresa</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Antigüedad</th>
                      <th className="px-4 py-3 text-right">Por cobrar</th>
                      <th className="px-5 py-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {visibleOrders.map((row) => (
                      <tr
                        key={row.invoice.id}
                        className="transition hover:bg-foreground/[0.02]"
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Link
                              href={commercialInvoicePath(row.invoice.id)}
                              className="font-mono text-xs font-semibold text-accent hover:underline"
                            >
                              {formatCommercialInvoiceTitle(row.invoice)}
                            </Link>
                            {row.invoice.modalidad ? (
                              <CommercialInvoiceModalityBadge
                                modality={row.invoice.modalidad}
                              />
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <TruncatedText maxClassName="max-w-[200px] font-medium text-card-foreground">
                            {row.companyName}
                          </TruncatedText>
                          {row.contactSummary ? (
                            <p className="text-xs text-muted">
                              {row.contactSummary}
                            </p>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <CommercialInvoiceCollectionStatusBadge
                            status={row.status}
                          />
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums",
                              ageBadgeClass(row.ageDays),
                            )}
                          >
                            {row.ageDays} d
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {row.remainingAmount != null ? (
                            <span className="font-mono text-sm font-semibold text-card-foreground">
                              {formatMoney(row.remainingAmount)}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                              Por definir
                            </span>
                          )}
                          {row.paidPct != null && row.paidPct > 0 ? (
                            <p className="text-[11px] text-muted">
                              {row.paidPct}% abonado
                            </p>
                          ) : null}
                        </td>

                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canModifyInvoice &&
                            !isCommercialInvoiceCompleted(row.invoice) ? (
                              <CommercialInvoiceCompleteActionButton
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => {
                                  setCompleteError(null);
                                  setCompletingInvoice(row.invoice);
                                }}
                              />
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                openPaymentModal(row.invoice.id, true)
                              }
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                            >
                              <Banknote className="size-3.5" aria-hidden />
                              Cobrar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}

            {snapshot.pendingInvoices.length > 0 ? (
              <div className="flex items-center justify-between border-t border-border/70 px-5 py-3 text-xs text-muted">
                <span>
                  Mostrando{" "}
                  {viewMode === "debtors"
                    ? `${visibleDebtors.length} de ${snapshot.debtors.length} empresas`
                    : `${visibleOrders.length} de ${snapshot.pendingInvoices.length} órdenes`}
                </span>
                <Link
                  href={commercialInvoicesListPath}
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  Ver todas las órdenes
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            ) : null}
          </section>

          {/* Fila secundaria: Recaudación + Pagos recientes */}
          <section className="grid gap-6 lg:grid-cols-5">
            <FinanceCollectionsChart
              data={snapshot.monthlyCollections}
              className="lg:col-span-3"
            />

            <div className="rounded-xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-card-foreground">
                    Pagos recientes
                  </h3>
                  <p className="text-xs text-muted">Últimos 5 ingresos</p>
                </div>
                <Link
                  href={commercialPaymentsListPath}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  Ver todos
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>

              {recentPayments.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    compact
                    className="py-8"
                    title="Sin pagos registrados"
                    description="Cuando registres un abono aparecerá aquí."
                  />
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-border/70">
                  {recentPayments.map((payment) => (
                    <li key={payment.id}>
                      <Link
                        href={commercialPaymentPath(payment.id)}
                        className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition hover:bg-foreground/[0.03]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-card-foreground">
                            {payment.clienteComercialNombre ??
                              formatCommercialInvoiceTitle({
                                id: payment.facturaComercialId,
                                numeroFactura: payment.numeroFactura,
                              })}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                            <span>
                              {formatDate(
                                payment.fechaPago ?? payment.createdAt,
                              )}
                            </span>
                            <CommercialPaymentMethodBadge
                              method={payment.metodoBanco}
                            />
                          </div>
                        </div>

                        <span className="shrink-0 font-mono text-sm font-semibold text-card-foreground">
                          {formatMoney(payment.monto)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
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

      <CommercialInvoiceCompleteDialog
        invoice={completingInvoice}
        open={Boolean(completingInvoice)}
        saving={completingSaving}
        error={completeError}
        onClose={() => {
          if (!completingSaving) {
            setCompletingInvoice(null);
            setCompleteError(null);
          }
        }}
        onSubmit={(body) => void handleCompleteSubmit(body)}
      />
    </div>
  );
}
