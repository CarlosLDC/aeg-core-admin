import { describe, expect, it } from "vitest";
import { canAccessRoute, defaultPathForRole, resourceForPath } from "@/lib/permissions/routes";
import { FISCAL_BOOK_ENTRY_PATH } from "@/lib/safe-redirect";
import { can } from "@/lib/permissions/can";
import type { Role } from "@/types/user";
import { ROLES } from "@/types/user";

describe("route permissions", () => {
  it("maps /settings to dashboard read for ADMIN", () => {
    const resource = resourceForPath("/settings");
    expect(resource).toBe("dashboard");
    expect(can("ADMIN", resource!, "read")).toBe(true);
  });

  it("allows ADMIN to access /users", () => {
    expect(canAccessRoute("ADMIN", "/users")).toBe(true);
  });

  it("denies distributor panel roles from /users", () => {
    expect(canAccessRoute("TECHNICIAN", "/users")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/users")).toBe(false);
  });

  it("respects nav role restrictions on /remoto and /fiscalizacion", () => {
    const roles: Role[] = ["ADMIN", "TECHNICIAN", "DISTRIBUTOR"];
    expect(roles.filter((r) => canAccessRoute(r, "/remoto"))).toEqual(["ADMIN"]);
    expect(roles.filter((r) => canAccessRoute(r, "/fiscalizacion"))).toEqual([
      "ADMIN",
    ]);
  });

  it("allows every role except Finanzas on /tools", () => {
    expect(resourceForPath("/tools")).toBe("tools");
    for (const role of ROLES) {
      expect(canAccessRoute(role, "/tools")).toBe(role !== "FINANCE");
    }
  });

  it("allows ADMIN on enajenación Remoto docs", () => {
    expect(canAccessRoute("ADMIN", "/docs/enajenacion-remoto")).toBe(true);
    expect(resourceForPath("/docs/enajenacion-remoto")).toBe("remoto");
    expect(canAccessRoute("TECHNICIAN", "/docs/enajenacion-remoto")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/docs/enajenacion-remoto")).toBe(false);
  });

  it("allows ADMIN on annual inspection Remoto docs", () => {
    expect(canAccessRoute("ADMIN", "/docs/annual-inspection-remoto")).toBe(true);
    expect(resourceForPath("/docs/annual-inspection-remoto")).toBe("remoto");
    expect(canAccessRoute("TECHNICIAN", "/docs/annual-inspection-remoto")).toBe(
      false,
    );
  });

  it("allows DISTRIBUTOR on /branches and legacy client detail redirect", () => {
    expect(canAccessRoute("DISTRIBUTOR", "/clients")).toBe(true);
    expect(resourceForPath("/clients")).toBe("branches");
    expect(canAccessRoute("DISTRIBUTOR", "/companies")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/companies/42")).toBe(true);
  });

  it("blocks TECHNICIAN from panel routes", () => {
    expect(canAccessRoute("TECHNICIAN", "/clients")).toBe(false);
    expect(canAccessRoute("TECHNICIAN", "/branches")).toBe(false);
    expect(canAccessRoute("TECHNICIAN", "/")).toBe(false);
  });

  it("allows ADMIN on /companies; legacy /clients is distributor panel only", () => {
    expect(canAccessRoute("ADMIN", "/companies")).toBe(true);
    expect(canAccessRoute("ADMIN", "/clients")).toBe(false);
  });

  it("allows DISTRIBUTOR on client and branch detail routes", () => {
    expect(canAccessRoute("DISTRIBUTOR", "/clients/42")).toBe(true);
    expect(canAccessRoute("DISTRIBUTOR", "/branches/99")).toBe(true);
    expect(canAccessRoute("DISTRIBUTOR", "/branches")).toBe(true);
  });

  it("defaults SENIAT to fiscal book entry", () => {
    expect(defaultPathForRole("SENIAT")).toBe(FISCAL_BOOK_ENTRY_PATH);
  });

  it("blocks panel roles from admin-only catalog sections", () => {
    expect(canAccessRoute("DISTRIBUTOR", "/printer-models")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/firmware-versions")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/seals")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/technical-services")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/annual-inspections")).toBe(false);
    expect(canAccessRoute("TECHNICIAN", "/printer-models")).toBe(false);
    expect(canAccessRoute("TECHNICIAN", "/firmware-versions")).toBe(false);
    expect(canAccessRoute("TECHNICIAN", "/seals")).toBe(false);
    expect(canAccessRoute("ADMIN", "/printer-models")).toBe(true);
    expect(canAccessRoute("ADMIN", "/firmware-versions")).toBe(true);
    expect(resourceForPath("/firmware-versions")).toBe("firmwares");
    expect(canAccessRoute("ADMIN", "/seals")).toBe(true);
    expect(canAccessRoute("ADMIN", "/technical-services")).toBe(true);
    expect(canAccessRoute("ADMIN", "/annual-inspections")).toBe(true);
    expect(canAccessRoute("ADMIN", "/reportes")).toBe(true);
    expect(canAccessRoute("DISTRIBUTOR", "/reportes")).toBe(false);
    expect(canAccessRoute("ADMIN", "/spare-parts")).toBe(true);
    expect(canAccessRoute("DISTRIBUTOR", "/spare-parts")).toBe(false);
    expect(canAccessRoute("TECHNICIAN", "/spare-parts")).toBe(false);
    expect(canAccessRoute("ADMIN", "/commercial-invoices")).toBe(true);
    expect(canAccessRoute("ADMIN", "/commercial-payments")).toBe(true);
    expect(canAccessRoute("DISTRIBUTOR", "/commercial-invoices")).toBe(false);
    expect(canAccessRoute("DISTRIBUTOR", "/commercial-payments")).toBe(false);
    expect(canAccessRoute("FINANCE", "/")).toBe(true);
    expect(canAccessRoute("FINANCE", "/commercial-invoices")).toBe(true);
    expect(canAccessRoute("FINANCE", "/commercial-payments")).toBe(true);
    expect(canAccessRoute("SUPPORT", "/commercial-invoices")).toBe(true);
    expect(canAccessRoute("SUPPORT", "/commercial-invoices/42")).toBe(true);
    expect(canAccessRoute("SUPPORT", "/commercial-payments")).toBe(false);
    expect(canAccessRoute("FINANCE", "/branches")).toBe(true);
    expect(canAccessRoute("FINANCE", "/branches/99")).toBe(true);
    expect(canAccessRoute("FINANCE", "/printers")).toBe(true);
    expect(canAccessRoute("FINANCE", "/printers/1")).toBe(true);
    expect(canAccessRoute("FINANCE", "/companies/42")).toBe(true);
    expect(canAccessRoute("FINANCE", "/tools")).toBe(false);
    expect(canAccessRoute("FINANCE", "/users")).toBe(false);
    expect(canAccessRoute("FINANCE", "/seals")).toBe(false);
    expect(canAccessRoute("FINANCE", "/settings")).toBe(false);
    expect(canAccessRoute("FINANCE", "/settings/permissions")).toBe(false);
    expect(canAccessRoute("FINANCE", "/printer-models")).toBe(false);
    expect(canAccessRoute("FINANCE", "/firmware-versions")).toBe(false);
    expect(canAccessRoute("FINANCE", "/software")).toBe(false);
    expect(canAccessRoute("FINANCE", "/spare-parts")).toBe(false);
    expect(canAccessRoute("FINANCE", "/technical-services")).toBe(false);
    expect(canAccessRoute("FINANCE", "/annual-inspections")).toBe(false);
    expect(canAccessRoute("FINANCE", "/abnormalities")).toBe(false);
    expect(canAccessRoute("FINANCE", "/reportes")).toBe(false);
    expect(canAccessRoute("FINANCE", "/remoto")).toBe(false);
    expect(canAccessRoute("FINANCE", "/fiscalizacion")).toBe(false);
    expect(canAccessRoute("FINANCE", "/reviews")).toBe(false);
    expect(canAccessRoute("FINANCE", "/client-transfers")).toBe(false);
    expect(canAccessRoute("FINANCE", "/contracts")).toBe(false);
    expect(canAccessRoute("FINANCE", "/clients")).toBe(false);
    expect(defaultPathForRole("FINANCE")).toBe("/");
  });

  it("blocks service center staff from panel routes", () => {
    expect(canAccessRoute("TECHNICIAN", "/")).toBe(false);
    expect(canAccessRoute("SERVICE_CENTER", "/")).toBe(false);
    expect(canAccessRoute("SERVICE_CENTER", "/companies")).toBe(false);
    expect(canAccessRoute("SERVICE_CENTER", "/technical-services")).toBe(false);
  });

  it("allows public auth paths for all roles", () => {
    for (const role of ROLES) {
      expect(canAccessRoute(role, "/accept-invite")).toBe(true);
      expect(canAccessRoute(role, "/forgot-password")).toBe(true);
      expect(canAccessRoute(role, "/reset-password")).toBe(true);
    }
  });
});
