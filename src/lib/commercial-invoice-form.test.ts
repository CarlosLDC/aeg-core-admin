import { describe, expect, it } from "vitest";
import {
  commercialInvoiceToFormValues,
  computeOrderItemsSummary,
  emptyCommercialInvoiceForm,
  estimateMinimumAmountFromUnits,
  formatCommercialInvoiceTitle,
  getCommercialInvoiceMissingFields,
  isCommercialInvoiceCompleted,
  resolveOrderStage,
  toCommercialInvoiceRequest,
} from "./commercial-invoice-form";

describe("commercial-invoice-form", () => {
  it("formats invoice title with invoice number or order id fallback", () => {
    expect(
      formatCommercialInvoiceTitle({
        id: 7,
        numeroFactura: "FAC-001",
      }),
    ).toBe("FAC-001");
    expect(
      formatCommercialInvoiceTitle({
        id: 7,
        numeroFactura: null,
      }),
    ).toBe("Orden #7");
  });

  it("maps form values with defaults, strategy, minimum and inline items", () => {
    const empty = emptyCommercialInvoiceForm();
    expect(empty.modalidad).toBe("VENTA");
    expect(empty.estadoCobro).toBe("PENDIENTE_PAGO");
    expect(empty.facturacionAutomatica).toBe(true);
    expect(empty.estrategiaFacturacion).toBe("FIFO");
    expect(empty.items).toHaveLength(1);

    const req = toCommercialInvoiceRequest(
      {
        numeroFactura: "",
        empresaId: "5",
        modalidad: "VENTA",
        estadoCobro: "PENDIENTE_PAGO",
        montoTotal: "",
        facturacionAutomatica: true,
        montoMinimo: "",
        unidadesMinimas: "2",
        estrategiaFacturacion: "GREEDY",
        notas: "  Entrega parcial  ",
        items: [{ modeloId: "10", cantidad: "4", precioUnitario: "1000" }],
      },
      { includeItems: true },
    );

    expect(req).toEqual({
      numeroFactura: null,
      empresaId: 5,
      modalidad: "VENTA",
      estadoCobro: "PENDIENTE_PAGO",
      montoTotal: 4000,
      montoMinimo: null,
      unidadesMinimas: 2,
      facturacionAutomatica: true,
      estrategiaFacturacion: "GREEDY",
      notas: "Entrega parcial",
      items: [{ modeloId: 10, cantidad: 4, precioUnitario: 1000 }],
    });
  });

  it("validates empresa, amount and minimum units", () => {
    const base = emptyCommercialInvoiceForm();
    expect(toCommercialInvoiceRequest({ ...base, empresaId: "" })).toMatch(
      /empresa es obligatoria/i,
    );
    expect(
      toCommercialInvoiceRequest({ ...base, empresaId: "5", montoTotal: "-10" }),
    ).toMatch(/monto total debe ser/i);
    expect(
      toCommercialInvoiceRequest({
        ...base,
        empresaId: "5",
        unidadesMinimas: "-1",
      }),
    ).toMatch(/unidades mínimas/i);
  });

  it("computes items summary and estimates minimum USD from minimum units", () => {
    const rows = [
      { modeloId: "1", cantidad: "2", precioUnitario: "1000" },
      { modeloId: "2", cantidad: "2", precioUnitario: "500" },
    ];
    expect(computeOrderItemsSummary(rows)).toEqual({
      totalUnits: 4,
      totalAmount: 3000,
      validCount: 2,
    });
    expect(estimateMinimumAmountFromUnits(rows, "2")).toBe(1000);
    expect(estimateMinimumAmountFromUnits(rows, "3")).toBe(2000);
  });

  it("hydrates form values from response", () => {
    const values = commercialInvoiceToFormValues({
      id: 12,
      numeroFactura: "FAC-12",
      empresaId: 5,
      empresaNombre: "Inversiones Demo",
      empresaRif: "J-12345678-9",
      clienteComercialId: null,
      clienteComercialNombre: "Inversiones Demo",
      modalidad: "PRESTAMO",
      estadoCobro: "PENDIENTE_PAGO",
      montoTotal: 1200,
      remainingBalance: 1080,
      createdAt: "2026-11-13T10:00:00Z",
      paymentCount: 1,
      paidAmountTotal: 120,
      printerCount: 2,
      facturacionAutomatica: true,
      montoMinimo: 250,
      unidadesMinimas: 2,
      estrategiaFacturacion: "GREEDY",
      notas: "Acuerdo especial",
    });

    expect(values).toEqual({
      numeroFactura: "FAC-12",
      empresaId: "5",
      modalidad: "PRESTAMO",
      estadoCobro: "PENDIENTE_PAGO",
      montoTotal: "1200",
      facturacionAutomatica: true,
      montoMinimo: "250",
      unidadesMinimas: "2",
      estrategiaFacturacion: "GREEDY",
      notas: "Acuerdo especial",
      items: [],
    });
  });

  it("resolves operational stage cleanly", () => {
    expect(
      resolveOrderStage({
        unidadesTotales: 4,
        unidadesDespachadas: 0,
        montoMinimo: 2000,
        paidAmountTotal: 500,
      }),
    ).toBe("ESPERANDO_PAGO_MINIMO");

    expect(
      resolveOrderStage({
        unidadesTotales: 4,
        unidadesDespachadas: 0,
        montoMinimo: 2000,
        paidAmountTotal: 2000,
        puedeDespachar: true,
      }),
    ).toBe("LISTA_DESPACHO");
  });

  it("derives completion status and identifies missing fields", () => {
    expect(
      isCommercialInvoiceCompleted({
        facturacionAutomatica: true,
        numeroFactura: null,
        montoTotal: 500,
        empresaId: 1,
      }),
    ).toBe(true);

    expect(
      getCommercialInvoiceMissingFields({
        facturacionAutomatica: true,
        numeroFactura: null,
        montoTotal: 500,
        empresaId: 1,
      }).missingNumeroFactura,
    ).toBe(false);
  });
});
