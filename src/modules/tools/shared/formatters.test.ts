import { describe, expect, it } from "vitest";
import {
  adaptStatusTerminology,
  canAccessToolsPrinter277FiscalizacionMode,
  countPrintersByStatus,
  filterPrinters,
  filterToolsPrintersByStatus,
  isToolsPrinter277,
  toolsRoleTerminologyKey,
} from "@/modules/tools/shared/formatters";
import type { ToolsPrinter } from "@/modules/tools/shared/types";

const samplePrinter = (overrides: Partial<ToolsPrinter> = {}): ToolsPrinter => ({
  id: 1,
  serial: "ABC1234567",
  macAddress: "AA:BB:CC:DD:EE:FF",
  modelo: "X1",
  marca: "Brand",
  estado: "Enajenada",
  status: "enajenada",
  firmware: "1.0.0",
  ubicacion: "Caracas",
  ciudad: "Caracas",
  rifCliente: "J-123",
  rifName: "Empresa Demo",
  distributorId: null,
  distributorName: "",
  distributorRif: "",
  distributorSummary: null,
  reporteX: "No disponible",
  clientId: 10,
  clientSummary: null,
  ...overrides,
});

describe("tools formatters", () => {
  it("filters printers by serial and client fields", () => {
    const printers = [
      samplePrinter(),
      samplePrinter({ id: 2, serial: "ZZZ9999999", rifName: "Otra" }),
    ];

    expect(filterPrinters(printers, "abc123")).toHaveLength(1);
    expect(filterPrinters(printers, "empresa demo")).toHaveLength(1);
  });

  it("adapts distributor terminology for non-enajenada statuses", () => {
    expect(
      adaptStatusTerminology("Asignada", toolsRoleTerminologyKey("DISTRIBUTOR")),
    ).toBe("No Enajenada");
    expect(
      adaptStatusTerminology("Asignada", toolsRoleTerminologyKey("ADMIN")),
    ).toBe("Asignada");
  });

  it("counts printers by status buckets", () => {
    const counts = countPrintersByStatus([
      { estado: "Enajenada" },
      { estado: "Sin asignar" },
      { estado: "En consignación" },
      { estado: "Asignada" },
    ]);

    expect(counts).toEqual({
      enajenadas: 1,
      sinAsignar: 1,
      enConsignacion: 1,
      noEnajenadas: 1,
    });
  });

  it("filters printers by status bucket", () => {
    const printers = [
      samplePrinter({ status: "enajenada" }),
      samplePrinter({ id: 4, status: "a_credito", estado: "A crédito" }),
      samplePrinter({ id: 2, status: "asignada", estado: "Asignada" }),
      samplePrinter({ id: 3, status: "sin_asignar", estado: "Sin asignar" }),
    ];

    expect(filterToolsPrintersByStatus(printers, "enajenada")).toHaveLength(2);
    expect(filterToolsPrintersByStatus(printers, "no_enajenada")).toHaveLength(1);
    expect(filterToolsPrintersByStatus(printers, "sin_asignar")).toHaveLength(1);
  });

  it("matches only printer 277 for special fiscalizacion commands", () => {
    expect(isToolsPrinter277("GRA0000277")).toBe(true);
    expect(isToolsPrinter277(" gra0000277 ")).toBe(true);
    expect(isToolsPrinter277("0000277")).toBe(true);
    expect(isToolsPrinter277("277")).toBe(true);
    expect(isToolsPrinter277("GRA0000148")).toBe(true);
    expect(isToolsPrinter277(" gra0000148 ")).toBe(true);
    expect(isToolsPrinter277("0000148")).toBe(true);
    expect(isToolsPrinter277("148")).toBe(true);
    expect(isToolsPrinter277("GRA0000017")).toBe(false);
    expect(isToolsPrinter277("GRA0001277")).toBe(false);
    expect(isToolsPrinter277("GRA0002770")).toBe(false);
    expect(isToolsPrinter277("GRA0001148")).toBe(false);
    expect(isToolsPrinter277("GRA0001480")).toBe(false);
    expect(isToolsPrinter277("")).toBe(false);
    expect(isToolsPrinter277(null)).toBe(false);
  });

  it("allows only admin or the owning distributor to access printer 277 fiscalizacion commands", () => {
    const printer277 = samplePrinter({ serial: "GRA0000277", distributorId: 42 });
    const printer148 = samplePrinter({ serial: "GRA0000148", distributorId: 42 });
    const otherPrinter = samplePrinter({ serial: "GRA0000017", distributorId: 42 });

    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "ADMIN", distributorId: null },
        printer148,
      ),
    ).toBe(true);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "DISTRIBUTOR", distributorId: 42 },
        printer148,
      ),
    ).toBe(true);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "TECHNICIAN", distributorId: null },
        printer148,
      ),
    ).toBe(false);

    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "ADMIN", distributorId: null },
        printer277,
      ),
    ).toBe(true);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "DISTRIBUTOR", distributorId: 42 },
        printer277,
      ),
    ).toBe(true);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "DISTRIBUTOR", distributorId: 99 },
        printer277,
      ),
    ).toBe(false);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "DISTRIBUTOR", distributorId: null },
        printer277,
      ),
    ).toBe(false);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "TECHNICIAN", distributorId: null },
        printer277,
      ),
    ).toBe(false);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "SERVICE_CENTER", distributorId: null },
        printer277,
      ),
    ).toBe(false);
    expect(
      canAccessToolsPrinter277FiscalizacionMode(
        { role: "ADMIN", distributorId: null },
        otherPrinter,
      ),
    ).toBe(false);
    expect(canAccessToolsPrinter277FiscalizacionMode(null, printer277)).toBe(false);
  });
});
