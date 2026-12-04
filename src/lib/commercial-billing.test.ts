import { describe, expect, it } from "vitest";
import {
  billingBalanceUsd,
  billingEmissionMessage,
  billingProgress,
  newEmittedSerials,
} from "./commercial-billing";
import type { EmittedInvoiceResponse } from "@/types/commercial-billing";

function emitted(
  partial: Partial<EmittedInvoiceResponse> & Pick<EmittedInvoiceResponse, "id">,
): EmittedInvoiceResponse {
  return {
    facturaComercialId: 1,
    numeroFactura: null,
    nroControl: null,
    totalUsd: 0,
    tasaBcv: null,
    estado: "emitida",
    fechaEmision: "2026-12-04T00:00:00Z",
    items: [],
    ...partial,
  };
}

describe("commercial billing helpers", () => {
  it("subtracts emitted totals from the paid balance", () => {
    expect(
      billingBalanceUsd(1500, [
        emitted({ id: 1, totalUsd: 500 }),
        emitted({ id: 2, totalUsd: 1000, estado: "anulada" }),
      ]),
    ).toBe(1000);
  });

  it("names only serials from invoices that just appeared", () => {
    const before = [
      emitted({
        id: 1,
        items: [
          {
            id: 1,
            guiaDespachoItemId: 1,
            serialFiscal: "GRA0000001",
            precioUnitario: 500,
          },
        ],
      }),
    ];
    const after = [
      ...before,
      emitted({
        id: 2,
        items: [
          {
            id: 2,
            guiaDespachoItemId: 2,
            serialFiscal: "GRA0000002",
            precioUnitario: 500,
          },
        ],
      }),
    ];
    expect(newEmittedSerials(before, after)).toEqual(["GRA0000002"]);
    expect(billingEmissionMessage(["GRA0000002"])).toBe(
      "Se facturó el serial GRA0000002.",
    );
  });

  it("marks numbering done only when every invoice has both numbers", () => {
    const steps = billingProgress({
      itemCount: 1,
      printerCount: 1,
      paymentCount: 1,
      guideCount: 1,
      emitted: [emitted({ id: 1, numeroFactura: "F-1", nroControl: null })],
    });
    expect(steps.find((step) => step.id === "numerar")?.done).toBe(false);
  });
});
