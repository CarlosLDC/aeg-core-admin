import { describe, expect, it } from "vitest";
import {
  emptyPrinterForm,
  printerToAssignmentRequest,
  printerToFormValues,
  toPrinterEditRequest,
} from "@/lib/printer-form";
import type { PrinterResponse } from "@/types/printer";

const assignedPrinter: PrinterResponse = {
  id: 1,
  modelId: 10,
  softwareId: 20,
  clientId: 30,
  distributorId: 40,
  fiscalSerial: "ABC1234567",
  finalSalePrice: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  creationBatchId: null,
  status: "asignada",
  paid: false,
  installationDate: "2026-02-01T12:00:00.000Z",
  versionFirmware: "1.0.0",
  macAddress: "AA:BB:CC:DD:EE:FF",
  header: null,
  trailer: null,
};

describe("printerToAssignmentRequest", () => {
  it("uses en_consignacion when assigning unpaid printers", () => {
    const body = printerToAssignmentRequest(assignedPrinter, 99, false);
    expect(body.status).toBe("en_consignacion");
    expect(body.distributorId).toBe(99);
    expect(body.paid).toBe(false);
  });

  it("uses asignada when assigning paid printers", () => {
    const body = printerToAssignmentRequest(
      { ...assignedPrinter, paid: true },
      99,
      true,
    );
    expect(body.status).toBe("asignada");
    expect(body.facturaComercialId).toBeUndefined();
  });

  it("includes assignment payments when provided", () => {
    const body = printerToAssignmentRequest(assignedPrinter, 99, false, [
      {
        metodoBanco: "BNC",
        referencia: "REF-1",
        monto: 10,
        cuentaDestino: null,
        fechaPago: "2026-11-27",
        notas: null,
      },
    ]);
    expect(body.status).toBe("en_consignacion");
    expect(body.assignmentPayments).toEqual([
      expect.objectContaining({ metodoBanco: "BNC", monto: 10 }),
    ]);
    expect(body.facturaComercialId).toBeUndefined();
  });
});

describe("printerToFormValues", () => {
  it("ignores undefined defaults so edit forms keep existing assignments", () => {
    const values = printerToFormValues(assignedPrinter, {
      distributorId: undefined,
    });

    expect(values.distributorId).toBe("40");
    expect(values.clientId).toBe("30");
    expect(values.softwareId).toBe("20");
  });
});

describe("toPrinterEditRequest", () => {
  it("preserves software when the assignment field is left empty on edit", () => {
    const values = {
      ...printerToFormValues(assignedPrinter),
      distributorId: "",
      clientId: "",
      softwareId: "",
      paid: true,
      installationDate: "",
    };

    const body = toPrinterEditRequest(values, assignedPrinter);
    expect(typeof body).not.toBe("string");
    if (typeof body === "string") return;

    expect(body.paid).toBe(true);
    expect(body.distributorId).toBeNull();
    expect(body.clientId).toBeNull();
    expect(body.softwareId).toBe(20);
    expect(body.installationDate).toBe(assignedPrinter.installationDate);
  });

  it("clears client when the form sends an empty client selection", () => {
    const values = {
      ...printerToFormValues(assignedPrinter),
      clientId: "",
    };

    const body = toPrinterEditRequest(values, assignedPrinter);
    expect(typeof body).not.toBe("string");
    if (typeof body === "string") return;

    expect(body.clientId).toBeNull();
    expect(body.distributorId).toBe(40);
  });

  it("clears assignments when status changes to sin_asignar", () => {
    const values = {
      ...printerToFormValues(assignedPrinter),
      status: "sin_asignar" as const,
      distributorId: "",
      clientId: "",
    };

    const body = toPrinterEditRequest(values, assignedPrinter);
    expect(typeof body).not.toBe("string");
    if (typeof body === "string") return;

    expect(body.distributorId).toBeNull();
    expect(body.clientId).toBeNull();
  });

  it("uses explicit assignment changes from the form", () => {
    const values = {
      ...emptyPrinterForm(printerToFormValues(assignedPrinter)),
      distributorId: "99",
      clientId: "88",
      softwareId: "77",
    };

    const body = toPrinterEditRequest(values, assignedPrinter);
    expect(typeof body).not.toBe("string");
    if (typeof body === "string") return;

    expect(body.distributorId).toBe(99);
    expect(body.clientId).toBe(88);
    expect(body.softwareId).toBe(77);
  });

  it("clears installationDate when rolling back an enajenada printer to sin_asignar", () => {
    const enajenadaPrinter: PrinterResponse = {
      ...assignedPrinter,
      status: "enajenada",
      clientId: 30,
      distributorId: 40,
      installationDate: "2026-05-10T10:00:00.000Z",
    };

    const values = {
      ...printerToFormValues(enajenadaPrinter),
      status: "sin_asignar" as const,
      distributorId: "",
      clientId: "",
      installationDate: "",
    };

    const body = toPrinterEditRequest(values, enajenadaPrinter);
    expect(typeof body).not.toBe("string");
    if (typeof body === "string") return;

    expect(body.status).toBe("sin_asignar");
    expect(body.clientId).toBeNull();
    expect(body.distributorId).toBeNull();
    expect(body.installationDate).toBeNull();
  });

  it("clears installationDate when changing status from enajenada to asignada without entering date", () => {
    const enajenadaPrinter: PrinterResponse = {
      ...assignedPrinter,
      status: "enajenada",
      clientId: 30,
      distributorId: 40,
      installationDate: "2026-05-10T10:00:00.000Z",
    };

    const values = {
      ...printerToFormValues(enajenadaPrinter),
      status: "asignada" as const,
      paid: true,
      clientId: "",
      installationDate: "",
    };

    const body = toPrinterEditRequest(values, enajenadaPrinter);
    expect(typeof body).not.toBe("string");
    if (typeof body === "string") return;

    expect(body.status).toBe("asignada");
    expect(body.paid).toBe(true);
    expect(body.clientId).toBeNull();
    expect(body.distributorId).toBe(40);
    expect(body.installationDate).toBeNull();
  });

  it("derives paid from status (en_consignacion -> false, asignada -> true)", () => {
    const consignmentValues = {
      ...printerToFormValues(assignedPrinter),
      status: "en_consignacion" as const,
    };
    const consignmentBody = toPrinterEditRequest(consignmentValues, assignedPrinter);
    expect(typeof consignmentBody).not.toBe("string");
    if (typeof consignmentBody === "string") return;
    expect(consignmentBody.status).toBe("en_consignacion");
    expect(consignmentBody.paid).toBe(false);

    const assignedValues = {
      ...printerToFormValues({ ...assignedPrinter, status: "en_consignacion", paid: false }),
      status: "asignada" as const,
    };
    const assignedBody = toPrinterEditRequest(assignedValues, assignedPrinter);
    expect(typeof assignedBody).not.toBe("string");
    if (typeof assignedBody === "string") return;
    expect(assignedBody.status).toBe("asignada");
    expect(assignedBody.paid).toBe(true);
  });

  it("maps and preserves boxId between printer form and request", () => {
    const boxedPrinter: PrinterResponse = {
      ...assignedPrinter,
      boxId: 12,
      boxNumber: 12,
    };

    const formValues = printerToFormValues(boxedPrinter);
    expect(formValues.boxId).toBe("12");

    const updatedBody = toPrinterEditRequest(
      { ...formValues, boxId: "45" },
      boxedPrinter,
    );
    expect(typeof updatedBody).not.toBe("string");
    if (typeof updatedBody === "string") return;
    expect(updatedBody.boxId).toBe(45);

    const clearedBody = toPrinterEditRequest(
      { ...formValues, boxId: "" },
      boxedPrinter,
    );
    expect(typeof clearedBody).not.toBe("string");
    if (typeof clearedBody === "string") return;
    expect(clearedBody.boxId).toBeNull();
  });

  it("picks AEG-R1 as default printer model id when present", async () => {
    const { defaultPrinterModelId } = await import("@/lib/printer-form");
    expect(
      defaultPrinterModelId([
        { id: 1, label: "OTHER-1" },
        { id: 7, label: "AEG-R1" },
      ]),
    ).toBe("7");
    expect(
      defaultPrinterModelId([
        { id: 1, label: "OTHER-1" },
        { id: 9, label: "aeg-r1 (fiscal)" },
      ]),
    ).toBe("9");
    expect(defaultPrinterModelId([{ id: 1, label: "OTHER-1" }])).toBe("");
  });
});
