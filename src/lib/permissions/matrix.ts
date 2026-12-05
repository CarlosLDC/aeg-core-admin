import type { Action, PermissionMatrix, Resource } from "@/lib/permissions/types";
import type { Role } from "@/types/user";

const ADMIN_ONLY = ["ADMIN"] as const;
const DISTRIBUTOR_PANEL = ["ADMIN", "DISTRIBUTOR"] as const;
const SUPPORT_ORG_WRITE = ["ADMIN", "DISTRIBUTOR", "SUPPORT"] as const;
const FINANCE_READ_PANEL = ["ADMIN", "DISTRIBUTOR", "FINANCE", "SUPPORT"] as const;
const SEAL_WRITE = ["ADMIN", "DISTRIBUTOR"] as const;
const ANNUAL_INSPECTION_WRITE = [
  "ADMIN",
  "DISTRIBUTOR",
  "TECHNICIAN",
  "SERVICE_CENTER",
] as const;
const TECHNICAL_SERVICE_WRITE = ["ADMIN", "TECHNICIAN", "SERVICE_CENTER"] as const;
const COMMERCIAL = ["ADMIN", "FINANCE"] as const;
const COMMERCIAL_READ = ["ADMIN", "FINANCE", "SUPPORT"] as const;
const TOOLS_READ = [
  "ADMIN",
  "DISTRIBUTOR",
  "TECHNICIAN",
  "SERVICE_CENTER",
  "SENIAT",
  "SUPPORT",
] as const;

/** Fuente única de verdad — mantener en sync con docs/permissions-matrix.md */
export const PERMISSION_MATRIX: PermissionMatrix = {
  dashboard: {
    read: FINANCE_READ_PANEL,
  },
  companies: {
    read: FINANCE_READ_PANEL,
    create: SUPPORT_ORG_WRITE,
    update: SUPPORT_ORG_WRITE,
    delete: ADMIN_ONLY,
  },
  branches: {
    read: FINANCE_READ_PANEL,
    create: SUPPORT_ORG_WRITE,
    update: SUPPORT_ORG_WRITE,
    delete: ADMIN_ONLY,
  },
  printers: {
    read: FINANCE_READ_PANEL,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  printerModels: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  firmwares: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  seals: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  technicalServices: {
    read: ADMIN_ONLY,
    create: TECHNICAL_SERVICE_WRITE,
    update: TECHNICAL_SERVICE_WRITE,
    delete: TECHNICAL_SERVICE_WRITE,
  },
  annualInspections: {
    read: ADMIN_ONLY,
    create: ANNUAL_INSPECTION_WRITE,
    update: ANNUAL_INSPECTION_WRITE,
    delete: ANNUAL_INSPECTION_WRITE,
  },
  abnormalities: {
    read: ADMIN_ONLY,
    create: TECHNICAL_SERVICE_WRITE,
  },
  contracts: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  users: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  clientTransfers: {
    read: ADMIN_ONLY,
    update: ADMIN_ONLY,
  },
  tools: {
    read: TOOLS_READ,
  },
  remoto: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
  },
  seniatExtract: {
    read: SUPPORT_ORG_WRITE,
    create: SUPPORT_ORG_WRITE,
  },
  uploads: {
    read: DISTRIBUTOR_PANEL,
    create: DISTRIBUTOR_PANEL,
  },
  software: {
    read: SUPPORT_ORG_WRITE,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
  commercialInvoices: {
    read: COMMERCIAL_READ,
    create: COMMERCIAL,
    update: COMMERCIAL,
    delete: COMMERCIAL,
  },
  commercialPayments: {
    read: COMMERCIAL,
    create: COMMERCIAL,
    update: COMMERCIAL,
    delete: COMMERCIAL,
  },
  reports: {
    read: ADMIN_ONLY,
  },
  spareParts: {
    read: ADMIN_ONLY,
    create: ADMIN_ONLY,
    update: ADMIN_ONLY,
    delete: ADMIN_ONLY,
  },
};

/** Roles permitidos para recurso × acción; vacío si la acción no aplica al recurso. */
export function allowedRolesFor(
  resource: Resource,
  action: Action,
): readonly Role[] {
  return PERMISSION_MATRIX[resource]?.[action] ?? [];
}

export function isPermissionDefined(
  resource: Resource,
  action: Action,
): boolean {
  return PERMISSION_MATRIX[resource]?.[action] != null;
}
