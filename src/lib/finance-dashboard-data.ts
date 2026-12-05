import { COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS } from "@/lib/commercial-invoice-form";
import { fetchCommercialInvoices } from "@/lib/commercial-invoices-api";
import { COMMERCIAL_PAYMENT_METHOD_LABELS } from "@/lib/commercial-payment-form";
import { fetchCommercialPayments } from "@/lib/commercial-payments-api";
import { normalizePrinterStatus } from "@/lib/printer-status";
import { fetchPrinters } from "@/lib/printers-api";
import type { BranchResponse } from "@/types/branch";
import {
  COMMERCIAL_INVOICE_COLLECTION_STATUSES,
  type CommercialInvoiceCollectionStatus,
  type CommercialInvoiceResponse,
} from "@/types/commercial-invoice";
import type {
  CommercialPaymentMethod,
  CommercialPaymentResponse,
} from "@/types/commercial-payment";
import type { CompanyResponse } from "@/types/company";
import type { PrinterResponse, PrinterStatus } from "@/types/printer";

export const FINANCE_PENDING_STATUSES = [
  "PENDIENTE_PAGO",
  "PAGO_PARCIAL",
  "DEBE_IVA",
  "POR_FACTURAR",
] as const satisfies readonly CommercialInvoiceCollectionStatus[];

export type FinancePendingStatus = (typeof FINANCE_PENDING_STATUSES)[number];

export const FINANCE_PENDING_PRIORITY: Record<FinancePendingStatus, number> = {
  PENDIENTE_PAGO: 0,
  PAGO_PARCIAL: 1,
  DEBE_IVA: 2,
  POR_FACTURAR: 3,
};

export const BILLABLE_PRINTER_STATUSES = [
  "asignada",
  "en_consignacion",
  "a_credito",
  "enajenada",
] as const satisfies readonly PrinterStatus[];

const PENDING_STATUS_SET = new Set<CommercialInvoiceCollectionStatus>(
  FINANCE_PENDING_STATUSES,
);

const BILLABLE_STATUS_SET = new Set<PrinterStatus>(BILLABLE_PRINTER_STATUSES);

const OVERDUE_AGE_DAYS = 30;

export type FinancePendingInvoiceRow = {
  invoice: CommercialInvoiceResponse;
  status: FinancePendingStatus;
  companyId: number | null;
  companyName: string;
  companyRif: string | null;
  branchId: number | null;
  contactSummary: string | null;
  ageDays: number;
  remainingAmount: number | null;
  paidPct: number | null;
  missingNumber: boolean;
  missingAmount: boolean;
};

export type FinanceDebtorSummary = {
  key: string;
  primaryInvoiceId: number;
  companyId: number | null;
  branchId: number | null;
  companyName: string;
  companyRif: string | null;
  contactPersonName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  pendingOrdersCount: number;
  unpricedOrdersCount: number;
  printersCount: number;
  totalPendingBalance: number;
  totalPaid: number;
  oldestAgeDays: number;
  statuses: CommercialInvoiceCollectionStatus[];
};

export type FinanceStatusBreakdownItem = {
  status: CommercialInvoiceCollectionStatus;
  label: string;
  count: number;
  pendingAmount: number;
  totalAmount: number;
};

export type FinanceMonthlyCollection = {
  key: string;
  label: string;
  shortLabel: string;
  amount: number;
  count: number;
};

export type FinancePaymentMethodSummary = {
  method: CommercialPaymentMethod;
  label: string;
  amount: number;
  count: number;
  sharePct: number;
};

export type FinanceFollowUpAlert = {
  id: string;
  title: string;
  description: string;
  count: number;
  href: string;
  tone: "rose" | "amber" | "sky";
};

export type FinanceDashboardKpis = {
  totalPendingBalance: number;
  pendingInvoicesCount: number;
  debtorCompaniesCount: number;
  unpricedPendingCount: number;
  missingNumberPendingCount: number;
  collectedThisMonth: number;
  collectedPreviousMonth: number;
  collectedMonthDeltaPct: number | null;
  paymentsThisMonthCount: number;
  currentMonthLabel: string;
  toInvoiceCount: number;
  overdue30Count: number;
  creditPrintersCount: number;
  consignmentPrintersCount: number;
  unlinkedBillablePrintersCount: number;
};

export type FinanceDashboardSnapshot = {
  kpis: FinanceDashboardKpis;
  pendingInvoices: FinancePendingInvoiceRow[];
  debtors: FinanceDebtorSummary[];
  statusBreakdown: FinanceStatusBreakdownItem[];
  monthlyCollections: FinanceMonthlyCollection[];
  paymentMethodBreakdown: FinancePaymentMethodSummary[];
  paymentMethodPeriodLabel: string;
  recentPayments: CommercialPaymentResponse[];
  alerts: FinanceFollowUpAlert[];
  allInvoices: CommercialInvoiceResponse[];
  loadWarnings: string[];
};

async function settled<T>(
  promise: Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    return { ok: false, error };
  }
}

export function isFinancePendingStatus(
  status: CommercialInvoiceCollectionStatus,
): status is FinancePendingStatus {
  return PENDING_STATUS_SET.has(status);
}

function parseFlexibleDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(
    trimmed.includes("T") ? trimmed : `${trimmed}T12:00:00`,
  );
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function monthKeyFromDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function resolveKnownRemaining(invoice: CommercialInvoiceResponse): number | null {
  if (invoice.remainingBalance != null) {
    return Math.max(0, invoice.remainingBalance);
  }
  if (invoice.montoTotal != null) {
    return Math.max(0, invoice.montoTotal - (invoice.paidAmountTotal ?? 0));
  }
  return null;
}

function resolveAgeDays(createdAt: string, now: Date): number {
  const created = parseFlexibleDate(createdAt);
  if (!created) return 0;
  const diffMs = now.getTime() - created.getTime();
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

function resolveCompanyContact(
  companyId: number | null,
  branchesByCompanyId: Map<number, BranchResponse[]>,
): {
  branchId: number | null;
  contactPersonName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactSummary: string | null;
} {
  if (companyId == null) {
    return {
      branchId: null,
      contactPersonName: null,
      contactPhone: null,
      contactEmail: null,
      contactSummary: null,
    };
  }
  const matches = branchesByCompanyId.get(companyId) ?? [];
  const branchId = matches.length === 1 ? matches[0]!.id : null;
  const preferred =
    matches.find(
      (b) =>
        b.phone?.trim() ||
        b.contactPersonName?.trim() ||
        b.email?.trim(),
    ) ?? matches[0];

  const contactPersonName = preferred?.contactPersonName?.trim() || null;
  const contactPhone = preferred?.phone?.trim() || null;
  const contactEmail = preferred?.email?.trim() || null;
  const summaryParts = [contactPersonName, contactPhone].filter(Boolean);
  const contactSummary =
    summaryParts.length > 0
      ? summaryParts.join(" · ")
      : contactEmail;

  return {
    branchId,
    contactPersonName,
    contactPhone,
    contactEmail,
    contactSummary,
  };
}

export function buildFinanceDashboardMetrics(input: {
  invoices: CommercialInvoiceResponse[];
  payments: CommercialPaymentResponse[];
  printers: PrinterResponse[];
  branches: BranchResponse[];
  companies: CompanyResponse[];
  now?: Date;
  loadWarnings?: string[];
}): FinanceDashboardSnapshot {
  const {
    invoices,
    payments,
    printers,
    branches,
    companies,
    now = new Date(),
    loadWarnings = [],
  } = input;

  const companyById = new Map(companies.map((c) => [c.id, c]));
  const branchesByCompanyId = new Map<number, BranchResponse[]>();
  for (const branch of branches) {
    const list = branchesByCompanyId.get(branch.companyId);
    if (list) {
      list.push(branch);
    } else {
      branchesByCompanyId.set(branch.companyId, [branch]);
    }
  }

  const pendingInvoices: FinancePendingInvoiceRow[] = [];
  const debtorMap = new Map<string, FinanceDebtorSummary>();

  let totalPendingBalance = 0;
  let unpricedPendingCount = 0;
  let missingNumberPendingCount = 0;
  let unnumberedEmittedInvoicesCount = 0;
  let toInvoiceCount = 0;
  let overdue30Count = 0;

  const breakdownMap = new Map<
    CommercialInvoiceCollectionStatus,
    FinanceStatusBreakdownItem
  >();
  for (const status of COMMERCIAL_INVOICE_COLLECTION_STATUSES) {
    breakdownMap.set(status, {
      status,
      label: COMMERCIAL_INVOICE_COLLECTION_STATUS_LABELS[status],
      count: 0,
      pendingAmount: 0,
      totalAmount: 0,
    });
  }

  for (const invoice of invoices) {
    unnumberedEmittedInvoicesCount += invoice.facturasSinNumeroCount ?? 0;
    const remaining = resolveKnownRemaining(invoice);
    const bucket = breakdownMap.get(invoice.estadoCobro);
    if (bucket) {
      bucket.count += 1;
      bucket.totalAmount += invoice.montoTotal ?? 0;
      if (isFinancePendingStatus(invoice.estadoCobro) && remaining != null) {
        bucket.pendingAmount += remaining;
      }
    }

    if (!isFinancePendingStatus(invoice.estadoCobro)) {
      continue;
    }

    const company =
      invoice.empresaId != null ? companyById.get(invoice.empresaId) : undefined;
    const companyId = invoice.empresaId ?? null;
    const companyName =
      invoice.empresaNombre?.trim() ||
      company?.businessName?.trim() ||
      invoice.clienteComercialNombre?.trim() ||
      company?.rif ||
      "Empresa sin nombre";
    const companyRif =
      invoice.empresaRif?.trim() || company?.rif?.trim() || null;

    const contact = resolveCompanyContact(companyId, branchesByCompanyId);
    const ageDays = resolveAgeDays(invoice.createdAt, now);
    const missingNumber = !invoice.facturacionAutomatica && !invoice.numeroFactura?.trim();
    const missingAmount = invoice.montoTotal == null;
    const paidPct =
      invoice.montoTotal != null && invoice.montoTotal > 0
        ? Math.min(
            100,
            Math.round(((invoice.paidAmountTotal ?? 0) / invoice.montoTotal) * 100),
          )
        : null;

    if (remaining != null) {
      totalPendingBalance += remaining;
    }
    if (missingAmount) unpricedPendingCount += 1;
    if (missingNumber) missingNumberPendingCount += 1;
    if (invoice.estadoCobro === "POR_FACTURAR") toInvoiceCount += 1;
    if (ageDays >= OVERDUE_AGE_DAYS) overdue30Count += 1;

    pendingInvoices.push({
      invoice,
      status: invoice.estadoCobro,
      companyId,
      companyName,
      companyRif,
      branchId: contact.branchId,
      contactSummary: contact.contactSummary,
      ageDays,
      remainingAmount: remaining,
      paidPct,
      missingNumber,
      missingAmount,
    });
  }

  pendingInvoices.sort((a, b) => {
    const pDiff =
      FINANCE_PENDING_PRIORITY[a.status] - FINANCE_PENDING_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
    if (b.ageDays !== a.ageDays) return b.ageDays - a.ageDays;
    return (b.remainingAmount ?? 0) - (a.remainingAmount ?? 0);
  });

  // Iteramos sobre pendingInvoices ya ordenado para que primaryInvoiceId
  // apunte a la orden más urgente o antigua de cada deudor.
  for (const row of pendingInvoices) {
    const debtorKey =
      row.companyId != null
        ? `company:${row.companyId}`
        : `legacy:${row.invoice.clienteComercialNombre?.trim() || row.invoice.id}`;
    const existing = debtorMap.get(debtorKey);
    if (!existing) {
      const contact = resolveCompanyContact(row.companyId, branchesByCompanyId);
      debtorMap.set(debtorKey, {
        key: debtorKey,
        primaryInvoiceId: row.invoice.id,
        companyId: row.companyId,
        branchId: row.branchId,
        companyName: row.companyName,
        companyRif: row.companyRif,
        contactPersonName: contact.contactPersonName,
        contactPhone: contact.contactPhone,
        contactEmail: contact.contactEmail,
        pendingOrdersCount: 1,
        unpricedOrdersCount: row.missingAmount ? 1 : 0,
        printersCount: row.invoice.printerCount ?? 0,
        totalPendingBalance: row.remainingAmount ?? 0,
        totalPaid: row.invoice.paidAmountTotal ?? 0,
        oldestAgeDays: row.ageDays,
        statuses: [row.status],
      });
    } else {
      existing.pendingOrdersCount += 1;
      if (row.missingAmount) existing.unpricedOrdersCount += 1;
      existing.printersCount += row.invoice.printerCount ?? 0;
      existing.totalPendingBalance += row.remainingAmount ?? 0;
      existing.totalPaid += row.invoice.paidAmountTotal ?? 0;
      if (row.ageDays > existing.oldestAgeDays) {
        existing.oldestAgeDays = row.ageDays;
      }
      if (!existing.statuses.includes(row.status)) {
        existing.statuses.push(row.status);
      }
    }
  }

  const debtors = Array.from(debtorMap.values()).sort((a, b) => {
    if (b.totalPendingBalance !== a.totalPendingBalance) {
      return b.totalPendingBalance - a.totalPendingBalance;
    }
    if (b.oldestAgeDays !== a.oldestAgeDays) {
      return b.oldestAgeDays - a.oldestAgeDays;
    }
    return b.pendingOrdersCount - a.pendingOrdersCount;
  });

  // Recaudación últimos 6 meses
  const monthlyCollections: FinanceMonthlyCollection[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthlyCollections.push({
      key: monthKeyFromDate(d),
      label: d.toLocaleDateString("es", { month: "short" }),
      shortLabel: d.toLocaleDateString("es", {
        month: "short",
        year: "2-digit",
      }),
      amount: 0,
      count: 0,
    });
  }
  const monthBucketMap = new Map(monthlyCollections.map((m) => [m.key, m]));
  const currentMonthKey = monthKeyFromDate(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = monthKeyFromDate(prevMonthDate);
  const currentMonthLabel = now.toLocaleDateString("es", {
    month: "long",
    year: "numeric",
  });

  let collectedThisMonth = 0;
  let collectedPreviousMonth = 0;
  let paymentsThisMonthCount = 0;

  const currentMonthMethodAgg = new Map<
    CommercialPaymentMethod,
    { amount: number; count: number }
  >();
  const allTimeMethodAgg = new Map<
    CommercialPaymentMethod,
    { amount: number; count: number }
  >();

  for (const payment of payments) {
    const amount = payment.monto ?? 0;
    const paidAt = parseFlexibleDate(payment.fechaPago ?? payment.createdAt);
    const mKey = paidAt ? monthKeyFromDate(paidAt) : null;

    if (mKey) {
      const bucket = monthBucketMap.get(mKey);
      if (bucket) {
        bucket.amount += amount;
        bucket.count += 1;
      }
      if (mKey === currentMonthKey) {
        collectedThisMonth += amount;
        paymentsThisMonthCount += 1;
        const curr = currentMonthMethodAgg.get(payment.metodoBanco) ?? {
          amount: 0,
          count: 0,
        };
        curr.amount += amount;
        curr.count += 1;
        currentMonthMethodAgg.set(payment.metodoBanco, curr);
      } else if (mKey === prevMonthKey) {
        collectedPreviousMonth += amount;
      }
    }

    const allAgg = allTimeMethodAgg.get(payment.metodoBanco) ?? {
      amount: 0,
      count: 0,
    };
    allAgg.amount += amount;
    allAgg.count += 1;
    allTimeMethodAgg.set(payment.metodoBanco, allAgg);
  }

  const collectedMonthDeltaPct =
    collectedThisMonth === 0 && collectedPreviousMonth === 0
      ? null
      : collectedPreviousMonth === 0
        ? collectedThisMonth > 0
          ? 100
          : 0
        : Math.round(
            ((collectedThisMonth - collectedPreviousMonth) /
              collectedPreviousMonth) *
              100,
          );

  const useCurrentMonthMethods = paymentsThisMonthCount > 0;
  const selectedMethodAgg = useCurrentMonthMethods
    ? currentMonthMethodAgg
    : allTimeMethodAgg;
  const totalMethodAmount = Array.from(selectedMethodAgg.values()).reduce(
    (sum, item) => sum + item.amount,
    0,
  );
  const paymentMethodBreakdown: FinancePaymentMethodSummary[] = Array.from(
    selectedMethodAgg.entries(),
  )
    .map(([method, item]) => ({
      method,
      label: COMMERCIAL_PAYMENT_METHOD_LABELS[method] ?? method,
      amount: item.amount,
      count: item.count,
      sharePct:
        totalMethodAmount > 0
          ? Math.round((item.amount / totalMethodAmount) * 100)
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount || b.count - a.count);

  const recentPayments = [...payments]
    .sort((a, b) => {
      const dateA =
        parseFlexibleDate(a.fechaPago ?? a.createdAt)?.getTime() ?? 0;
      const dateB =
        parseFlexibleDate(b.fechaPago ?? b.createdAt)?.getTime() ?? 0;
      if (dateB !== dateA) return dateB - dateA;
      return b.id - a.id;
    })
    .slice(0, 8);

  let creditPrintersCount = 0;
  let consignmentPrintersCount = 0;
  let unlinkedBillablePrintersCount = 0;

  for (const printer of printers) {
    const status = normalizePrinterStatus(printer.status);
    if (status === "a_credito") creditPrintersCount += 1;
    if (status === "en_consignacion") consignmentPrintersCount += 1;
    if (BILLABLE_STATUS_SET.has(status) && printer.facturaComercialId == null) {
      unlinkedBillablePrintersCount += 1;
    }
  }

  const alerts: FinanceFollowUpAlert[] = [];
  if (unnumberedEmittedInvoicesCount > 0) {
    alerts.push({
      id: "unnumbered-emitted",
      title: `${unnumberedEmittedInvoicesCount} ${unnumberedEmittedInvoicesCount === 1 ? "factura SENIAT por numerar" : "facturas SENIAT por numerar"}`,
      description: "Asigna el N° de factura y N° de control en las órdenes con facturas emitidas.",
      count: unnumberedEmittedInvoicesCount,
      href: "/commercial-invoices?etapa=POR_NUMERAR",
      tone: "amber",
    });
  }
  if (overdue30Count > 0) {
    alerts.push({
      id: "overdue-30",
      title: `${overdue30Count} ${overdue30Count === 1 ? "orden supera" : "órdenes superan"} los 30 días`,
      description: "Prioriza el seguimiento de cobro con estas empresas.",
      count: overdue30Count,
      href: "/commercial-invoices?filter=pending",
      tone: "rose",
    });
  }
  if (missingNumberPendingCount > 0) {
    alerts.push({
      id: "missing-number",
      title: `${missingNumberPendingCount} ${missingNumberPendingCount === 1 ? "orden pendiente sin número" : "órdenes pendientes sin número"}`,
      description: "Asigna el número de factura/orden para cerrar la facturación.",
      count: missingNumberPendingCount,
      href: "/commercial-invoices?filter=pending",
      tone: "amber",
    });
  }
  if (unpricedPendingCount > 0) {
    alerts.push({
      id: "missing-amount",
      title: `${unpricedPendingCount} ${unpricedPendingCount === 1 ? "orden pendiente sin monto" : "órdenes pendientes sin monto"}`,
      description: "Define el monto total para calcular saldo pendiente real.",
      count: unpricedPendingCount,
      href: "/commercial-invoices?filter=pending",
      tone: "amber",
    });
  }
  if (creditPrintersCount > 0) {
    alerts.push({
      id: "credit-printers",
      title: `${creditPrintersCount} ${creditPrintersCount === 1 ? "impresora a crédito" : "impresoras a crédito"}`,
      description: "Equipos pendientes por liquidación de pago comercial.",
      count: creditPrintersCount,
      href: "/printers?status=a_credito",
      tone: "sky",
    });
  }
  if (unlinkedBillablePrintersCount > 0) {
    alerts.push({
      id: "unlinked-printers",
      title: `${unlinkedBillablePrintersCount} ${unlinkedBillablePrintersCount === 1 ? "equipo operativo sin orden" : "equipos operativos sin orden"}`,
      description: "Impresoras asignadas, en consignación o enajenadas sin factura comercial vinculada.",
      count: unlinkedBillablePrintersCount,
      href: "/printers?facturaCobro=SIN_FACTURA",
      tone: "amber",
    });
  }

  return {
    kpis: {
      totalPendingBalance,
      pendingInvoicesCount: pendingInvoices.length,
      debtorCompaniesCount: debtors.length,
      unpricedPendingCount,
      missingNumberPendingCount,
      collectedThisMonth,
      collectedPreviousMonth,
      collectedMonthDeltaPct,
      paymentsThisMonthCount,
      currentMonthLabel,
      toInvoiceCount,
      overdue30Count,
      creditPrintersCount,
      consignmentPrintersCount,
      unlinkedBillablePrintersCount,
    },
    pendingInvoices,
    debtors,
    statusBreakdown: Array.from(breakdownMap.values()),
    monthlyCollections,
    paymentMethodBreakdown,
    paymentMethodPeriodLabel: useCurrentMonthMethods
      ? "Este mes"
      : "Histórico acumulado",
    recentPayments,
    alerts,
    allInvoices: invoices,
    loadWarnings,
  };
}

export async function loadFinanceDashboardData(options: {
  branches: BranchResponse[];
  companies: CompanyResponse[];
}): Promise<FinanceDashboardSnapshot> {
  const [invoicesRes, paymentsRes, printersRes] = await Promise.all([
    settled(fetchCommercialInvoices()),
    settled(fetchCommercialPayments()),
    settled(fetchPrinters()),
  ]);

  const loadWarnings: string[] = [];
  if (!invoicesRes.ok) {
    loadWarnings.push("No se pudieron cargar las órdenes comerciales.");
  }
  if (!paymentsRes.ok) {
    loadWarnings.push("No se pudieron cargar los pagos comerciales.");
  }
  if (!printersRes.ok) {
    loadWarnings.push("No se pudieron cargar las impresoras.");
  }

  if (!invoicesRes.ok && !paymentsRes.ok && !printersRes.ok) {
    throw new Error("No se pudieron cargar los datos de cobranza.");
  }

  return buildFinanceDashboardMetrics({
    invoices: invoicesRes.ok ? invoicesRes.value : [],
    payments: paymentsRes.ok ? paymentsRes.value : [],
    printers: printersRes.ok ? printersRes.value : [],
    branches: options.branches,
    companies: options.companies,
    loadWarnings,
  });
}
