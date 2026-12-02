import { FISCAL_BOOKS_APP_URL } from "@/lib/fiscal-books-app";
import { isServiceCenterStaffRole, type Role } from "@/types/user";

export type UserAccessKind = "operativo" | "admin" | "seniat";

export function userAccessKind(role: Role): UserAccessKind {
  if (role === "ADMIN") return "admin";
  if (role === "SENIAT") return "seniat";
  return "operativo";
}

export function roleHasGlobalScope(role: Role): boolean {
  return role === "ADMIN" || role === "SENIAT";
}

export function canAccessPanel(role: Role): boolean {
  return role !== "SENIAT" && !isServiceCenterStaffRole(role);
}

export function userPortalAccessLabel(role: Role): string {
  if (role === "SENIAT") return "Solo libro fiscal";
  if (role === "FINANCE") return "Panel comercial (cobranza, órdenes y pagos)";
  if (role === "SUPPORT") return "Panel operativo (asignación, enajenación y Tools)";
  if (isServiceCenterStaffRole(role)) {
    return "Solo libro fiscal (operaciones de campo)";
  }
  return "Panel + libro fiscal";
}

export function userDistributorDisplayLabel(
  role: Role,
  distributorLabel: string | null | undefined,
): string {
  if (roleHasGlobalScope(role)) {
    return role === "SENIAT" ? "Global (auditoría)" : "Global (administrador)";
  }
  if (role === "FINANCE") {
    return "Global (comercial)";
  }
  if (role === "SUPPORT") {
    return "Global (soporte)";
  }
  if (isServiceCenterStaffRole(role)) {
    return "Centro de servicio";
  }
  return distributorLabel?.trim() || "—";
}

export function userFiscalBookWriteLabel(role: Role): string {
  if (role === "SENIAT") return "Solo lectura";
  if (role === "ADMIN") return "Escritura global";
  if (isServiceCenterStaffRole(role)) {
    return "Servicios técnicos e inspecciones";
  }
  if (role === "DISTRIBUTOR") return "Inspecciones anuales en alcance";
  if (role === "FINANCE" || role === "SUPPORT") return "Sin acceso al libro fiscal";
  return "Escritura en alcance";
}

export function userCreateSuccessMessage(name: string, role: Role): string {
  if (role === "SENIAT") {
    return `Usuario "${name}" creado. Ya puede iniciar sesión en aeg-tech.com para consultar el libro fiscal.`;
  }
  if (isServiceCenterStaffRole(role)) {
    return `Usuario "${name}" creado. Ya puede iniciar sesión en el libro fiscal para registrar visitas.`;
  }
  if (role === "FINANCE") {
    return `Usuario "${name}" creado. Ya puede iniciar sesión en el panel para gestionar órdenes y pagos.`;
  }
  if (role === "SUPPORT") {
    return `Usuario "${name}" creado. Ya puede iniciar sesión en el panel para apoyar asignación, enajenación y Tools.`;
  }
  return `Usuario "${name}" creado. Ya puede iniciar sesión en el panel y en el libro fiscal.`;
}

export const FISCAL_BOOK_PORTAL_URL = FISCAL_BOOKS_APP_URL;
