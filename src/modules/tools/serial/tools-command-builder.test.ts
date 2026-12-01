import { describe, expect, it } from "vitest";
import {
  buildBrokerStatusPayload,
  buildClockReadPayload,
  buildFirmwareStatusPayload,
  buildFiscalizacionModePayload,
  buildFiscalizarRemotoPayload,
  buildFooterWritePayload,
  buildHeaderWritePayload,
  buildRebootPrinterPayload,
  buildReportXPayload,
  buildReprintPayload,
  buildStatusPayload,
  buildTaxModeReadPayload,
  buildTaxModeWritePayload,
  buildTestGenerateZPayloads,
  buildWifiConnectPayload,
} from "@/modules/tools/serial/tools-command-builder";

describe("tools-command-builder", () => {
  it("builds StaInf status payload", () => {
    expect(JSON.parse(buildStatusPayload())).toEqual({
      cmd: "StaInf",
      data: { status: "StaConexionSinDNF" },
    });
  });

  it("builds wifi connect payload with pass field", () => {
    expect(JSON.parse(buildWifiConnectPayload("MiRed", "secret"))).toEqual({
      cmd: "wifiConf",
      data: { ssid: "MiRed", pass: "secret" },
    });
  });

  it("builds reprint payload with impFis flag", () => {
    expect(JSON.parse(buildReprintPayload("rFactura", 12, false))).toEqual({
      cmd: "reimRep",
      data: { tipoRe: "rFactura", nroReg: [12], impFis: 0 },
    });
  });

  it("builds report X payload with impFis flag", () => {
    expect(JSON.parse(buildReportXPayload(false))).toEqual({
      cmd: "impRepX",
      data: { impFis: 0 },
    });
    expect(JSON.parse(buildReportXPayload(true))).toEqual({
      cmd: "impRepX",
      data: { impFis: 1 },
    });
  });

  it("builds header write payload with encFacFijo array", () => {
    const payload = JSON.parse(buildHeaderWritePayload("LINEA 1\nLINEA 2"));
    expect(payload.cmd).toBe("wFileSPIFF");
    expect(payload.data.contenido.encFacFijo).toEqual(["LINEA 1", "LINEA 2"]);
  });

  it("builds footer write payload as line array", () => {
    const payload = JSON.parse(buildFooterWritePayload("PIE 1\nPIE 2"));
    expect(payload.cmd).toBe("pieTiF");
    expect(payload.data).toEqual(["PIE 1", "PIE 2"]);
  });

  it("builds broker status and firmware status payloads", () => {
    expect(JSON.parse(buildBrokerStatusPayload())).toEqual({
      cmd: "StaInf",
      data: { status: "EstCredMqtt1" },
    });
    expect(JSON.parse(buildFirmwareStatusPayload())).toEqual({
      cmd: "statFirmSinDNF",
      data: 0,
    });
  });

  it("builds ptrFiscalizarRemoto payload with default Access and NroMemFis", () => {
    expect(
      JSON.parse(
        buildFiscalizarRemotoPayload({
          nroRegistro: "gra0000017",
          precintoNro: "G1B0033",
          precintoColor: "Azul",
        }),
      ),
    ).toEqual({
      cmd: "ptrFiscalizarRemoto",
      data: {
        nroRegistro: "GRA0000017",
        PrecintoNro: "G1B0033",
        PrecintoColor: "Azul",
        NroMemFis: 1,
        Access: "AA ",
      },
    });
  });

  it("builds reboot printer payload with resetMF and 5555", () => {
    expect(JSON.parse(buildRebootPrinterPayload())).toEqual({
      cmd: "resetMF",
      data: 5555,
    });
  });

  it("builds test generate Z payload with genImpRepZ and 1", () => {
    const payloads = buildTestGenerateZPayloads();
    expect(payloads).toHaveLength(1);
    expect(JSON.parse(payloads[0])).toEqual({
      cmd: "genImpRepZ",
      data: 1,
    });
  });

  it("builds StaInf verFecHor clock read payload", () => {
    expect(JSON.parse(buildClockReadPayload())).toEqual({
      cmd: "StaInf",
      data: { status: "verFecHor" },
    });
  });

  it("builds StaInf siFiscaliza and noFiscaliza payloads", () => {
    expect(JSON.parse(buildFiscalizacionModePayload(true))).toEqual({
      cmd: "StaInf",
      data: { status: "siFiscaliza" },
    });
    expect(JSON.parse(buildFiscalizacionModePayload(false))).toEqual({
      cmd: "StaInf",
      data: { status: "noFiscaliza" },
    });
  });

  it("builds tax mode read and SetImpInc write payloads", () => {
    expect(JSON.parse(buildTaxModeReadPayload())).toEqual({
      cmd: "StaInf",
      data: { status: "tasaImpIncluido" },
    });
    expect(JSON.parse(buildTaxModeWritePayload(true))).toEqual({
      cmd: "SetImpInc",
      data: 1,
    });
    expect(JSON.parse(buildTaxModeWritePayload(false))).toEqual({
      cmd: "SetImpInc",
      data: 0,
    });
  });
});
