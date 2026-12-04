import { describe, expect, it } from "vitest";
import {
  commercialInvoiceToFormValues,
  emptyCommercialInvoiceForm,
  formatCommercialInvoiceTitle,
  getCommercialInvoiceMissingFields,
  isCommercialInvoiceCompleted,
  toCommercialInvoiceRequest,
} from "./commercial-invoice-form";

describe("commercial-invoice-form", () => {
  it("formats invoice title with invoice number or id fallback", () => {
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
    ).toBe("Sin número");
  });

  it("maps form values with required and optional fields", () => {
    const empty = emptyCommercialInvoiceForm();
    expect(empty.modalidad).toBe("VENTA");
    expect(empty.estadoCobro).toBe("PAGADO");
    expect(empty.montoTotal).toBe("");

    const req = toCommercialInvoiceRequest({
      numeroFactura: "  FAC-2026-01 ",
      empresaId: " 5 ",
      modalidad: "CONSIGNACION",
      estadoCobro: "PAGO_PARCIAL",
      montoTotal: "900.5",
      facturacionAutomatica: false,
      montoMinimo: "",
    });

    expect(req).toEqual({
      numeroFactura: "FAC-2026-01",
      empresaId: 5,
      modalidad: "CONSIGNACION",
      estadoCobro: "PAGO_PARCIAL",
      montoTotal: 900.5,
    });

    const reqNoAmount = toCommercialInvoiceRequest({
      numeroFactura: "FAC-2026-02",
      empresaId: "5",
      modalidad: "VENTA",
      estadoCobro: "PAGADO",
      montoTotal: "  ",
      facturacionAutomatica: false,
      montoMinimo: "",
    });
    expect(reqNoAmount).toEqual({
      numeroFactura: "FAC-2026-02",
      empresaId: 5,
      modalidad: "VENTA",
      estadoCobro: "PAGADO",
      montoTotal: null,
    });
  });

  it("allows an order without number and validates empresa and amount", () => {
    expect(
      toCommercialInvoiceRequest({
        numeroFactura: "",
        empresaId: "5",
        modalidad: "VENTA",
        estadoCobro: "PAGADO",
        montoTotal: "",
        facturacionAutomatica: false,
        montoMinimo: "",
      }),
    ).toMatchObject({
      numeroFactura: null,
      empresaId: 5,
      montoTotal: null,
    });

    expect(
      toCommercialInvoiceRequest({
        numeroFactura: "FAC-001",
        empresaId: "",
        modalidad: "VENTA",
        estadoCobro: "PAGADO",
        montoTotal: "",
        facturacionAutomatica: false,
        montoMinimo: "",
      }),
    ).toMatch(/empresa es obligatoria/i);

    expect(
      toCommercialInvoiceRequest({
        numeroFactura: "FAC-001",
        empresaId: "5",
        modalidad: "VENTA",
        estadoCobro: "PAGADO",
        montoTotal: "-10",
        facturacionAutomatica: false,
        montoMinimo: "",
      }),
    ).toMatch(/monto total debe ser/i);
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
    });

    expect(values).toEqual({
      numeroFactura: "FAC-12",
      empresaId: "5",
      modalidad: "PRESTAMO",
      estadoCobro: "PENDIENTE_PAGO",
      montoTotal: "1200",
      facturacionAutomatica: true,
      montoMinimo: "250",
    });
  });

  it("derives completion status and identifies missing fields", () => {
    expect(
      isCommercialInvoiceCompleted({
        completada: false,
        numeroFactura: "FAC-001",
        montoTotal: 100,
        empresaId: 1,
      }),
    ).toBe(false);

    expect(
      isCommercialInvoiceCompleted({
        numeroFactura: "FAC-001",
        montoTotal: 0,
        empresaId: 1,
      }),
    ).toBe(true);

    expect(
      isCommercialInvoiceCompleted({
        numeroFactura: null,
        montoTotal: 500,
        empresaId: 1,
      }),
    ).toBe(false);

    expect(
      getCommercialInvoiceMissingFields({
        numeroFactura: " ",
        montoTotal: null,
        empresaId: 5,
      }),
    ).toEqual({
      missingNumeroFactura: true,
      missingMontoTotal: true,
      missingEmpresa: false,
    });

    expect(
      isCommercialInvoiceCompleted({
        facturacionAutomatica: true,
        numeroFactura: null,
        montoTotal: 500,
        empresaId: 1,
        completada: false,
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
