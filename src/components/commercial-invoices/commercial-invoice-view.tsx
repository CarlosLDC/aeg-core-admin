"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  CheckCircle2,
  FileText,
  Package,
  Plus,
  Truck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  BillingStrategyBadge,
  CommercialInvoiceCollectionStatusBadge,
  CommercialInvoiceModalityBadge,
  OrderOperationalStageBadge,
} from "@/components/commercial-invoices/commercial-invoice-badges";
import { CommercialInvoiceFormDialog } from "@/components/commercial-invoices/commercial-invoice-form-dialog";
import { CommercialInvoiceItemsSection } from "@/components/commercial-invoices/commercial-invoice-items-section";
import { DispatchGuidesSection } from "@/components/commercial-invoices/dispatch-guides-section";
import { EmittedInvoicesSection } from "@/components/commercial-invoices/emitted-invoices-section";
import { CommercialPaymentFormDialog } from "@/components/commercial-payments/commercial-payment-form-dialog";
import { CommercialPaymentMethodBadge } from "@/components/commercial-payments/commercial-payment-method-badge";
import { DetailField, DetailSection } from "@/components/resource-view/detail-fields";
import { ResourceViewActions } from "@/components/resource-view/resource-view-actions";
import { ResourceViewShell } from "@/components/resource-view/resource-view-shell";
import { ClickableTableRow } from "@/components/ui/clickable-table-row";
import { TableRowActionsMenu } from "@/components/ui/table-row-actions-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useAuth } from "@/context/auth-provider";
import { useConfirm } from "@/context/confirm-provider";
import { useToast } from "@/context/toast-provider";
import { useResourceId } from "@/hooks/use-resource-id";
import {
  canCreateCommercialPaymentRecord,
  canCreateDispatchGuide,
  canDeleteCommercialInvoiceRecord,
  canDeleteCommercialPaymentRecord,
  canModifyCommercialInvoiceRecord,
  canModifyCommercialPaymentRecord,
  canNumberEmittedInvoice,
} from "@/lib/api-permissions";
import {
  billingBalanceUsd,
  billingEmissionMessage,
  newEmittedSerials,
} from "@/lib/commercial-billing";
import {
  formatCommercialInvoiceTitle,
  resolveOrderStage,
  toCommercialInvoiceRequest,
} from "@/lib/commercial-invoice-form";
import {
  deleteCommercialInvoice,
  fetchAvailablePrintersForOrder,
  fetchCommercialInvoiceById,
  fetchCommercialInvoiceItems,
  fetchDispatchGuides,
  fetchEmittedInvoices,
  getCommercialInvoicesErrorMessage,
  updateCommercialInvoice,
} from "@/lib/commercial-invoices-api";
import { toCommercialPaymentRequest } from "@/lib/commercial-payment-form";
import {
  createCommercialPayment,
  deleteCommercialPayment,
  fetchCommercialPayments,
  getCommercialPaymentsErrorMessage,
  updateCommercialPayment,
} from "@/lib/commercial-payments-api";
import { formatDate, formatMoney } from "@/lib/datetime-form";
import { forbiddenMessage } from "@/lib/permissions/messages";
import { fetchPrinterModels } from "@/lib/printer-models-api";
import {
  commercialInvoicePath,
  commercialInvoicesListPath,
  commercialPaymentPath,
} from "@/lib/resource-routes";
import { hrefForCompany } from "@/lib/table-foreign-hrefs";
import { cn } from "@/lib/utils";
import type {
  CommercialInvoiceItemResponse,
  DispatchablePrinterResponse,
  DispatchGuideResponse,
  EmittedInvoiceResponse,
} from "@/types/commercial-billing";
import type {
  CommercialInvoiceFormValues,
  CommercialInvoiceResponse,
} from "@/types/commercial-invoice";
import type {
  CommercialPaymentFormValues,
  CommercialPaymentResponse,
} from "@/types/commercial-payment";
import type { PrinterModelResponse } from "@/types/printer-model";

type OrderTabId = "summary" | "payments" | "guides" | "emitted";

export function CommercialInvoiceView() {
  const id = useResourceId();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();

  const canModify = user ? canModifyCommercialInvoiceRecord(user.role) : false;
  const canDelete = user ? canDeleteCommercialInvoiceRecord(user.role) : false;
  const canSeePayments = user
    ? canCreateCommercialPaymentRecord(user.role)
    : false;
  const canCreatePayment = canSeePayments;
  const canModifyPayment = user
    ? canModifyCommercialPaymentRecord(user.role)
    : false;
  const canDeletePayment = user
    ? canDeleteCommercialPaymentRecord(user.role)
    : false;
  const canGuide = user ? canCreateDispatchGuide(user.role) : false;
  const canNumber = user ? canNumberEmittedInvoice(user.role) : false;

  const [activeTab, setActiveTab] = useState<OrderTabId>(() =>
    user?.role === "SUPPORT" ? "guides" : "summary",
  );
  const [invoice, setInvoice] = useState<CommercialInvoiceResponse | null>(null);
  const [payments, setPayments] = useState<CommercialPaymentResponse[]>([]);
  const [items, setItems] = useState<CommercialInvoiceItemResponse[]>([]);
  const [guides, setGuides] = useState<DispatchGuideResponse[]>([]);
  const [emittedInvoices, setEmittedInvoices] = useState<EmittedInvoiceResponse[]>(
    [],
  );
  const [availablePrinters, setAvailablePrinters] = useState<
    DispatchablePrinterResponse[]
  >([]);
  const [availableLoading, setAvailableLoading] = useState(false);
  const [models, setModels] = useState<PrinterModelResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [paymentDialog, setPaymentDialog] = useState<"create" | "edit" | null>(
    null,
  );
  const [selectedPayment, setSelectedPayment] =
    useState<CommercialPaymentResponse | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentFormError, setPaymentFormError] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<number | null>(
    null,
  );

  const reloadAll = useCallback(async () => {
    if (id == null) return null;
    try {
      setAvailableLoading(canGuide);
      const [
        invoiceData,
        paymentsData,
        itemsData,
        guidesData,
        emittedData,
        availableData,
        modelsData,
      ] = await Promise.all([
        fetchCommercialInvoiceById(id),
        canSeePayments ? fetchCommercialPayments(id).catch(() => []) : Promise.resolve([]),
        fetchCommercialInvoiceItems(id),
        fetchDispatchGuides(id),
        fetchEmittedInvoices(id),
        canGuide
          ? fetchAvailablePrintersForOrder(id).catch(() => [])
          : Promise.resolve([]),
        fetchPrinterModels().catch(() => null),
      ]);
      setInvoice(invoiceData);
      setPayments(paymentsData);
      setItems(itemsData);
      setGuides(guidesData);
      setEmittedInvoices(emittedData);
      setAvailablePrinters(availableData);
      if (modelsData != null) {
        setModels(modelsData);
      }
      setError(null);
      return emittedData;
    } catch (err) {
      setError(getCommercialInvoicesErrorMessage(err));
      return null;
    } finally {
      setAvailableLoading(false);
    }
  }, [id, canGuide, canSeePayments]);

  useEffect(() => {
    if (id == null || !user) return;
    let active = true;
    void (async () => {
      setLoading(true);
      await reloadAll();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [id, user, reloadAll]);

  async function handleSubmit(values: CommercialInvoiceFormValues) {
    if (!invoice) return;
    if (!canModify) {
      setFormError(forbiddenMessage("update", "commercialInvoices"));
      return;
    }

    const bodyOrError = toCommercialInvoiceRequest(values);
    if (typeof bodyOrError === "string") {
      setFormError(bodyOrError);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const updated = await updateCommercialInvoice(invoice.id, bodyOrError);
      setInvoice(updated);
      toast.success("Orden actualizada.", {
        href: commercialInvoicePath(updated.id),
      });
      setEditOpen(false);
      await reloadAll();
    } catch (err) {
      const message = getCommercialInvoicesErrorMessage(err);
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!invoice) return;
    if (!canDelete) {
      toast.error(forbiddenMessage("delete", "commercialInvoices"));
      return;
    }
    const label = formatCommercialInvoiceTitle(invoice);
    if (
      !(await confirm({
        title: "Eliminar orden",
        message: `¿Eliminar ${label}? También se eliminarán sus pagos asociados.`,
        destructive: true,
        requireConfirmationText: label,
      }))
    ) {
      return;
    }

    setDeleting(true);
    try {
      await deleteCommercialInvoice(invoice.id);
      toast.success("Orden eliminada.");
      router.push(commercialInvoicesListPath);
    } catch (err) {
      toast.error(getCommercialInvoicesErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  async function handlePaymentSubmit(values: CommercialPaymentFormValues) {
    if (paymentDialog === "create" && !canCreatePayment) {
      setPaymentFormError(forbiddenMessage("create", "commercialPayments"));
      return;
    }
    if (paymentDialog === "edit" && !canModifyPayment) {
      setPaymentFormError(forbiddenMessage("update", "commercialPayments"));
      return;
    }

    const bodyOrError = toCommercialPaymentRequest(values);
    if (typeof bodyOrError === "string") {
      setPaymentFormError(bodyOrError);
      return;
    }

    setSavingPayment(true);
    setPaymentFormError(null);

    const beforeEmitted = emittedInvoices;
    try {
      if (paymentDialog === "create") {
        const created = await createCommercialPayment(bodyOrError);
        setPaymentDialog(null);
        setSelectedPayment(null);
        const emittedAfter = await reloadAll();
        const serials =
          created.facturacion?.seriales?.length
            ? created.facturacion.seriales
            : newEmittedSerials(beforeEmitted, emittedAfter ?? []);
        const emission = billingEmissionMessage(serials);
        toast.success(
          emission
            ? `Pago registrado. ${emission}`
            : "Pago registrado correctamente.",
          { href: commercialPaymentPath(created.id) },
        );
      } else if (selectedPayment) {
        const updated = await updateCommercialPayment(
          selectedPayment.id,
          bodyOrError,
        );
        setPaymentDialog(null);
        setSelectedPayment(null);
        const emittedAfter = await reloadAll();
        const serials =
          updated.facturacion?.seriales?.length
            ? updated.facturacion.seriales
            : newEmittedSerials(beforeEmitted, emittedAfter ?? []);
        const emission = billingEmissionMessage(serials);
        toast.success(
          emission ? `Pago actualizado. ${emission}` : "Pago actualizado.",
          { href: commercialPaymentPath(selectedPayment.id) },
        );
      }
    } catch (err) {
      const message = getCommercialPaymentsErrorMessage(err);
      setPaymentFormError(message);
      toast.error(message);
    } finally {
      setSavingPayment(false);
    }
  }

  const handleDeletePayment = useCallback(
    async (payment: CommercialPaymentResponse) => {
      if (!canDeletePayment) {
        toast.error(forbiddenMessage("delete", "commercialPayments"));
        return;
      }
      const confirmValue = payment.referencia?.trim() || `#${payment.id}`;
      const refLabel = payment.referencia
        ? `con referencia ${payment.referencia}`
        : `#${payment.id}`;
      if (
        !(await confirm({
          title: "Eliminar pago",
          message: `¿Eliminar el pago ${refLabel}? Si respalda facturas ya emitidas, el sistema bloqueará la eliminación.`,
          destructive: true,
          requireConfirmationText: confirmValue,
        }))
      ) {
        return;
      }
      setDeletingPaymentId(payment.id);
      try {
        await deleteCommercialPayment(payment.id);
        toast.success("Pago eliminado.");
        await reloadAll();
      } catch (err) {
        toast.error(getCommercialPaymentsErrorMessage(err));
      } finally {
        setDeletingPaymentId(null);
      }
    },
    [canDeletePayment, confirm, reloadAll, toast],
  );

  const stage = invoice ? resolveOrderStage(invoice) : "BORRADOR";
  const saldoBolsa = invoice
    ? invoice.saldoPorFacturar ??
      billingBalanceUsd(invoice.paidAmountTotal, emittedInvoices)
    : 0;
  const totalUnits = invoice?.unidadesTotales ?? 0;
  const dispatchedUnits = invoice?.unidadesDespachadas ?? 0;
  const billedUnits = invoice?.unidadesFacturadas ?? 0;
  const consignedUnits = invoice?.unidadesEnConsignacion ?? 0;
  const unnumberedCount = invoice?.facturasSinNumeroCount ?? 0;

  const tabs = useMemo((): Array<{
    id: OrderTabId;
    label: string;
    badge?: string | number;
    alert?: boolean;
  }> => {
    const list: Array<{
      id: OrderTabId;
      label: string;
      badge?: string | number;
      alert?: boolean;
    }> = [
      { id: "summary", label: "Resumen y equipos", badge: items.length },
    ];
    if (canSeePayments) {
      list.push({ id: "payments", label: "Pagos", badge: payments.length });
    }
    list.push({
      id: "guides",
      label: "Guías",
      badge: guides.length,
      alert: canGuide && stage === "LISTA_DESPACHO",
    });
    list.push({
      id: "emitted",
      label: "Facturas SENIAT",
      badge: emittedInvoices.length,
      alert: canNumber && unnumberedCount > 0,
    });
    return list;
  }, [
    items.length,
    canSeePayments,
    payments.length,
    guides.length,
    canGuide,
    stage,
    emittedInvoices.length,
    canNumber,
    unnumberedCount,
  ]);

  const effectiveError = id == null ? "Identificador de orden no válido." : error;
  const effectiveLoading = id != null && loading;

  return (
    <>
      <ResourceViewShell
        backHref={commercialInvoicesListPath}
        backLabel="Volver a órdenes"
        title={invoice ? formatCommercialInvoiceTitle(invoice) : "Orden"}
        subtitle={
          invoice
            ? [
                invoice.empresaNombre ?? invoice.clienteComercialNombre,
                invoice.empresaRif,
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        loading={effectiveLoading}
        error={effectiveError}
        actions={
          invoice ? (
            <div className="flex flex-wrap items-center gap-2">
              {canCreatePayment && stage !== "COMPLETADA" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPayment(null);
                    setPaymentFormError(null);
                    setPaymentDialog("create");
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90 sm:text-sm"
                >
                  <Banknote className="size-4" aria-hidden />
                  Registrar pago
                </button>
              ) : null}
              <ResourceViewActions
                onEdit={
                  canModify
                    ? () => {
                        setFormError(null);
                        setEditOpen(true);
                      }
                    : undefined
                }
                onDelete={canDelete ? () => void handleDelete() : undefined}
                deleting={deleting}
              />
            </div>
          ) : undefined
        }
      >
        {invoice ? (
          <div className="space-y-4">
            {/* Banner colaborativo: qué toca ahora y a quién */}
            <NextActionBanner
              invoice={invoice}
              stage={stage}
              canCreatePayment={canCreatePayment}
              canGuide={canGuide}
              canNumber={canNumber}
              onRegisterPayment={() => {
                setSelectedPayment(null);
                setPaymentFormError(null);
                setPaymentDialog("create");
              }}
              onGoToGuides={() => setActiveTab("guides")}
              onGoToEmitted={() => setActiveTab("emitted")}
            />

            {/* 4 tarjetas KPI (2x2 en móvil, 4 cols en desktop) */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Total orden</span>
                  <Package className="size-3.5" aria-hidden />
                </div>
                <p className="mt-1 font-mono text-lg font-semibold text-card-foreground">
                  {invoice.montoTotal != null
                    ? formatMoney(invoice.montoTotal)
                    : "Sin definir"}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {totalUnits} {totalUnits === 1 ? "equipo" : "equipos"} ·{" "}
                  {invoice.estrategiaFacturacion ?? "FIFO"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Abonado</span>
                  <Banknote className="size-3.5" aria-hidden />
                </div>
                <p className="mt-1 font-mono text-lg font-semibold text-card-foreground">
                  {formatMoney(invoice.paidAmountTotal)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Bolsa p/ facturar:{" "}
                  <strong className="font-mono text-card-foreground">
                    {formatMoney(saldoBolsa)}
                  </strong>
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Despacho</span>
                  <Truck className="size-3.5" aria-hidden />
                </div>
                <p className="mt-1 font-mono text-lg font-semibold text-card-foreground">
                  {dispatchedUnits}/{totalUnits}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {billedUnits} asign. · {consignedUnits} consign.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Facturas SENIAT</span>
                  <FileText className="size-3.5" aria-hidden />
                </div>
                <p className="mt-1 font-mono text-lg font-semibold text-card-foreground">
                  {emittedInvoices.length}
                </p>
                <p
                  className={cn(
                    "mt-0.5 text-[11px]",
                    unnumberedCount > 0
                      ? "font-medium text-orange-700 dark:text-orange-300"
                      : "text-muted",
                  )}
                >
                  {unnumberedCount > 0
                    ? `${unnumberedCount} por numerar`
                    : emittedInvoices.length > 0
                      ? "Todas numeradas"
                      : "Ninguna emitida"}
                </p>
              </div>
            </div>

            {/* Navegación por pestañas limpia y scrollable en móvil */}
            <nav
              aria-label="Secciones de la orden"
              className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1 shadow-xs"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm",
                      active
                        ? "bg-accent text-accent-foreground shadow-xs"
                        : "text-muted hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    <span>{tab.label}</span>
                    {tab.badge != null ? (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                          active
                            ? "bg-white/20 text-accent-foreground"
                            : tab.alert
                              ? "bg-orange-500/15 text-orange-700 dark:text-orange-300"
                              : "bg-foreground/[0.07] text-muted",
                        )}
                      >
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Contenido de cada pestaña */}
            {activeTab === "summary" ? (
              <div className="space-y-4">
                <CommercialInvoiceItemsSection
                  invoiceId={invoice.id}
                  items={items}
                  models={models}
                  canModify={canModify}
                  onChanged={reloadAll}
                />

                <DetailSection title="Detalles de la orden" layout="quad">
                  <DetailField
                    label="Número de orden"
                    value={invoice.numeroFactura?.trim() || `Orden #${invoice.id}`}
                    mono
                  />
                  <DetailField
                    label="Empresa"
                    value={
                      invoice.empresaNombre ??
                      invoice.clienteComercialNombre ??
                      "—"
                    }
                    href={
                      user ? hrefForCompany(invoice.empresaId, user.role) : undefined
                    }
                  />
                  <DetailField
                    label="Etapa"
                    value={<OrderOperationalStageBadge stage={stage} showOwner />}
                  />
                  <DetailField
                    label="Estrategia"
                    value={
                      <BillingStrategyBadge
                        strategy={invoice.estrategiaFacturacion ?? "FIFO"}
                      />
                    }
                  />
                  <DetailField
                    label="Modalidad"
                    value={
                      <CommercialInvoiceModalityBadge
                        modality={invoice.modalidad}
                      />
                    }
                  />
                  <DetailField
                    label="Estado de cobro"
                    value={
                      <CommercialInvoiceCollectionStatusBadge
                        status={invoice.estadoCobro}
                      />
                    }
                  />
                  <DetailField
                    label="Monto total"
                    value={
                      invoice.montoTotal != null
                        ? formatMoney(invoice.montoTotal)
                        : "Sin definir"
                    }
                  />
                  <DetailField
                    label="Mínimo para guía"
                    value={
                      invoice.montoMinimo != null && invoice.montoMinimo > 0
                        ? `${formatMoney(invoice.montoMinimo)}${
                            invoice.unidadesMinimas
                              ? ` (${invoice.unidadesMinimas} unid.)`
                              : ""
                          }`
                        : "Sin mínimo"
                    }
                  />
                  <DetailField
                    label="Saldo pendiente"
                    value={
                      invoice.remainingBalance != null
                        ? formatMoney(invoice.remainingBalance)
                        : "—"
                    }
                  />
                  <DetailField
                    label="Registro"
                    value={formatDate(invoice.createdAt)}
                  />
                  {invoice.notas ? (
                    <div className="col-span-full border-t border-border pt-3">
                      <p className="text-xs font-medium text-muted">Notas</p>
                      <p className="mt-1 text-sm text-card-foreground whitespace-pre-line">
                        {invoice.notas}
                      </p>
                    </div>
                  ) : null}
                </DetailSection>
              </div>
            ) : null}

            {activeTab === "payments" && canSeePayments ? (
              <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-card-foreground">
                      Pagos registrados ({payments.length})
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      Cada pago en USD suma a la bolsa de facturación. Si alcanza el precio de equipos en consignación, se genera la factura automáticamente.
                    </p>
                  </div>
                  {canCreatePayment ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPayment(null);
                        setPaymentFormError(null);
                        setPaymentDialog("create");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-90"
                    >
                      <Plus className="size-3.5" aria-hidden />
                      Registrar pago
                    </button>
                  ) : null}
                </div>

                {payments.length === 0 ? (
                  <p className="mt-4 text-sm text-muted">
                    Aún no hay pagos registrados para esta orden.
                  </p>
                ) : (
                  <>
                    {/* Tarjetas móvil */}
                    <div className="mt-4 space-y-2.5 md:hidden">
                      {payments.map((payment) => (
                        <div
                          key={payment.id}
                          className="rounded-xl border border-border p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link
                                href={commercialPaymentPath(payment.id)}
                                className="font-mono text-base font-semibold text-card-foreground hover:text-accent"
                              >
                                {formatMoney(payment.monto)}
                              </Link>
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <CommercialPaymentMethodBadge
                                  method={payment.metodoBanco}
                                />
                                <span className="text-xs text-muted">
                                  {formatDate(
                                    payment.fechaPago ?? payment.createdAt,
                                  )}
                                </span>
                              </div>
                            </div>
                            <TableRowActionsMenu
                              viewHref={commercialPaymentPath(payment.id)}
                              viewLabel={`Ver pago #${payment.id}`}
                              onEdit={
                                canModifyPayment
                                  ? () => {
                                      setSelectedPayment(payment);
                                      setPaymentFormError(null);
                                      setPaymentDialog("edit");
                                    }
                                  : undefined
                              }
                              onDelete={
                                canDeletePayment
                                  ? () => void handleDeletePayment(payment)
                                  : undefined
                              }
                              deleting={deletingPaymentId === payment.id}
                            />
                          </div>
                          {payment.referencia || payment.notas ? (
                            <p className="mt-2 text-xs text-muted">
                              {payment.referencia
                                ? `Ref: ${payment.referencia}`
                                : null}
                              {payment.referencia && payment.notas ? " · " : null}
                              {payment.notas}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    {/* Tabla escritorio */}
                    <div className="mt-4 hidden overflow-x-auto rounded-lg border border-border md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-border bg-foreground/[0.02] text-muted">
                            <th className="px-4 py-2.5 font-medium">Método</th>
                            <th className="px-4 py-2.5 font-medium">Monto USD</th>
                            <th className="px-4 py-2.5 font-medium">Referencia</th>
                            <th className="px-4 py-2.5 font-medium">Fecha</th>
                            <th className="px-4 py-2.5 font-medium">Notas</th>
                            <th className="px-4 py-2.5 font-medium">Registrado por</th>
                            <th className="px-4 py-2.5 text-right font-medium">
                              Acciones
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {payments.map((payment) => (
                            <ClickableTableRow
                              key={payment.id}
                              href={commercialPaymentPath(payment.id)}
                            >
                              <td className="px-4 py-2.5">
                                <CommercialPaymentMethodBadge
                                  method={payment.metodoBanco}
                                />
                              </td>
                              <td className="px-4 py-2.5 font-mono font-medium whitespace-nowrap text-card-foreground">
                                {formatMoney(payment.monto)}
                                {payment.monedaOriginal === "VES" &&
                                payment.montoOriginal != null ? (
                                  <span className="block text-[11px] font-normal text-muted">
                                    Bs. {payment.montoOriginal}
                                    {payment.tasaCambio
                                      ? ` @ ${payment.tasaCambio}`
                                      : ""}
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-muted">
                                <TruncatedText mono maxClassName="max-w-[150px]">
                                  {payment.referencia ?? "—"}
                                </TruncatedText>
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                                {formatDate(
                                  payment.fechaPago ?? payment.createdAt,
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-muted">
                                <TruncatedText maxClassName="max-w-[180px]">
                                  {payment.notas ?? "—"}
                                </TruncatedText>
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                                {payment.registeredByName ?? "—"}
                              </td>
                              <td className="px-4 py-2.5" data-row-click="ignore">
                                <TableRowActionsMenu
                                  viewHref={commercialPaymentPath(payment.id)}
                                  viewLabel={`Ver pago #${payment.id}`}
                                  onEdit={
                                    canModifyPayment
                                      ? () => {
                                          setSelectedPayment(payment);
                                          setPaymentFormError(null);
                                          setPaymentDialog("edit");
                                        }
                                      : undefined
                                  }
                                  onDelete={
                                    canDeletePayment
                                      ? () => void handleDeletePayment(payment)
                                      : undefined
                                  }
                                  deleting={deletingPaymentId === payment.id}
                                />
                              </td>
                            </ClickableTableRow>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            ) : null}

            {activeTab === "guides" ? (
              <DispatchGuidesSection
                invoice={invoice}
                items={items}
                guides={guides}
                emitted={emittedInvoices}
                availablePrinters={availablePrinters}
                availableLoading={availableLoading}
                models={models}
                canCreateGuide={canGuide}
                onChanged={reloadAll}
              />
            ) : null}

            {activeTab === "emitted" ? (
              <EmittedInvoicesSection
                invoiceId={invoice.id}
                emitted={emittedInvoices}
                canNumber={canNumber}
                onChanged={reloadAll}
              />
            ) : null}
          </div>
        ) : null}
      </ResourceViewShell>

      {invoice && editOpen && (
        <CommercialInvoiceFormDialog
          mode="edit"
          invoice={invoice}
          open={editOpen}
          saving={saving}
          error={formError}
          onClose={() => {
            if (!saving) setEditOpen(false);
          }}
          onSubmit={(values) => void handleSubmit(values)}
        />
      )}

      {invoice && paymentDialog && (
        <CommercialPaymentFormDialog
          mode={paymentDialog}
          payment={selectedPayment ?? undefined}
          defaultInvoiceId={invoice.id}
          lockInvoice={paymentDialog === "create"}
          invoices={[invoice]}
          open={Boolean(paymentDialog)}
          saving={savingPayment}
          error={paymentFormError}
          onClose={() => {
            if (!savingPayment) {
              setPaymentDialog(null);
              setSelectedPayment(null);
            }
          }}
          onSubmit={(values) => void handlePaymentSubmit(values)}
        />
      )}
    </>
  );
}

function NextActionBanner({
  invoice,
  stage,
  canCreatePayment,
  canGuide,
  canNumber,
  onRegisterPayment,
  onGoToGuides,
  onGoToEmitted,
}: {
  invoice: CommercialInvoiceResponse;
  stage: ReturnType<typeof resolveOrderStage>;
  canCreatePayment: boolean;
  canGuide: boolean;
  canNumber: boolean;
  onRegisterPayment: () => void;
  onGoToGuides: () => void;
  onGoToEmitted: () => void;
}) {
  if (stage === "COMPLETADA") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span>
            <strong>Orden completada.</strong> Todos los equipos están despachados, pagados y con sus facturas SENIAT numeradas.
          </span>
        </div>
      </div>
    );
  }

  if (stage === "ESPERANDO_PAGO_MINIMO") {
    const min = invoice.montoMinimo ?? 0;
    const missing = Math.max(0, Math.round((min - invoice.paidAmountTotal) * 100) / 100);
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
        <div>
          <p className="font-semibold">Turno de Finanzas · Esperando abono mínimo</p>
          <p className="mt-0.5 text-xs opacity-90">
            Faltan <strong>{formatMoney(missing)}</strong> para alcanzar el mínimo de{" "}
            {formatMoney(min)} y habilitar la guía de despacho a Soporte.
          </p>
        </div>
        {canCreatePayment ? (
          <button
            type="button"
            onClick={onRegisterPayment}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-medium text-white transition hover:bg-amber-700"
          >
            <Banknote className="size-3.5" aria-hidden />
            Registrar abono
          </button>
        ) : null}
      </div>
    );
  }

  if (stage === "LISTA_DESPACHO") {
    const remaining = Math.max(
      0,
      (invoice.unidadesTotales ?? 0) - (invoice.unidadesDespachadas ?? 0),
    );
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/35 bg-violet-500/[0.09] px-4 py-3 text-sm text-violet-900 dark:text-violet-200">
        <div>
          <p className="font-semibold">Turno de Soporte · Lista para despachar</p>
          <p className="mt-0.5 text-xs opacity-90">
            El pago mínimo está cubierto. Faltan{" "}
            <strong>
              {remaining} {remaining === 1 ? "serial" : "seriales"}
            </strong>{" "}
            por asignar en una guía de despacho.
          </p>
        </div>
        {canGuide ? (
          <button
            type="button"
            onClick={onGoToGuides}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-medium text-white transition hover:bg-violet-700"
          >
            <Truck className="size-3.5" aria-hidden />
            Crear guía de despacho
          </button>
        ) : null}
      </div>
    );
  }

  if (stage === "POR_NUMERAR") {
    const count = invoice.facturasSinNumeroCount ?? 0;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-500/35 bg-orange-500/[0.08] px-4 py-3 text-sm text-orange-900 dark:text-orange-200">
        <div>
          <p className="font-semibold">Turno de Finanzas · Facturas por numerar</p>
          <p className="mt-0.5 text-xs opacity-90">
            Hay{" "}
            <strong>
              {count} {count === 1 ? "factura emitida" : "facturas emitidas"}
            </strong>{" "}
            esperando N° de factura y N° de control SENIAT.
          </p>
        </div>
        {canNumber ? (
          <button
            type="button"
            onClick={onGoToEmitted}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-medium text-white transition hover:bg-orange-700"
          >
            <FileText className="size-3.5" aria-hidden />
            Numerar facturas
          </button>
        ) : null}
      </div>
    );
  }

  if (stage === "EN_COBRANZA") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/[0.08] px-4 py-3 text-sm text-sky-900 dark:text-sky-200">
        <div>
          <p className="font-semibold">En cobranza · Facturación progresiva</p>
          <p className="mt-0.5 text-xs opacity-90">
            {invoice.unidadesEnConsignacion ?? 0} equipo(s) en consignación · Bolsa acumulada:{" "}
            <strong>{formatMoney(invoice.saldoPorFacturar ?? 0)}</strong>. Al completar el valor de un equipo se emitirá su factura automáticamente.
          </p>
        </div>
        {canCreatePayment ? (
          <button
            type="button"
            onClick={onRegisterPayment}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-medium text-white transition hover:bg-sky-700"
          >
            <Banknote className="size-3.5" aria-hidden />
            Registrar abono
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted">
      Agrega los modelos y cantidades de esta orden para iniciar el flujo de abonos y despacho.
    </div>
  );
}
