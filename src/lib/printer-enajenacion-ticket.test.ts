import { describe, expect, it } from "vitest";
import {
  canStopPrinterEnajenacion,
  formatPrinterTicketSectionJson,
  hasPrinterTicketConfig,
  isPrinterPendingMqttEnajenacion,
  resolveStopEnajenacionTargetStatusLabel,
} from "@/lib/printer-enajenacion-ticket";
import type { PrinterResponse } from "@/types/printer";

function printer(partial: Partial<PrinterResponse>): PrinterResponse {
  return {
    id: 1,
    modelId: 1,
    softwareId: null,
    clientId: null,
    fiscalSerial: "GRA0000001",
    finalSalePrice: null,
    createdAt: "2026-01-01T00:00:00Z",
    distributorId: 1,
    creationBatchId: null,
    status: "sin_asignar",
    paid: true,
    installationDate: null,
    versionFirmware: null,
    macAddress: null,
    header: null,
    trailer: null,
    ...partial,
  };
}

describe("printer-enajenacion-ticket", () => {
  it("detects saved ticket configuration", () => {
    expect(hasPrinterTicketConfig(printer({ header: { lines: ["LINEA"] } }))).toBe(
      true,
    );
    expect(hasPrinterTicketConfig(printer({ header: { lines: [] } }))).toBe(
      false,
    );
    // Listado liviano: sin header, pero con el flag del backend.
    expect(
      hasPrinterTicketConfig(printer({ header: null, hasTicketConfig: true })),
    ).toBe(true);
    expect(
      hasPrinterTicketConfig(printer({ header: null, hasTicketConfig: false })),
    ).toBe(false);
  });

  it("flags printers waiting for Remoto enajenacion", () => {
    expect(
      isPrinterPendingMqttEnajenacion(
        printer({
          status: "asignada",
          clientId: 10,
          header: { lines: ["ENCABEZADO"] },
        }),
      ),
    ).toBe(true);

    expect(
      isPrinterPendingMqttEnajenacion(
        printer({
          status: "enajenada",
          clientId: 10,
          header: { lines: ["ENCABEZADO"] },
        }),
      ),
    ).toBe(false);
  });

  it("formats ticket JSON for preview", () => {
    expect(formatPrinterTicketSectionJson({ lines: ["A", "B"] })).toBe(
      '{\n  "lines": [\n    "A",\n    "B"\n  ]\n}',
    );
  });

  it("evaluates stop enajenacion eligibility by status and role", () => {
    const pendingPrinter = printer({
      status: "asignada",
      clientId: 10,
      hasTicketConfig: true,
    });
    expect(
      canStopPrinterEnajenacion(pendingPrinter, {
        canDispose: true,
        isAdminOrSupport: false,
      }),
    ).toBe(true);
    expect(
      canStopPrinterEnajenacion(pendingPrinter, {
        canDispose: false,
        isAdminOrSupport: false,
      }),
    ).toBe(false);

    const plainAssigned = printer({
      status: "asignada",
      clientId: null,
      hasTicketConfig: false,
    });
    expect(
      canStopPrinterEnajenacion(plainAssigned, {
        canDispose: true,
        isAdminOrSupport: true,
      }),
    ).toBe(false);

    const disposedPrinter = printer({
      status: "enajenada",
      clientId: 10,
      hasTicketConfig: true,
    });
    expect(
      canStopPrinterEnajenacion(disposedPrinter, {
        canDispose: true,
        isAdminOrSupport: true,
      }),
    ).toBe(true);
    expect(
      canStopPrinterEnajenacion(disposedPrinter, {
        canDispose: true,
        isAdminOrSupport: false,
      }),
    ).toBe(false);
  });

  it("resolves target status label when stopping enajenacion", () => {
    expect(
      resolveStopEnajenacionTargetStatusLabel(
        printer({ status: "asignada", paid: true }),
      ),
    ).toBe("Asignada");
    expect(
      resolveStopEnajenacionTargetStatusLabel(
        printer({ status: "enajenada", paid: true }),
      ),
    ).toBe("Asignada");
    expect(
      resolveStopEnajenacionTargetStatusLabel(
        printer({
          status: "en_consignacion",
          paid: false,
          facturaComercialEstadoCobro: "POR_FACTURAR",
        }),
      ),
    ).toBe("En consignación");
    expect(
      resolveStopEnajenacionTargetStatusLabel(
        printer({
          status: "a_credito",
          paid: false,
          facturaComercialEstadoCobro: "PAGADO",
        }),
      ),
    ).toBe("Asignada");
  });
});
