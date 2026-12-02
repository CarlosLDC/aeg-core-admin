import { describe, expect, it, vi } from "vitest";
import {
  DISPOSITION_WIZARD_STEPS,
  probeDispositionPrinterConnection,
  resolveDispositionInitialStep,
  resolveDispositionPreviousStep,
  resolveDispositionStepSubtitle,
  resolveDispositionSubmitLabel,
} from "@/lib/printer-disposition-wizard";

describe("printer-disposition-wizard", () => {
  it("defines the 3 steps in the expected order", () => {
    expect(DISPOSITION_WIZARD_STEPS).toEqual([
      { step: 1, label: "Cliente" },
      { step: 2, label: "Factura" },
      { step: 3, label: "Encabezado y pie" },
    ]);
  });

  it("starts on step 2 only when reconfiguring with an assigned client", () => {
    expect(resolveDispositionInitialStep({ clientId: null }, false)).toBe(1);
    expect(resolveDispositionInitialStep({ clientId: 12 }, false)).toBe(1);
    expect(resolveDispositionInitialStep({ clientId: null }, true)).toBe(1);
    expect(resolveDispositionInitialStep({ clientId: 12 }, true)).toBe(2);
  });

  it("navigates backwards through steps 3 -> 2 -> 1 -> null", () => {
    expect(resolveDispositionPreviousStep(3)).toBe(2);
    expect(resolveDispositionPreviousStep(2)).toBe(1);
    expect(resolveDispositionPreviousStep(1)).toBeNull();
  });

  it("returns contextual subtitles for initial and reconfigure flows", () => {
    expect(resolveDispositionStepSubtitle(1, false)).toContain("Selecciona el cliente");
    expect(resolveDispositionStepSubtitle(1, true)).toContain("Confirma el cliente");
    expect(resolveDispositionStepSubtitle(2, false)).toContain("Ingresa el número de factura");
    expect(resolveDispositionStepSubtitle(2, true)).toContain("Confirma o actualiza el número de factura");
    expect(resolveDispositionStepSubtitle(3, false)).toContain("encabezado y pie de ticket de la enajenación");
    expect(resolveDispositionStepSubtitle(3, true)).toContain("antes de guardar");
  });

  it("computes submit button labels across steps and modes", () => {
    for (const step of [1, 2] as const) {
      expect(
        resolveDispositionSubmitLabel({
          step,
          isReconfiguringTicket: false,
        }),
      ).toBe("Siguiente");
      expect(
        resolveDispositionSubmitLabel({
          step,
          isReconfiguringTicket: true,
        }),
      ).toBe("Siguiente");
    }

    expect(
      resolveDispositionSubmitLabel({
        step: 3,
        isReconfiguringTicket: false,
      }),
    ).toBe("Confirmar enajenación");
    expect(
      resolveDispositionSubmitLabel({
        step: 3,
        isReconfiguringTicket: true,
      }),
    ).toBe("Guardar cambios");
  });

  it("probes printer connectivity after disposition", async () => {
    const fetchStatus = vi.fn();

    await expect(
      probeDispositionPrinterConnection(
        { id: 1, macAddress: null },
        fetchStatus,
      ),
    ).resolves.toBe("disconnected");
    expect(fetchStatus).not.toHaveBeenCalled();

    fetchStatus.mockResolvedValueOnce({
      success: true,
      seniatStatus: "EN LINEA",
      additionalInfo: { ipAddress: "192.168.1.50", wifiNetwork: "AEG" },
    });
    await expect(
      probeDispositionPrinterConnection(
        { id: 2, macAddress: "AA:BB:CC:DD:EE:FF" },
        fetchStatus,
      ),
    ).resolves.toBe("connected");

    fetchStatus.mockResolvedValueOnce({
      success: false,
      seniatStatus: null,
      additionalInfo: null,
    });
    await expect(
      probeDispositionPrinterConnection(
        { id: 3, macAddress: "AA:BB:CC:DD:EE:FF" },
        fetchStatus,
      ),
    ).resolves.toBe("disconnected");

    fetchStatus.mockRejectedValueOnce(new Error("timeout"));
    await expect(
      probeDispositionPrinterConnection(
        { id: 4, macAddress: "AA:BB:CC:DD:EE:FF" },
        fetchStatus,
      ),
    ).resolves.toBe("disconnected");
  });
});
