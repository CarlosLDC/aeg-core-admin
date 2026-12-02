import type {
  CommercialInvoiceCollectionStatus,
  CommercialInvoiceModality,
  CommercialInvoiceRequest,
} from "./commercial-invoice";

export const PRINTER_STATUSES = [
  "sin_asignar",
  "asignada",
  "en_consignacion",
  "enajenada",
  "a_credito",
  "desincorporada",
  "laboratorio",
] as const;
export type PrinterStatus = (typeof PRINTER_STATUSES)[number];

export type PrinterTicketSection = {
  lines: string[];
};

export type PrinterResponse = {
  id: number;
  modelId: number;
  softwareId: number | null;
  clientId: number | null;
  fiscalSerial: string;
  finalSalePrice: number | null;
  createdAt: string;
  creationBatchId?: string | null;
  status: PrinterStatus | "de_fabrica" | "inicializada" | "de_demostracion";
  distributorId: number | null;
  paid: boolean;
  installationDate: string | null;
  firmwareId?: number | null;
  versionFirmware: string | null;
  /** true si se lanzó una actualización de firmware y la impresora no respondió al verificarla. */
  firmwareUpdateUnverified?: boolean;
  macAddress: string | null;
  header: PrinterTicketSection | null;
  trailer: PrinterTicketSection | null;
  /** El backend puede omitir header/trailer en listados; este flag indica si hay ticket configurado. */
  hasTicketConfig?: boolean;
  encryptionKey?: string | null;
  llaveEncrip?: string | null;
  enajenacionAutorizada?: boolean;
  enajenacionAutorizadaAt?: string | null;
  creditInstallments?: number | null;
  pendingEnajenacionRequestId?: number | null;
  creditPaidTotal?: number | null;
  creditPaymentCount?: number | null;
  boxId?: number | null;
  boxNumber?: number | null;
  facturaComercialId?: number | null;
  facturaComercialNumero?: string | null;
  facturaComercialModalidad?: CommercialInvoiceModality | null;
  facturaComercialEstadoCobro?: CommercialInvoiceCollectionStatus | null;
};

export type PrinterEnajenacionAuthorizeRequest = {
  creditInstallments: number;
  finalSalePrice?: number | null;
  facturaComercialId?: number | null;
  newCommercialInvoice?: CommercialInvoiceRequest | null;
};

export type PrinterDispositionRequest = {
  clientId: number;
  installationDate?: string | null;
  header: PrinterTicketSection;
  trailer: PrinterTicketSection;
};

export type PrinterEnajenacionTicketResponse = {
  header: PrinterTicketSection;
  trailer: PrinterTicketSection;
};

export type PrinterFirmwareQueryResponse = {
  versionFirmware: string;
  firmwareId: number | null;
};

export type PrinterRequest = {
  modelId: number;
  softwareId?: number | null;
  clientId?: number | null;
  distributorId?: number | null;
  fiscalSerial: string;
  finalSalePrice?: number | null;
  paid: boolean;
  installationDate?: string | null;
  firmwareId?: number | null;
  versionFirmware?: string | null;
  macAddress?: string | null;
  status: PrinterStatus;
  creationBatchId?: string | null;
  encryptionKey?: string | null;
  llaveEncrip?: string | null;
  enajenacionAutorizada?: boolean;
  enajenacionAutorizadaAt?: string | null;
  creditInstallments?: number | null;
  pendingEnajenacionRequestId?: number | null;
  creditPaidTotal?: number | null;
  creditPaymentCount?: number | null;
  boxId?: number | null;
  facturaComercialId?: number | null;
  assignmentPayments?: AssignmentPaymentPayload[];
};

export type PrinterBatchAssignCondition = "PAID" | "PENDING" | "CONSIGNMENT";

export type AssignmentPaymentPayload = {
  metodoBanco: string;
  referencia?: string | null;
  monto?: number | null;
  cuentaDestino?: string | null;
  fechaPago?: string | null;
  notas?: string | null;
};

export type PrinterBatchAssignRequest = {
  printerIds: number[];
  distributorId: number;
  existingOrderId?: number | null;
  condition?: PrinterBatchAssignCondition | null;
  numeroFactura?: string | null;
  montoTotal?: number | null;
  payments?: AssignmentPaymentPayload[];
};

export type PrinterBatchAssignResponse = {
  orderId: number;
  orderNumber: string | null;
  orderModality: CommercialInvoiceModality;
  orderCollectionStatus: CommercialInvoiceCollectionStatus;
  createdNewOrder: boolean;
  assignedCount: number;
  paymentsCreated: number;
  printers: PrinterResponse[];
};

export type AssignableOrderOptionResponse = {
  id: number;
  numeroFactura: string | null;
  empresaId: number;
  modalidad: CommercialInvoiceModality;
  estadoCobro: CommercialInvoiceCollectionStatus;
  printerCount: number;
  createdAt: string;
};
