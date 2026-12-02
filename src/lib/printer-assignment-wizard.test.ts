import { describe, expect, it } from "vitest";
import {
  getAssignmentWizardSteps,
  resolveAssignmentStepSubtitle,
  resolveAssignmentSubmitLabel,
} from "@/lib/printer-assignment-wizard";

describe("printer-assignment-wizard", () => {
  it("builds the two distributor and payment status steps", () => {
    expect(getAssignmentWizardSteps()).toEqual([
      { step: 1, label: "Distribuidora" },
      { step: 2, label: "Estado de pago" },
    ]);
    expect(resolveAssignmentStepSubtitle(1)).toContain("distribuidora");
    expect(resolveAssignmentStepSubtitle(2)).toContain("pagada");
    expect(resolveAssignmentSubmitLabel(1)).toBe("Siguiente");
    expect(resolveAssignmentSubmitLabel(2)).toBe("Asignar impresora");
  });
});
