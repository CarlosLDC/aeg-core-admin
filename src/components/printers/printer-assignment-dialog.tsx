"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import {
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  ReceiptText,
  Trash2,
  X,
} from "lucide-react";
import {
  CommercialInvoiceCollectionStatusBadge,
  CommercialInvoiceModalityBadge,
} from "@/components/commercial-invoices/commercial-invoice-badges";
import { PaymentReceiptScan } from "@/components/commercial-payments/payment-receipt-scan";
import type { SelectOption } from "@/components/printers/printer-form-dialog";
import { PrinterActionPickerPanel } from "@/components/printers/printer-action-picker-panel";
import { PrinterStatusTransition } from "@/components/printers/printer-status-transition";
import { FieldLabel } from "@/components/ui/field-label";
import { NativeSelect } from "@/components/ui/native-select";
import { matchesSearch } from "@/components/ui/searchable-select";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { useConfirm } from "@/context/confirm-provider";
import { COMMERCIAL_PAYMENT_METHOD_LABELS } from "@/lib/commercial-payment-form";
import { formatDate } from "@/lib/datetime-form";
import {
  createInlinePaymentDraft,
  getAssignmentWizardSteps,
  resolveAssignmentStepSubtitle,
  resolveAssignmentSubmitLabel,
  resolveResultingStatusForNewOrder,
  toAssignmentPaymentPayloads,
  type AssignmentOrderMode,
  type AssignmentWizardStep,
  type InlinePaymentDraft,
} from "@/lib/printer-assignment-wizard";
import { fetchAssignableOrders } from "@/lib/printers-api";
import { formFieldInputClass } from "@/lib/toggle-button-styles";
import { cn } from "@/lib/utils";
import {
  COMMERCIAL_PAYMENT_METHODS,
  type CommercialPaymentMethod,
} from "@/types/commercial-payment";
import type {
  AssignableOrderOptionResponse,
  PrinterBatchAssignCondition,
  PrinterBatchAssignRequest,
  PrinterResponse,
} from "@/types/printer";

type PrinterAssignmentDialogProps = {
  printers: PrinterResponse[];
  saving: boolean;
  error: string | null;
  distributorOptions: SelectOption[];
  catalogLoading: boolean;
  canManagePayments: boolean;
  defaultDistributorId?: number | null;
  onClose: () => void;
  onSubmit: (payload: PrinterBatchAssignRequest) => void;
};

const STEP_ICONS = {
  1: Building2,
  2: ReceiptText,
  3: Banknote,
} as const;

type ConditionCardDef = {
  value: PrinterBatchAssignCondition;
  title: string;
  subtitle: string;
  statusTag: string;
  tone: "emerald" | "amber" | "sky";
};

const ALL_CONDITION_CARDS: ConditionCardDef[] = [
  {
    value: "PAID",
    title: "Pagado 100 %",
    subtitle: "Venta saldada · listas para enajenar",
    statusTag: "Asignada",
    tone: "emerald",
  },
  {
    value: "PENDING",
    title: "Venta por cobrar",
    subtitle: "Pendiente o con abono parcial",
    statusTag: "En consignación",
    tone: "amber",
  },
  {
    value: "CONSIGNMENT",
    title: "Consignación",
    subtitle: "Sin pago inicial · por facturar",
    statusTag: "En consignación",
    tone: "sky",
  },
];

function formatOrderLabel(order: AssignableOrderOptionResponse): string {
  return order.numeroFactura?.trim()
    ? `Orden ${order.numeroFactura.trim()}`
    : `Orden #${order.id}`;
}

export function PrinterAssignmentDialog({
  printers,
  saving,
  error,
  distributorOptions,
  catalogLoading,
  canManagePayments,
  defaultDistributorId,
  onClose,
  onSubmit,
}: PrinterAssignmentDialogProps) {
  const formId = useId();
  const titleId = useId();
  const confirm = useConfirm();

  const [step, setStep] = useState<AssignmentWizardStep>(1);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [distributorId, setDistributorId] = useState<string>(() => {
    if (defaultDistributorId != null && defaultDistributorId > 0) {
      return String(defaultDistributorId);
    }
    const existing = printers.find((p) => p.distributorId != null)?.distributorId;
    return existing != null ? String(existing) : "";
  });
  const [distributorQuery, setDistributorQuery] = useState("");

  const [orderMode, setOrderMode] = useState<AssignmentOrderMode>("new");
  const [assignableOrders, setAssignableOrders] = useState<
    AssignableOrderOptionResponse[]
  >([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");

  const [condition, setCondition] = useState<PrinterBatchAssignCondition>(
    canManagePayments ? "PAID" : "PENDING",
  );
  const [numeroFactura, setNumeroFactura] = useState("");
  const [montoTotal, setMontoTotal] = useState("");
  const [payments, setPayments] = useState<InlinePaymentDraft[]>([]);

  const parsedDistributorId = Number(distributorId);
  const hasValidDistributor =
    Number.isFinite(parsedDistributorId) && parsedDistributorId > 0;

  const selectedDistributorOption = useMemo(() => {
    if (!hasValidDistributor) return null;
    return (
      distributorOptions.find((opt) => opt.id === parsedDistributorId) ?? null
    );
  }, [hasValidDistributor, parsedDistributorId, distributorOptions]);

  const filteredDistributorOptions = useMemo(() => {
    if (!distributorQuery.trim()) return distributorOptions;
    return distributorOptions.filter((opt) =>
      matchesSearch(
        distributorQuery,
        `${opt.id} ${opt.label}`,
        `${opt.searchText ?? ""} ${opt.rif ?? ""} ${opt.description ?? ""}`,
      ),
    );
  }, [distributorOptions, distributorQuery]);

  const availableConditions = useMemo(
    () =>
      canManagePayments
        ? ALL_CONDITION_CARDS
        : ALL_CONDITION_CARDS.filter((c) => c.value !== "PAID"),
    [canManagePayments],
  );

  const selectedExistingOrder = useMemo(() => {
    const id = Number(selectedOrderId);
    if (!Number.isInteger(id) || id <= 0) return null;
    return assignableOrders.find((o) => o.id === id) ?? null;
  }, [assignableOrders, selectedOrderId]);

  const includePaymentsStep =
    canManagePayments &&
    (orderMode === "existing" ||
      condition === "PAID" ||
      condition === "PENDING");

  const lastStep: AssignmentWizardStep = includePaymentsStep ? 3 : 2;
  const activeStep: AssignmentWizardStep = step > lastStep ? lastStep : step;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  useEffect(() => {
    if (!hasValidDistributor) {
      setAssignableOrders([]);
      setSelectedOrderId("");
      setOrderMode("new");
      return;
    }
    let active = true;
    setOrdersLoading(true);
    fetchAssignableOrders(parsedDistributorId)
      .then((list) => {
        if (!active) return;
        setAssignableOrders(list);
        setSelectedOrderId((prev) =>
          list.some((o) => String(o.id) === prev)
            ? prev
            : list[0]
              ? String(list[0].id)
              : "",
        );
        if (list.length === 0) {
          setOrderMode("new");
        }
      })
      .catch(() => {
        if (!active) return;
        setAssignableOrders([]);
        setSelectedOrderId("");
        setOrderMode("new");
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasValidDistributor, parsedDistributorId]);

  const disabled = saving || catalogLoading;
  const wizardSteps = useMemo(
    () => getAssignmentWizardSteps(includePaymentsStep),
    [includePaymentsStep],
  );
  const printerCount = printers.length;

  const resultingStatus: "asignada" | "en_consignacion" = useMemo(() => {
    if (orderMode === "existing" && selectedExistingOrder) {
      return selectedExistingOrder.estadoCobro === "PAGADO"
        ? "asignada"
        : "en_consignacion";
    }
    return resolveResultingStatusForNewOrder(condition);
  }, [orderMode, selectedExistingOrder, condition]);

  function validateStep2(): boolean {
    if (orderMode === "existing" && !selectedExistingOrder) {
      setFieldError("Selecciona una orden existente o cambia a Nueva orden.");
      return false;
    }
    if (orderMode === "new" && canManagePayments && montoTotal.trim() !== "") {
      const n = Number(montoTotal.trim().replace(",", "."));
      if (!Number.isFinite(n) || n < 0) {
        setFieldError("El monto total de la orden no puede ser negativo.");
        return false;
      }
    }
    return true;
  }

  function goToStep(target: AssignmentWizardStep) {
    if (saving) return;
    if (target > 1 && !hasValidDistributor) {
      setFieldError("Selecciona una distribuidora válida.");
      return;
    }
    if (target > 2 && !validateStep2()) {
      return;
    }
    setFieldError(null);
    setStep(target);
  }

  function handleBack() {
    if (activeStep === 1) {
      onClose();
      return;
    }
    setFieldError(null);
    setStep((activeStep - 1) as AssignmentWizardStep);
  }

  function updatePaymentDraft(
    key: string,
    patch: Partial<Omit<InlinePaymentDraft, "key">>,
  ) {
    setPayments((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  }

  function removePaymentDraft(key: string) {
    setPayments((prev) => prev.filter((item) => item.key !== key));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (activeStep === 1) {
      if (!hasValidDistributor) {
        setFieldError("Selecciona una distribuidora válida.");
        return;
      }
      setFieldError(null);
      setStep(2);
      return;
    }

    if (activeStep === 2 && lastStep === 3) {
      if (!validateStep2()) return;
      setFieldError(null);
      setStep(3);
      return;
    }

    if (!hasValidDistributor) {
      setFieldError("Selecciona una distribuidora válida.");
      setStep(1);
      return;
    }

    if (!validateStep2()) {
      setStep(2);
      return;
    }

    let parsedMontoTotal: number | null = null;
    if (orderMode === "new" && canManagePayments && montoTotal.trim() !== "") {
      parsedMontoTotal = Number(montoTotal.trim().replace(",", "."));
    }

    const activePayments = includePaymentsStep ? payments : [];
    const paymentPayloadsOrError = toAssignmentPaymentPayloads(activePayments);
    if (typeof paymentPayloadsOrError === "string") {
      setFieldError(paymentPayloadsOrError);
      return;
    }

    setFieldError(null);

    const distributorLabel =
      selectedDistributorOption?.label ?? `Distribuidora #${parsedDistributorId}`;
    const orderSummary =
      orderMode === "existing" && selectedExistingOrder
        ? formatOrderLabel(selectedExistingOrder)
        : condition === "PAID"
          ? "Nueva orden · Venta (Pagado 100 %)"
          : condition === "PENDING"
            ? paymentPayloadsOrError.length > 0
              ? "Nueva orden · Venta (Pago parcial)"
              : "Nueva orden · Venta (Pendiente de pago)"
            : "Nueva orden · Consignación";

    const accepted = await confirm({
      title:
        printerCount > 1
          ? `Confirmar asignación (${printerCount} impresoras)`
          : "Confirmar asignación",
      content: (
        <>
          <p className="text-sm text-muted">
            Vas a asignar{" "}
            <strong className="text-card-foreground">
              {printerCount === 1
                ? printers[0]?.fiscalSerial
                : `${printerCount} impresoras`}
            </strong>{" "}
            a <strong className="text-card-foreground">{distributorLabel}</strong>.
          </p>
          <p className="mt-2 text-sm text-muted">
            Orden:{" "}
            <span className="font-medium text-card-foreground">
              {orderSummary}
            </span>
            {paymentPayloadsOrError.length > 0 ? (
              <>
                {" "}
                ·{" "}
                <span className="font-medium text-card-foreground">
                  {paymentPayloadsOrError.length}{" "}
                  {paymentPayloadsOrError.length === 1 ? "pago" : "pagos"}
                </span>
              </>
            ) : null}
          </p>
          <PrinterStatusTransition from="sin_asignar" to={resultingStatus} />
        </>
      ),
      confirmLabel: resolveAssignmentSubmitLabel(lastStep, lastStep, printerCount),
    });
    if (!accepted) return;

    onSubmit({
      printerIds: printers.map((p) => p.id),
      distributorId: parsedDistributorId,
      existingOrderId:
        orderMode === "existing" && selectedExistingOrder
          ? selectedExistingOrder.id
          : null,
      condition: orderMode === "new" ? condition : null,
      numeroFactura:
        orderMode === "new" && canManagePayments
          ? numeroFactura.trim() || null
          : null,
      montoTotal: parsedMontoTotal,
      payments: paymentPayloadsOrError,
    });
  }

  const serialPreview = printers.slice(0, 4);
  const extraSerials = Math.max(0, printers.length - serialPreview.length);

  const submitDisabled =
    activeStep === 1
      ? disabled || !hasValidDistributor || distributorOptions.length === 0
      : activeStep === 2
        ? saving ||
          !hasValidDistributor ||
          (orderMode === "existing" && !selectedExistingOrder)
        : saving ||
          !hasValidDistributor ||
          (orderMode === "existing" && !selectedExistingOrder);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
        aria-label="Cerrar"
        disabled={saving}
        onClick={onClose}
      />

      <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border-t border-border bg-card shadow-xl sm:max-h-[min(90vh,100dvh)] sm:rounded-xl sm:border">
        <div
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden"
          aria-hidden
        />
        <div className="shrink-0 border-b border-border px-4 pb-3.5 pt-3 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-semibold leading-snug text-card-foreground sm:text-lg"
              >
                {printerCount > 1
                  ? `Asignar ${printerCount} impresoras`
                  : "Asignar impresora"}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {serialPreview.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center rounded-md border border-border bg-foreground/[0.03] px-2 py-0.5 font-mono text-xs text-card-foreground"
                  >
                    {p.fiscalSerial}
                  </span>
                ))}
                {extraSerials > 0 ? (
                  <span className="inline-flex items-center rounded-md bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
                    +{extraSerials} más
                  </span>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-foreground/5 disabled:opacity-50"
              aria-label="Cerrar"
            >
              <X className="size-5" />
            </button>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-muted sm:mt-2.5 sm:text-sm">
            {resolveAssignmentStepSubtitle(activeStep, printerCount)}
          </p>

          <nav
            className="mt-3 grid gap-1 sm:mt-3.5 sm:gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${wizardSteps.length}, minmax(0, 1fr))`,
            }}
            aria-label="Pasos de asignación"
          >
            {wizardSteps.map(({ step: wizardStep, label }) => {
              const Icon = STEP_ICONS[wizardStep];
              const isActive = activeStep === wizardStep;
              const isDone = activeStep > wizardStep;
              const canNavigate =
                !saving && (wizardStep === 1 || hasValidDistributor);
              return (
                <button
                  key={wizardStep}
                  type="button"
                  disabled={!canNavigate}
                  onClick={() => goToStep(wizardStep)}
                  className={cn(
                    "flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center transition-colors sm:flex-row sm:gap-2 sm:px-3",
                    "hover:bg-foreground/5 disabled:cursor-default disabled:opacity-50",
                    isActive && "bg-accent/10 text-accent",
                    isDone && !isActive && "text-card-foreground",
                    !isActive && !isDone && "text-muted",
                  )}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span className="relative inline-flex shrink-0">
                    <Icon className="size-4" aria-hidden />
                    {wizardStep === 3 && payments.length > 0 ? (
                      <span className="absolute -right-2 -top-1.5 inline-flex size-4 items-center justify-center rounded-full bg-accent text-[9px] font-semibold text-accent-foreground sm:hidden">
                        {payments.length}
                      </span>
                    ) : null}
                  </span>
                  <span className="w-full truncate text-[11px] font-medium leading-tight sm:w-auto sm:text-xs">
                    {label}
                  </span>
                  {wizardStep === 3 && payments.length > 0 ? (
                    <span className="hidden size-4.5 items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground sm:inline-flex">
                      {payments.length}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <form
          id={formId}
          onSubmit={(event) => void handleSubmit(event)}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div
            className={cn(
              "flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-5",
              activeStep === 1 && "min-h-[300px] sm:h-[420px]",
            )}
            style={{ touchAction: "pan-y" }}
          >
            {error || fieldError ? (
              <p
                role="alert"
                className="mb-4 shrink-0 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {error || fieldError}
              </p>
            ) : null}

            {activeStep === 1 ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <PrinterActionPickerPanel
                  label="Distribuidora"
                  searchPlaceholder="Buscar distribuidora por nombre, ID o RIF…"
                  query={distributorQuery}
                  onQueryChange={setDistributorQuery}
                  options={filteredDistributorOptions}
                  selectedValue={distributorId}
                  onSelect={(value) => {
                    setDistributorId(value);
                    setFieldError(null);
                  }}
                  loading={catalogLoading}
                  disabled={disabled}
                  emptyMessage="Sin distribuidoras disponibles"
                  noResultsMessage="Sin resultados"
                />
              </div>
            ) : activeStep === 2 ? (
              <div className="space-y-5">
                {ordersLoading ? (
                  <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-muted">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    Buscando órdenes recientes de{" "}
                    {selectedDistributorOption?.label ?? "la distribuidora"}…
                  </div>
                ) : assignableOrders.length > 0 ? (
                  <SegmentedToggle
                    ariaLabel="Destino de orden"
                    value={orderMode}
                    onChange={(next) => {
                      setOrderMode(next);
                      setFieldError(null);
                    }}
                    disabled={saving}
                    options={[
                      { value: "new", label: "+ Nueva orden" },
                      {
                        value: "existing",
                        label: `Sumar a orden existente (${assignableOrders.length})`,
                      },
                    ]}
                  />
                ) : null}

                {orderMode === "existing" ? (
                  <div className="space-y-3">
                    <div className="max-h-60 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                      {assignableOrders.map((order) => {
                        const isSelected = String(order.id) === selectedOrderId;
                        return (
                          <button
                            key={order.id}
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setSelectedOrderId(String(order.id));
                              setFieldError(null);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors",
                              isSelected
                                ? "bg-accent/10"
                                : "hover:bg-foreground/[0.03]",
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-semibold text-card-foreground">
                                  {formatOrderLabel(order)}
                                </span>
                                <CommercialInvoiceModalityBadge
                                  modality={order.modalidad}
                                />
                              </div>
                              <p className="mt-0.5 text-xs text-muted">
                                {formatDate(order.createdAt)} ·{" "}
                                {order.printerCount}{" "}
                                {order.printerCount === 1
                                  ? "impresora"
                                  : "impresoras"}
                              </p>
                            </div>
                            <CommercialInvoiceCollectionStatusBadge
                              status={order.estadoCobro}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {selectedExistingOrder ? (
                      <div className="rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-2.5 text-xs text-muted">
                        {selectedExistingOrder.estadoCobro === "PAGADO" ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2
                              className="size-3.5 shrink-0"
                              aria-hidden
                            />
                            Esta orden ya está pagada al 100 %: las impresoras
                            quedarán en <strong>Asignada</strong>.
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                            <Clock className="size-3.5 shrink-0" aria-hidden />
                            Esta orden no está pagada al 100 %: las impresoras
                            quedarán en <strong>En consignación</strong> hasta
                            saldarla.
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div
                      className={cn(
                        "grid items-stretch gap-3",
                        availableConditions.length === 3
                          ? "sm:grid-cols-3"
                          : "sm:grid-cols-2",
                      )}
                    >
                      {availableConditions.map((card) => {
                        const active = condition === card.value;
                        const activeStyle =
                          card.tone === "emerald"
                            ? "border-emerald-500/50 bg-emerald-500/10 ring-1 ring-emerald-500/20"
                            : card.tone === "amber"
                              ? "border-amber-500/50 bg-amber-500/10 ring-1 ring-amber-500/20"
                              : "border-sky-500/50 bg-sky-500/10 ring-1 ring-sky-500/20";
                        return (
                          <button
                            key={card.value}
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setCondition(card.value);
                              if (card.value === "CONSIGNMENT") {
                                setPayments([]);
                              }
                              setFieldError(null);
                            }}
                            className={cn(
                              "flex h-full flex-row items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all sm:flex-col sm:items-start sm:justify-between",
                              active
                                ? activeStyle
                                : "border-border bg-background hover:bg-foreground/[0.03]",
                            )}
                          >
                            <div className="min-w-0">
                              <span className="block text-sm font-semibold text-card-foreground">
                                {card.title}
                              </span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-muted sm:mt-1">
                                {card.subtitle}
                              </span>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-card/85 px-2.5 py-1 text-[11px] font-medium text-card-foreground sm:mt-3.5 sm:py-0.5">
                              <Package
                                className="size-3 text-muted"
                                aria-hidden
                              />
                              {card.statusTag}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {!canManagePayments ? (
                      <p className="rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                        Al crear una orden nueva desde Soporte, las impresoras
                        salen <strong>En consignación</strong> hasta que
                        Finanzas o Administración confirme el pago al 100 %. Si
                        Finanzas ya registró una orden pagada, usa{" "}
                        <strong>Sumar a orden existente</strong>.
                      </p>
                    ) : (
                      <div className="grid gap-3.5 rounded-xl border border-border bg-foreground/[0.015] p-3.5 sm:grid-cols-2 sm:p-4">
                        <label className="block">
                          <FieldLabel>Número de orden (opcional)</FieldLabel>
                          <input
                            type="text"
                            maxLength={30}
                            value={numeroFactura}
                            disabled={saving}
                            onChange={(e) => setNumeroFactura(e.target.value)}
                            placeholder="Ej. FAC-00123"
                            className={cn(
                              formFieldInputClass,
                              "h-11 font-mono text-base sm:h-10 sm:text-sm",
                            )}
                          />
                        </label>
                        <label className="block">
                          <FieldLabel>Monto total (opcional)</FieldLabel>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            value={montoTotal}
                            disabled={saving}
                            onChange={(e) => setMontoTotal(e.target.value)}
                            placeholder="Ej. 1200.00"
                            className={cn(
                              formFieldInputClass,
                              "h-11 font-mono text-base sm:h-10 sm:text-sm",
                            )}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <PaymentReceiptScan
                  compact
                  disabled={saving}
                  enableClipboardPaste={activeStep === 3}
                  onExtracted={(data) => {
                    setPayments((prev) => [
                      ...prev,
                      createInlinePaymentDraft({
                        metodoBanco: data.metodoBanco ?? "ZELLE",
                        monto: data.monto != null ? String(data.monto) : "",
                        referencia: data.referencia ?? "",
                        cuentaDestino: data.cuentaDestino ?? "",
                        fechaPago: data.fechaPago ?? undefined,
                      }),
                    ]);
                  }}
                  onRequestManual={() => {
                    setPayments((prev) => [
                      ...prev,
                      createInlinePaymentDraft(),
                    ]);
                  }}
                />

                {payments.length > 0 ? (
                  <div className="space-y-3">
                    {payments.map((item, idx) => (
                      <div
                        key={item.key}
                        className="rounded-xl border border-border bg-background p-3.5 sm:p-3"
                      >
                        <div className="mb-2.5 flex items-center justify-between sm:hidden">
                          <span className="text-xs font-semibold text-card-foreground">
                            Pago #{idx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => removePaymentDraft(item.key)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                            Quitar
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1.1fr_0.9fr_1.1fr_1fr_auto] sm:items-center sm:gap-2">
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-muted sm:sr-only">
                              Método / Banco
                            </span>
                            <NativeSelect
                              aria-label="Método o banco"
                              value={item.metodoBanco}
                              disabled={saving}
                              onChange={(e) =>
                                updatePaymentDraft(item.key, {
                                  metodoBanco: e.target
                                    .value as CommercialPaymentMethod,
                                })
                              }
                              className="h-11 text-base sm:h-10 sm:text-sm"
                            >
                              {COMMERCIAL_PAYMENT_METHODS.map((method) => (
                                <option key={method} value={method}>
                                  {COMMERCIAL_PAYMENT_METHOD_LABELS[method]}
                                </option>
                              ))}
                            </NativeSelect>
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-muted sm:sr-only">
                              Monto
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              inputMode="decimal"
                              aria-label="Monto"
                              value={item.monto}
                              disabled={saving}
                              onChange={(e) =>
                                updatePaymentDraft(item.key, {
                                  monto: e.target.value,
                                })
                              }
                              placeholder="0.00"
                              className={cn(
                                formFieldInputClass,
                                "h-11 font-mono text-base sm:h-10 sm:text-sm",
                              )}
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-muted sm:sr-only">
                              Referencia
                            </span>
                            <input
                              type="text"
                              maxLength={100}
                              aria-label="Referencia"
                              value={item.referencia}
                              disabled={saving}
                              onChange={(e) =>
                                updatePaymentDraft(item.key, {
                                  referencia: e.target.value,
                                })
                              }
                              placeholder="Referencia"
                              className={cn(
                                formFieldInputClass,
                                "h-11 font-mono text-base sm:h-10 sm:text-sm",
                              )}
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-medium text-muted sm:sr-only">
                              Fecha
                            </span>
                            <input
                              type="date"
                              aria-label="Fecha de pago"
                              value={item.fechaPago}
                              disabled={saving}
                              onChange={(e) =>
                                updatePaymentDraft(item.key, {
                                  fechaPago: e.target.value,
                                })
                              }
                              className={cn(
                                formFieldInputClass,
                                "h-11 text-base sm:h-10 sm:text-sm",
                              )}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => removePaymentDraft(item.key)}
                            aria-label="Quitar pago"
                            className="hidden size-9 items-center justify-center rounded-lg text-muted hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-50 sm:inline-flex"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-border bg-foreground/[0.015] px-4 py-3 text-center text-xs text-muted">
                    Sin comprobantes cargados. Puedes asignar ahora y registrar
                    los pagos después desde Órdenes.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-border px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="hidden text-xs text-muted sm:inline">
                Paso {activeStep} de {wizardSteps.length}
              </span>
              <div className="grid grid-cols-[1fr_1.6fr] gap-2.5 sm:flex sm:justify-end">
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={saving}
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-muted hover:bg-foreground/5 disabled:opacity-50 sm:h-10 sm:border-transparent"
                >
                  {activeStep === 1 ? "Cancelar" : "Atrás"}
                </button>
                <button
                  type="submit"
                  form={formId}
                  disabled={submitDisabled}
                  className="flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10 sm:font-medium"
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : null}
                  {resolveAssignmentSubmitLabel(
                    activeStep,
                    lastStep,
                    printerCount,
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
