import { describe, expect, it } from "vitest";
import {
  resolveUserBranchId,
  resolveUserDistributorId,
  validateSelfServicePassword,
  validateUserCreateForm,
  validateUserEditForm,
  validateUserWizardStep,
} from "@/lib/user-form";

const baseForm = {
  name: "Usuario",
  email: "user@aeg.local",
  password: "secret1",
  distributorId: "",
  branchId: "",
};

describe("validateUserCreateForm", () => {
  it("accepts TECHNICIAN with branch", () => {
    const error = validateUserCreateForm({
      ...baseForm,
      role: "TECHNICIAN",
      branchId: "12",
    });
    expect(error).toBeNull();
    expect(resolveUserBranchId("TECHNICIAN", "12")).toBe(12);
  });

  it("accepts DISTRIBUTOR with distributor", () => {
    const error = validateUserCreateForm({
      ...baseForm,
      role: "DISTRIBUTOR",
      distributorId: "7",
    });
    expect(error).toBeNull();
    expect(resolveUserDistributorId("DISTRIBUTOR", "7")).toBe(7);
  });

  it("requires TECHNICIAN branch", () => {
    const error = validateUserCreateForm({
      ...baseForm,
      role: "TECHNICIAN",
      branchId: "",
    });
    expect(error).toMatch(/sucursal/i);
    expect(resolveUserBranchId("TECHNICIAN", "12")).toBe(12);
  });

  it("accepts ADMIN", () => {
    const error = validateUserCreateForm({
      ...baseForm,
      role: "ADMIN",
    });
    expect(error).toBeNull();
    expect(resolveUserDistributorId("ADMIN", "")).toBeNull();
  });

  it("allows empty password when sendInvite is true", () => {
    const error = validateUserCreateForm({
      ...baseForm,
      password: "",
      sendInvite: true,
      role: "SENIAT",
    });
    expect(error).toBeNull();
  });
});

describe("validateSelfServicePassword", () => {
  it("requires at least 8 characters and matching confirmation", () => {
    expect(validateSelfServicePassword("1234567", "1234567")).toMatch(/8 caracteres/i);
    expect(validateSelfServicePassword("12345678", "12345679")).toMatch(/no coinciden/i);
    expect(validateSelfServicePassword("ValidPass123", "ValidPass123")).toBeNull();
  });
});

describe("validateUserEditForm", () => {
  it("accepts ADMIN without password change on edit", () => {
    const error = validateUserEditForm({
      ...baseForm,
      role: "ADMIN",
      password: "",
    });
    expect(error).toBeNull();
  });
});

describe("validateUserWizardStep", () => {
  it("validates identity before advancing", () => {
    expect(
      validateUserWizardStep(
        "identity",
        { ...baseForm, name: "", role: "SENIAT" },
        "create",
      ),
    ).toMatch(/nombre/i);
    expect(
      validateUserWizardStep(
        "identity",
        { ...baseForm, role: "SENIAT" },
        "create",
      ),
    ).toBeNull();
  });

  it("validates assignment on last step", () => {
    expect(
      validateUserWizardStep(
        "assignment",
        { ...baseForm, role: "ADMIN" },
        "create",
      ),
    ).toBeNull();
    expect(
      validateUserWizardStep(
        "assignment",
        { ...baseForm, role: "TECHNICIAN", branchId: "" },
        "create",
      ),
    ).toMatch(/sucursal/i);
  });
});
