import { describe, expect, it } from "vitest";
import type { BranchFormValues } from "@/components/branches/branch-form-dialog";
import { toBranchRequest } from "@/lib/branch-request";

function values(
  organizationRole: BranchFormValues["organizationRole"],
): BranchFormValues {
  return {
    companyId: "7",
    city: "Caracas",
    state: "miranda",
    address: "Av. Principal",
    contactPersonName: "",
    phone: "",
    email: "",
    organizationRole,
    isClient: true,
    clientDistributorId: "",
    canWriteAnnualInspection: true,
  };
}

describe("toBranchRequest", () => {
  it("sends none when the distributor role is removed", () => {
    expect(toBranchRequest(values("NONE"))).toMatchObject({
      organizationRole: "NONE",
      isDistributor: false,
      isServiceCenter: false,
      isClient: true,
    });
  });

  it("keeps the distributor role in the branch payload", () => {
    expect(toBranchRequest(values("DISTRIBUTOR"))).toMatchObject({
      organizationRole: "DISTRIBUTOR",
      isDistributor: true,
      isServiceCenter: false,
    });
  });
});
