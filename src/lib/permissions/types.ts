import type { Role } from "@/types/user";

export const ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "assignRoles",
] as const;

export type Action = (typeof ACTIONS)[number];

export const RESOURCES = [
  "dashboard",
  "companies",
  "branches",
  "printers",
  "printerModels",
  "firmwares",
  "seals",
  "technicalServices",
  "annualInspections",
  "abnormalities",
  "contracts",
  "users",
  "clientTransfers",
  "tools",
  "remoto",
  "seniatExtract",
  "uploads",
  "software",
  "commercialInvoices",
  "commercialPayments",
  "reports",
  "spareParts",
] as const;

export type Resource = (typeof RESOURCES)[number];

export type PermissionMatrix = Record<
  Resource,
  Partial<Record<Action, readonly Role[]>>
>;

export type PermissionContext = {
  role: Role;
};
