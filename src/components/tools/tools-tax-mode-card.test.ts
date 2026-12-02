import { describe, expect, it } from "vitest";
import {
  formatTaxRatesSummary,
  parseTaxRateEntries,
} from "@/components/tools/tools-tax-mode-card";

describe("parseTaxRateEntries", () => {
  it("formats standard Venezuelan fiscal printer rates including IGTF", () => {
    expect(parseTaxRateEntries([0, 1600, 800, 3100, 0, 300])).toEqual([
      { code: "E", label: "Exento (E)", percentText: "0%" },
      { code: "G", label: "General (G)", percentText: "16%" },
      { code: "R", label: "Reducido (R)", percentText: "8%" },
      { code: "A", label: "Adicional (A)", percentText: "31%" },
      { code: "IGTF", label: "IGTF", percentText: "3%" },
    ]);
  });

  it("includes percibido when non-zero and skips non-finite values", () => {
    expect(
      parseTaxRateEntries([0, 1600, Number.NaN, 3100, 500, 0]),
    ).toEqual([
      { code: "E", label: "Exento (E)", percentText: "0%" },
      { code: "G", label: "General (G)", percentText: "16%" },
      { code: "A", label: "Adicional (A)", percentText: "31%" },
      { code: "P", label: "Percibido (P)", percentText: "5%" },
    ]);
  });

  it("returns empty array when no rates are present", () => {
    expect(parseTaxRateEntries([])).toEqual([]);
  });
});

describe("formatTaxRatesSummary", () => {
  it("builds a readable summary string", () => {
    expect(formatTaxRatesSummary([0, 1600, 800, 3100, 0, 300])).toBe(
      "E 0% · G 16% · R 8% · A 31% · IGTF 3%",
    );
    expect(formatTaxRatesSummary([])).toBeNull();
  });
});
