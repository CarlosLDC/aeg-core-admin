import type { EmittedInvoiceResponse } from "@/types/commercial-billing";

export type BillingProgressStep = {
  id: string;
  label: string;
  done: boolean;
  hint: string;
};

export function billingBalanceUsd(
  paidAmountTotal: number,
  emitted: EmittedInvoiceResponse[],
): number {
  const facturado = emitted
    .filter((invoice) => invoice.estado === "emitida")
    .reduce((sum, invoice) => sum + (invoice.totalUsd ?? 0), 0);
  return Math.round((paidAmountTotal - facturado) * 100) / 100;
}

export function newEmittedSerials(
  before: EmittedInvoiceResponse[],
  after: EmittedInvoiceResponse[],
): string[] {
  const known = new Set(before.map((invoice) => invoice.id));
  return after
    .filter((invoice) => !known.has(invoice.id))
    .flatMap((invoice) =>
      invoice.items
        .map((item) => item.serialFiscal?.trim())
        .filter((serial): serial is string => Boolean(serial)),
    );
}

export function billingEmissionMessage(serials: string[]): string | null {
  if (serials.length === 0) return null;
  if (serials.length === 1) {
    return `Se facturó el serial ${serials[0]}.`;
  }
  return `Se facturaron los seriales ${serials.join(", ")}.`;
}

export function billingProgress(input: {
  itemCount: number;
  printerCount: number;
  paymentCount: number;
  guideCount: number;
  emitted: EmittedInvoiceResponse[];
}): BillingProgressStep[] {
  const numbered =
    input.emitted.length > 0 &&
    input.emitted.every(
      (invoice) =>
        Boolean(invoice.numeroFactura?.trim()) && Boolean(invoice.nroControl?.trim()),
    );

  return [
    {
      id: "activar",
      label: "Activar",
      done: true,
      hint: "La facturación por seriales está activa.",
    },
    {
      id: "lineas",
      label: "Líneas",
      done: input.itemCount > 0,
      hint: "Agrega modelo, cantidad y precio en USD.",
    },
    {
      id: "impresoras",
      label: "Impresoras",
      done: input.printerCount > 0,
      hint: "Vincula los seriales de esta orden.",
    },
    {
      id: "abonos",
      label: "Abonos",
      done: input.paymentCount > 0,
      hint: "Registra abonos en USD.",
    },
    {
      id: "despacho",
      label: "Despacho",
      done: input.guideCount > 0,
      hint: "Crea la guía cuando el mínimo abonado esté cubierto.",
    },
    {
      id: "numerar",
      label: "Numerar",
      done: numbered,
      hint: "Asigna número de factura y número de control.",
    },
  ];
}

export function nextBillingHint(steps: BillingProgressStep[]): string | null {
  return steps.find((step) => !step.done)?.hint ?? null;
}
