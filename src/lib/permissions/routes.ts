import { FISCAL_BOOK_ENTRY_PATH } from "@/lib/safe-redirect";
import { mainNav } from "@/lib/navigation";
import { can } from "@/lib/permissions/can";
import type { Resource } from "@/lib/permissions/types";
import { isDistributorPanelRole, type Role } from "@/types/user";

/** Ruta → recurso para comprobar permiso read. */
const ROUTE_RESOURCE: Array<{ prefix: string; resource: Resource }> = [
  { prefix: "/clients", resource: "branches" },
  { prefix: "/companies", resource: "companies" },
  { prefix: "/branches", resource: "branches" },
  { prefix: "/printers", resource: "printers" },
  { prefix: "/printer-models", resource: "printerModels" },
  { prefix: "/firmware-versions", resource: "firmwares" },
  { prefix: "/seals", resource: "seals" },
  { prefix: "/commercial-invoices", resource: "commercialInvoices" },
  { prefix: "/commercial-payments", resource: "commercialPayments" },
  { prefix: "/software", resource: "software" },
  { prefix: "/spare-parts", resource: "spareParts" },
  { prefix: "/technical-services", resource: "technicalServices" },
  { prefix: "/annual-inspections", resource: "annualInspections" },
  { prefix: "/abnormalities", resource: "abnormalities" },
  { prefix: "/reportes", resource: "reports" },
  { prefix: "/contracts", resource: "contracts" },
  { prefix: "/users", resource: "users" },
  { prefix: "/client-transfers", resource: "clientTransfers" },
  { prefix: "/tools", resource: "tools" },
  { prefix: "/fiscalizacion", resource: "remoto" },
  { prefix: "/remoto", resource: "remoto" },
  { prefix: "/docs/enajenacion-remoto", resource: "remoto" },
  { prefix: "/docs/annual-inspection-remoto", resource: "remoto" },
  { prefix: "/settings/permissions", resource: "users" },
  { prefix: "/settings", resource: "dashboard" },
];

const rolesByPath = new Map<string, Role[] | undefined>(
  mainNav.map((item) => [item.href, item.roles]),
);

function normalizePath(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

function resolveNavPath(path: string): string | null {
  const normalized = normalizePath(path);
  if (rolesByPath.has(normalized)) return normalized;

  let current = normalized;
  while (current.includes("/")) {
    const parent = current.replace(/\/[^/]+$/, "");
    if (!parent || parent === current) break;
    if (rolesByPath.has(parent)) return parent;
    current = parent;
  }
  return null;
}

export function resourceForPath(pathname: string): Resource {
  const normalized = normalizePath(pathname);
  if (normalized === "/" || normalized === "") return "dashboard";

  for (const { prefix, resource } of ROUTE_RESOURCE) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
      return resource;
    }
  }
  return "dashboard";
}

const PUBLIC_AUTH_PATHS = new Set([
  "/login",
  "/accept-invite",
  "/forgot-password",
  "/reset-password",
]);

export function canAccessRoute(role: Role, pathname: string): boolean {
  const normalized = normalizePath(pathname);
  if (PUBLIC_AUTH_PATHS.has(normalized)) return true;

  const resource = resourceForPath(normalized);
  if (!can(role, resource, "read")) return false;

  // Distribuidor/técnico: detalle de empresa sí; listado legacy /companies no.
  if (isDistributorPanelRole(role)) {
    if (normalized === "/companies") return false;
    if (normalized.startsWith("/companies/")) return true;
  }

  // Legacy /clients: listado redirige a /branches; detalle redirige a /branches/:id.
  if (normalized === "/clients" || normalized.startsWith("/clients/")) {
    if (role === "ADMIN") return false;
    return isDistributorPanelRole(role);
  }

  const navPath = resolveNavPath(normalized);
  if (navPath) {
    const navRoles = rolesByPath.get(navPath);
    if (navRoles && !navRoles.includes(role)) {
      const isDetailRoute =
        normalized !== navPath && normalized.startsWith(`${navPath}/`);
      if (!isDetailRoute) return false;
      if (navPath === "/branches" && isDistributorPanelRole(role)) return true;
      return false;
    }
  }

  return true;
}

/** Primera ruta del menú a la que el rol puede acceder (fallback tras denegar). */
export function defaultPathForRole(role: Role): string {
  if (role === "SENIAT") return FISCAL_BOOK_ENTRY_PATH;
  if (role === "FINANCE") return "/";

  for (const item of mainNav) {
    if (item.disabled) continue;
    if (!item.roles || item.roles.includes(role)) {
      if (can(role, resourceForPath(item.href), "read")) {
        return item.href;
      }
    }
  }
  return "/";
}

export function allowedRolesForPath(path: string): Role[] | null {
  const navPath = resolveNavPath(path);
  if (!navPath) return null;
  const roles = rolesByPath.get(navPath);
  if (!roles) return null;
  return [...roles];
}

export function isKnownAppPath(path: string): boolean {
  const normalized = normalizePath(path);
  if (normalized === "/" || PUBLIC_AUTH_PATHS.has(normalized)) return true;
  return resolveNavPath(normalized) != null || ROUTE_RESOURCE.some(
    ({ prefix }) =>
      normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}
