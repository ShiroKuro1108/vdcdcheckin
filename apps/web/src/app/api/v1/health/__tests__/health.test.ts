import { describe, expect, it } from "vitest";
import { GET } from "../route";

describe("GET /api/v1/health", () => {
  it("returns 200 with Vietnam defaults and Nominatim provider", async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const json = (await response.json()) as {
      ok: boolean;
      apiVersion: string;
      timezone: string;
      currency: string;
      locale: string;
      geocodingProvider: string;
    };

    expect(json.ok).toBe(true);
    expect(json.apiVersion).toBe("v1");
    expect(json.timezone).toBe("Asia/Ho_Chi_Minh");
    expect(json.currency).toBe("VND");
    expect(json.locale).toBe("vi-VN");
    expect(json.geocodingProvider).toBe("nominatim");
  });
});

