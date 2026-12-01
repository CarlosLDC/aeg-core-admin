import { describe, expect, it } from "vitest";
import {
  isBrokerStatusResponse,
  isClockResponse,
  isFiscalizacionModeResponse,
  isHeaderFooterReadResponse,
  isStatusResponse,
  isTaxModeResponse,
  isWifiScanResponse,
  normalizeSeniatStatus,
  parseBrokerStatusResponse,
  parseClockResponse,
  parseFirmwareStatusResponse,
  parseFiscalizacionModeResponse,
  parseFormasPagoResponse,
  parseStatusResponse,
  parseTaxModeResponse,
  parseTaxModeWriteResponse,
  parseWifiConnectResponse,
  parseWifiScanResponse,
} from "@/modules/tools/serial/tools-response-parser";

describe("tools-response-parser", () => {
  it("normalizes SENIAT status", () => {
    expect(normalizeSeniatStatus("EN LINEA")).toBe("EN LINEA");
    expect(normalizeSeniatStatus("sin conexion")).toBe("SIN CONEXION");
  });

  it("parses StaInf status response", () => {
    const result = parseStatusResponse({
      cmd: "StaInf",
      code: 0,
      dataS: JSON.stringify({
        EstatusSeniat: "EN LINEA",
        ConexionWifi: "AP_Test",
        direccionIP: "192.168.1.10",
        NroUltZEmit: 3,
        NroUltZTx: 2,
        DiasSinTx: 0,
      }),
    });
    expect(result.success).toBe(true);
    expect(result.seniatStatus).toBe("EN LINEA");
    expect(result.additionalInfo?.wifiNetwork).toBe("AP_Test");
  });

  it("keeps printer network info when SENIAT is offline", () => {
    const result = parseStatusResponse({
      cmd: "StaInf",
      code: 20,
      dataS: JSON.stringify({
        EstatusSeniat: "SIN CONEXION",
        ConexionWifi: "AP_IoT_HomeP",
        direccionIP: "192.168.68.120",
        NroUltZEmit: 2,
        NroUltZTx: 0,
        DiasSinTx: 1,
      }),
    });
    expect(result.success).toBe(true);
    expect(result.seniatStatus).toBe("SIN CONEXION");
    expect(result.additionalInfo?.ipAddress).toBe("192.168.68.120");
    expect(result.additionalInfo?.wifiNetwork).toBe("AP_IoT_HomeP");
  });

  it("detects wifi scan StaInf responses", () => {
    const item = {
      cmd: "StaInf",
      code: 0,
      dataS: '[{"ssid":"AP","rssi":-55}]',
    };
    expect(isWifiScanResponse(item)).toBe(true);
    expect(isStatusResponse(item)).toBe(false);
    expect(parseWifiScanResponse(item)).toEqual([
      { ssid: "AP", signal: -55 },
    ]);

    const emptyScan = {
      cmd: "StaInf",
      code: 0,
      dataS: "[]",
    };
    expect(isWifiScanResponse(emptyScan)).toBe(true);
    expect(parseWifiScanResponse(emptyScan)).toEqual([]);

    const errorScan = {
      cmd: "StaInf",
      code: -1,
      dataS: "EQUIPO NO CONECTADO",
    };
    expect(isWifiScanResponse(errorScan)).toBe(true);
    expect(parseWifiScanResponse(errorScan)).toEqual([]);

    const directCmdScan = {
      cmd: "getAccPoi",
      code: 0,
      dataS: "[]",
    };
    expect(isWifiScanResponse(directCmdScan)).toBe(true);
  });

  it("parses wifiConf responses on USB and throws on error codes", () => {
    expect(() =>
      parseWifiConnectResponse({ cmd: "wifiConf", code: 0, dataS: undefined }),
    ).not.toThrow();
    expect(() =>
      parseWifiConnectResponse({
        cmd: "wifiConf",
        code: 0,
        dataS: "EQUIPO SI CONECTADO AP",
      }),
    ).not.toThrow();
    expect(() =>
      parseWifiConnectResponse({
        cmd: "wifiConf",
        code: 1,
        dataS: "Credenciales inválidas",
      }),
    ).toThrow("Credenciales inválidas");
  });

  it("parses formas de pago map keys", () => {
    const items = parseFormasPagoResponse({
      cmd: "StaInf",
      code: 0,
      dataS: '{"[1]Efectivo":"Efectivo","[2]Tarjeta":"Tarjeta"}',
    });
    expect(items).toEqual([
      { nro: 1, descripcion: "Efectivo" },
      { nro: 2, descripcion: "Tarjeta" },
    ]);
  });

  it("parses EstCredMqtt1 broker status and extracts MAC from TopicCmd", () => {
    const item = {
      cmd: "StaInf",
      code: 0,
      dataS: JSON.stringify({
        host: "13.51.138.105",
        port: 1883,
        TopicCmd: "/F412FACECEB8/AEG_Fiscal/Integracion/Comando",
        TopicRx: "/F412FACECEB8/AEG_Fiscal/Integracion/Respuesta",
      }),
    };
    expect(isBrokerStatusResponse(item)).toBe(true);
    expect(parseBrokerStatusResponse(item)).toEqual({
      host: "13.51.138.105",
      port: 1883,
      mac: "F4:12:FA:CE:CE:B8",
      topicCmd: "/F412FACECEB8/AEG_Fiscal/Integracion/Comando",
      topicRx: "/F412FACECEB8/AEG_Fiscal/Integracion/Respuesta",
    });
  });

  it("parses firmware version from statFirmSinDNF", () => {
    expect(
      parseFirmwareStatusResponse({
        cmd: "statFirmSinDNF",
        code: 0,
        dataS: "FIRMWARE DEL SISTEMA: 1.1.0",
      }),
    ).toBe("1.1.0");
  });

  it("detects and parses StaInf verFecHor clock responses", () => {
    const item = {
      cmd: "StaInf",
      code: 0,
      dataS: "11/11/2026 14:28:31",
    };
    expect(isClockResponse(item)).toBe(true);
    expect(isStatusResponse(item)).toBe(false);
    expect(parseClockResponse(item)).toEqual({
      success: true,
      dateTime: "11/11/2026 14:28:31",
    });

    expect(() =>
      parseClockResponse({
        cmd: "StaInf",
        code: 34,
        dataS: "11/11/2026 14:28:31",
      }),
    ).toThrow("Error de impresora al consultar reloj (code: 34)");
  });

  it("detects and parses StaInf fiscalizacion mode responses", () => {
    const okItem = { cmd: "StaInf", code: 0, dataS: undefined };
    expect(isFiscalizacionModeResponse(okItem)).toBe(true);
    expect(parseFiscalizacionModeResponse(okItem, true)).toEqual({
      success: true,
      message: "Fiscalización activada (siFiscaliza).",
    });
    expect(parseFiscalizacionModeResponse(okItem, false)).toEqual({
      success: true,
      message: "Fiscalización desactivada (noFiscaliza).",
    });

    expect(
      isFiscalizacionModeResponse({
        cmd: "StaInf",
        code: 0,
        dataS: "11/11/2026 14:28:31",
      }),
    ).toBe(false);

    expect(
      parseFiscalizacionModeResponse(
        { cmd: "StaInf", code: 20, dataS: "No permitido" },
        true,
      ),
    ).toEqual({
      success: false,
      message: "No permitido",
    });
  });

  it("detects and parses StaInf tasaImpIncluido and SetImpInc responses", () => {
    const included = {
      cmd: "StaInf",
      code: 0,
      dataD: 1,
      dataS: "[0,1600,800,3100,0]",
    };
    expect(isTaxModeResponse(included)).toBe(true);
    expect(isHeaderFooterReadResponse(included)).toBe(false);
    expect(isStatusResponse(included)).toBe(false);
    expect(parseTaxModeResponse(included)).toEqual({
      success: true,
      taxIncluded: true,
      rates: [0, 1600, 800, 3100, 0],
    });

    expect(
      parseTaxModeResponse({
        cmd: "StaInf",
        code: 0,
        dataD: 0,
        dataS: "[0,1600,800,3100,0]",
      }),
    ).toEqual({
      success: true,
      taxIncluded: false,
      rates: [0, 1600, 800, 3100, 0],
    });

    expect(() =>
      parseTaxModeResponse({
        cmd: "StaInf",
        code: 0,
        dataD: 2,
        dataS: "[0,1600,800,3100,0]",
      }),
    ).toThrow("La impresora no devolvió un modo de impuesto válido.");

    expect(() =>
      parseTaxModeWriteResponse({
        cmd: "SetImpInc",
        code: 0,
        dataD: 1,
        dataS: "Impuesto Incluido Activado",
      }),
    ).not.toThrow();

    expect(() =>
      parseTaxModeWriteResponse({
        cmd: "SetImpInc",
        code: 21,
        dataD: 0,
        dataS: "Valor SetImpInc debe ser 0 o 1",
      }),
    ).toThrow("Valor SetImpInc debe ser 0 o 1");
  });
});
