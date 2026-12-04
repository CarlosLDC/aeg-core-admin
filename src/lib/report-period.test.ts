import { describe, expect, it } from "vitest";
import { weeklyReportEnd } from "./report-period";

describe("weeklyReportEnd", () => {
  it("closes the week on the same weekday, seven days later", () => {
    expect(weeklyReportEnd("2026-11-27")).toBe("2026-12-04");
  });

  it("crosses the year boundary", () => {
    expect(weeklyReportEnd("2026-12-28")).toBe("2027-01-04");
  });
});
