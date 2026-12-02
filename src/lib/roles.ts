import type { Role } from "@/types/user";

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrador",
  DISTRIBUTOR: "Distribuidor",
  TECHNICIAN: "Técnico",
  SERVICE_CENTER: "Centro de servicio",
  SENIAT: "Auditor SENIAT",
  FINANCE: "Finanzas",
  SUPPORT: "Soporte",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  ADMIN: "Acceso completo a todas las secciones del panel",
  DISTRIBUTOR:
    "Operaciones de distribuidora: empresas, impresoras e inspecciones anuales",
  TECHNICIAN:
    "Servicios técnicos e inspecciones en el libro fiscal",
  SERVICE_CENTER:
    "Legacy — migrado a Técnico",
  SENIAT: "Solo lectura del libro fiscal (sin acceso al panel)",
  FINANCE:
    "Dashboard de cobranza, órdenes y pagos comerciales; consulta de solo lectura de empresas e impresoras.",
  SUPPORT:
    "Soporte operativo global: asignación de impresoras, alta de clientes, enajenación y herramientas Tools.",
};

/** Categoría de UI que agrupa DISTRIBUTOR y TECHNICIAN en el formulario de usuarios. */
export const OPERATIONAL_ROLE_LABEL = "Usuario operativo";
export const OPERATIONAL_ROLE_COMPACT_LABEL = "Operativo";
export const OPERATIONAL_ROLE_DESCRIPTION =
  "Personal de campo: acceso de distribuidora o de técnico según la asignación.";

export const ROLE_STYLES: Record<Role, string> = {
  ADMIN: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  DISTRIBUTOR: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  TECHNICIAN: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  SERVICE_CENTER: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  SENIAT: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  FINANCE: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  SUPPORT: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
};

export const OPERATIONAL_ROLES: Role[] = ["DISTRIBUTOR", "TECHNICIAN"];

export function isOperationalRole(role: Role): boolean {
  return (
    role === "DISTRIBUTOR" ||
    role === "TECHNICIAN" ||
    role === "SERVICE_CENTER"
  );
}
