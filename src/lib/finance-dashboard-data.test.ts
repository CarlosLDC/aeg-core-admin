import { describe, expect, it } from "vitest";
import { buildFinanceDashboardMetrics } from "@/lib/finance-dashboard-data";
import type { BranchResponse } from "@/types/branch";
import type { CommercialInvoiceResponse } from "@/types/commercial-invoice";
import type { CommercialPaymentResponse } from "@/types/commercial-payment";
import type { CompanyResponse } from "@/types/company";
import type { PrinterResponse } from "@/types/printer";

const NOW = new Date("2026-11-28T12:00:00Z");

const companies: CompanyResponse[] = [
  {
    id: 1,
    businessName: "Distribuidora Alfa C.A.",
    rif: "J-11111111-1",
    contributorType: "ordinario",
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: 2,
    businessName: "Comercial Beta S.A.",
    rif: "J-22222222-2",
    contributorType: "especial",
    createdAt: "2026-01-01T00:00:00Z",
  },
];

const branches: BranchResponse[] = [
  {
    id: 10,
    companyId: 1,
    city: "Caracas",
    state: "Distrito Capital",
    address: "Av. Principal",
    phone: "0414-1234567",
    email: "cobranza@alfa.com",
    contactPersonName: "María Pérez",
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: 20,
    companyId: 2,
    city: "Valencia",
    state: "Carabobo",
    address: "Calle 2",
    phone: "0412-7654321",
    email: "",
    contactPersonName: "Carlos Ruiz",
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: 21,
    companyId: 2,
    city: "Maracay",
    state: "Aragua",
    address: "Calle 3",
    phone: "",
    email: "",
    contactPersonName: undefined,
    createdAt: "2026-01-01T00:00:00Z",
  },
];

const invoices: CommercialInvoiceResponse[] = [
  {
    id: 101,
    numeroFactura: "FAC-101",
    empresaId: 1,
    empresaNombre: "Distribuidora Alfa C.A.",
    empresaRif: "J-11111111-1",
    clienteComercialId: null,
    clienteComercialNombre: "Distribuidora Alfa C.A.",
    modalidad: "VENTA",
    estadoCobro: "PAGO_PARCIAL",
    montoTotal: 1000,
    remainingBalance: 400,
    createdAt: "2026-10-15T12:00:00Z", // 44 días
    paymentCount: 1,
    paidAmountTotal: 600,
    printerCount: 2,
  },
  {
    id: 102,
    numeroFactura: null,
    empresaId: 1,
    empresaNombre: "Distribuidora Alfa C.A.",
    empresaRif: "J-11111111-1",
    clienteComercialId: null,
    clienteComercialNombre: "Distribuidora Alfa C.A.",
    modalidad: "VENTA",
    estadoCobro: "PENDIENTE_PAGO",
    montoTotal: 500,
    remainingBalance: 500,
    createdAt: "2026-11-18T12:00:00Z", // 10 días
    paymentCount: 0,
    paidAmountTotal: 0,
    printerCount: 1,
  },
  {
    id: 103,
    numeroFactura: "FAC-103",
    empresaId: 2,
    empresaNombre: "Comercial Beta S.A.",
    empresaRif: "J-22222222-2",
    clienteComercialId: null,
    clienteComercialNombre: "Comercial Beta S.A.",
    modalidad: "CONSIGNACION",
    estadoCobro: "POR_FACTURAR",
    montoTotal: null,
    remainingBalance: null,
    createdAt: "2026-11-26T12:00:00Z", // 2 días
    paymentCount: 0,
    paidAmountTotal: 0,
    printerCount: 3,
  },
  {
    id: 104,
    numeroFactura: "FAC-104",
    empresaId: 2,
    empresaNombre: "Comercial Beta S.A.",
    empresaRif: "J-22222222-2",
    clienteComercialId: null,
    clienteComercialNombre: "Comercial Beta S.A.",
    modalidad: "VENTA",
    estadoCobro: "PAGADO",
    montoTotal: 800,
    remainingBalance: 0,
    createdAt: "2026-10-01T12:00:00Z",
    paymentCount: 1,
    paidAmountTotal: 800,
    printerCount: 2,
  },
];

const payments: CommercialPaymentResponse[] = [
  {
    id: 1,
    facturaComercialId: 101,
    numeroFactura: "FAC-101",
    empresaId: 1,
    clienteComercialId: null,
    clienteComercialNombre: "Distribuidora Alfa C.A.",
    metodoBanco: "ZELLE",
    referencia: "Z-001",
    monto: 600,
    cuentaDestino: "pagos@aeg.com",
    fechaPago: "2026-11-10",
    notas: null,
    createdAt: "2026-11-10T10:00:00Z",
  },
  {
    id: 2,
    facturaComercialId: 104,
    numeroFactura: "FAC-104",
    empresaId: 2,
    clienteComercialId: null,
    clienteComercialNombre: "Comercial Beta S.A.",
    metodoBanco: "BNC",
    referencia: "BNC-888",
    monto: 800,
    cuentaDestino: null,
    fechaPago: "2026-10-20",
    notas: null,
    createdAt: "2026-10-20T15:00:00Z",
  },
];

function makePrinter(
  overrides: Partial<PrinterResponse> & { id: number; fiscalSerial: string },
): PrinterResponse {
  return {
    modelId: 1,
    softwareId: null,
    clientId: null,
    distributorId: 1,
    finalSalePrice: null,
    createdAt: "2026-10-15T12:00:00Z",
    status: "asignada",
    paid: false,
    installationDate: null,
    versionFirmware: null,
    macAddress: null,
    header: null,
    trailer: null,
    facturaComercialId: null,
    ...overrides,
  };
}

const printers: PrinterResponse[] = [
  makePrinter({
    id: 501,
    fiscalSerial: "AEG0001",
    status: "a_credito",
    facturaComercialId: 101,
    createdAt: "2026-10-15T12:00:00Z",
  }),
  makePrinter({
    id: 502,
    fiscalSerial: "AEG0002",
    status: "en_consignacion",
    facturaComercialId: 103,
    createdAt: "2026-11-26T12:00:00Z",
  }),
  makePrinter({
    id: 503,
    fiscalSerial: "AEG0003",
    status: "asignada",
    facturaComercialId: null,
    createdAt: "2026-11-20T12:00:00Z",
  }),
];

describe("buildFinanceDashboardMetrics", () => {
  it("computes pending collection queue, debtor summary, monthly metrics and alerts", () => {
    const result = buildFinanceDashboardMetrics({
      invoices,
      payments,
      printers,
      branches,
      companies,
      now: NOW,
    });

    // KPIs
    expect(result.kpis.totalPendingBalance).toBe(900);
    expect(result.kpis.pendingInvoicesCount).toBe(3);
    expect(result.kpis.debtorCompaniesCount).toBe(2);
    expect(result.kpis.unpricedPendingCount).toBe(1);
    expect(result.kpis.missingNumberPendingCount).toBe(1);
    expect(result.kpis.toInvoiceCount).toBe(1);
    expect(result.kpis.overdue30Count).toBe(1);
    expect(result.kpis.collectedThisMonth).toBe(600);
    expect(result.kpis.collectedPreviousMonth).toBe(800);
    expect(result.kpis.collectedMonthDeltaPct).toBe(-25);
    expect(result.kpis.paymentsThisMonthCount).toBe(1);
    expect(result.kpis.creditPrintersCount).toBe(1);
    expect(result.kpis.consignmentPrintersCount).toBe(1);
    expect(result.kpis.unlinkedBillablePrintersCount).toBe(1);

    // Queue priority: PENDIENTE_PAGO (102) -> PAGO_PARCIAL (101) -> POR_FACTURAR (103)
    expect(result.pendingInvoices.map((r) => r.invoice.id)).toEqual([
      102, 101, 103,
    ]);
    expect(result.pendingInvoices[0]?.branchId).toBe(10);
    expect(result.pendingInvoices[0]?.contactSummary).toBe(
      "María Pérez · 0414-1234567",
    );
    expect(result.pendingInvoices[1]?.paidPct).toBe(60);
    expect(result.pendingInvoices[1]?.ageDays).toBe(44);
    expect(result.pendingInvoices[2]?.branchId).toBeNull(); // Company 2 has 2 branches

    // Debtors ranking
    expect(result.debtors[0]?.companyName).toBe("Distribuidora Alfa C.A.");
    expect(result.debtors[0]?.primaryInvoiceId).toBe(102);
    expect(result.debtors[0]?.totalPendingBalance).toBe(900);
    expect(result.debtors[0]?.pendingOrdersCount).toBe(2);
    expect(result.debtors[0]?.oldestAgeDays).toBe(44);
    expect(result.debtors[1]?.companyName).toBe("Comercial Beta S.A.");
    expect(result.debtors[1]?.unpricedOrdersCount).toBe(1);

    // Monthly collections (6 buckets)
    expect(result.monthlyCollections).toHaveLength(6);
    expect(result.monthlyCollections[4]?.amount).toBe(800);
    expect(result.monthlyCollections[5]?.amount).toBe(600);

    // Payment method breakdown uses current month when payments exist this month
    expect(result.paymentMethodPeriodLabel).toBe("Este mes");
    expect(result.paymentMethodBreakdown).toEqual([
      {
        method: "ZELLE",
        label: "Zelle",
        amount: 600,
        count: 1,
        sharePct: 100,
      },
    ]);

    // Alerts
    expect(result.alerts.map((a) => a.id)).toEqual([
      "overdue-30",
      "missing-number",
      "missing-amount",
      "credit-printers",
      "unlinked-printers",
    ]);
  });

  it("falls back to historical method breakdown when no payments exist in current month", () => {
    const result = buildFinanceDashboardMetrics({
      invoices: [invoices[3]!],
      payments: [payments[1]!],
      printers: [],
      branches,
      companies,
      now: NOW,
    });

    expect(result.kpis.collectedThisMonth).toBe(0);
    expect(result.kpis.collectedPreviousMonth).toBe(800);
    expect(result.kpis.collectedMonthDeltaPct).toBe(-100);
    expect(result.paymentMethodPeriodLabel).toBe("Histórico acumulado");
    expect(result.paymentMethodBreakdown[0]?.method).toBe("BNC");
    expect(result.alerts).toEqual([]);
  });
});
