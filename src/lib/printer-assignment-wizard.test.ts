import { describe, expect, it } from "vitest";
import {
  createInlinePaymentDraft,
  getAssignmentWizardSteps,
  resolveAssignmentStepSubtitle,
  resolveAssignmentSubmitLabel,
  resolveResultingStatusForNewOrder,
  toAssignmentPaymentPayloads,
} from "./printer-assignment-wizard";

describe("printer-assignment-wizard", () => {
  it("builds 3 steps with receipts subsection or 2 steps when omitted", () => {
    expect(getAssignmentWizardSteps(true)).toEqual([
      { step: 1, label: "Distribuidora" },
      { step: 2, label: "Orden y condición" },
      { step: 3, label: "Comprobantes" },
    ]);
    expect(getAssignmentWizardSteps(false)).toEqual([
      { step: 1, label: "Distribuidora" },
      { step: 2, label: "Orden y condición" },
    ]);
    expect(resolveAssignmentSubmitLabel(1, 3, 1)).toBe("Siguiente");
    expect(resolveAssignmentSubmitLabel(2, 3, 1)).toBe("Siguiente");
    expect(resolveAssignmentSubmitLabel(3, 3, 1)).toBe("Asignar impresora");
    expect(resolveAssignmentSubmitLabel(2, 2, 6)).toBe("Asignar 6 impresoras");
    expect(resolveAssignmentStepSubtitle(1, 4)).toContain("4 impresoras");
  });

  it("maps non-100%-paid conditions strictly to en_consignacion", () => {
    expect(resolveResultingStatusForNewOrder("PAID")).toBe("asignada");
    expect(resolveResultingStatusForNewOrder("PENDING")).toBe("en_consignacion");
    expect(resolveResultingStatusForNewOrder("CONSIGNMENT")).toBe(
      "en_consignacion",
    );
  });

  it("validates and serializes inline payment drafts", () => {
    const valid = toAssignmentPaymentPayloads([
      createInlinePaymentDraft({
        metodoBanco: "ZELLE",
        monto: "450.50",
        referencia: "REF-100",
        fechaPago: "2026-12-02",
      }),
    ]);
    expect(Array.isArray(valid)).toBe(true);
    if (Array.isArray(valid)) {
      expect(valid[0]).toMatchObject({
        metodoBanco: "ZELLE",
        monto: 450.5,
        referencia: "REF-100",
        fechaPago: "2026-12-02",
      });
    }

    const invalid = toAssignmentPaymentPayloads([
      createInlinePaymentDraft({ monto: "-10" }),
    ]);
    expect(typeof invalid).toBe("string");
  });
});
