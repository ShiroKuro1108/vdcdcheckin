import { describe, expect, it } from "vitest";
import {
  calculateTravelSpeedMps,
  checkInRequestSchema,
  formatWorkDate,
  haversineDistanceMeters,
  isWithinGeofence,
  sanitizeSpreadsheetCell,
} from "../index";

describe("packages/shared utilities", () => {
  it("computes Haversine distance accurately for nearby points", () => {
    const hcmCenter = { latitude: 10.7769, longitude: 106.7009 };
    const nearbyPoint = { latitude: 10.7775, longitude: 106.7014 };
    const distance = haversineDistanceMeters(hcmCenter, nearbyPoint);
    expect(distance).toBeGreaterThan(70);
    expect(distance).toBeLessThan(100);

    const geofence = isWithinGeofence(nearbyPoint, hcmCenter, 150);
    expect(geofence.within).toBe(true);
  });

  it("computes travel speed in meters per second", () => {
    const a = { latitude: 10.7769, longitude: 106.7009 };
    const b = { latitude: 10.7769, longitude: 106.7009 };
    expect(calculateTravelSpeedMps(a, b, 10)).toBe(0);
    expect(calculateTravelSpeedMps(a, b, 0)).toBe(Number.POSITIVE_INFINITY);
  });

  it("neutralizes spreadsheet formula injection prefixes", () => {
    expect(sanitizeSpreadsheetCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(sanitizeSpreadsheetCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(sanitizeSpreadsheetCell("-100")).toBe("'-100");
    expect(sanitizeSpreadsheetCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeSpreadsheetCell("Nguyễn Văn A")).toBe("Nguyễn Văn A");
    expect(sanitizeSpreadsheetCell(null)).toBe("");
  });

  it("formats Vietnam work date consistently in Asia/Ho_Chi_Minh", () => {
    // 2026-05-01T18:30:00Z is 2026-05-02 01:30:00 in Asia/Ho_Chi_Minh (+07:00)
    const utcDate = new Date("2026-05-01T18:30:00.000Z");
    expect(formatWorkDate(utcDate)).toBe("2026-05-02");
  });

  it("validates field check-in requires a fieldNote", () => {
    const invalid = checkInRequestSchema.safeParse({
      mode: "field",
      channel: "mobile_web",
      latitude: 10.77,
      longitude: 106.7,
      photoPath: "attendance/emp-1/photo.jpg",
      clientIdempotencyKey: "12345678-abcd",
    });
    expect(invalid.success).toBe(false);

    const valid = checkInRequestSchema.safeParse({
      mode: "field",
      channel: "mobile_web",
      latitude: 10.77,
      longitude: 106.7,
      fieldNote: "Khảo sát công trình Quận 1",
      photoPath: "attendance/emp-1/photo.jpg",
      clientIdempotencyKey: "12345678-abcd",
    });
    expect(valid.success).toBe(true);
  });
});
