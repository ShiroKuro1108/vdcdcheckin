import { getServerEnv } from "@/lib/env";

export interface ReverseGeocodeResult {
  address: string;
  provider: "nominatim" | "fallback";
  cached: boolean;
}

interface CacheEntry {
  address: string;
  expiresAt: number;
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 giờ cho mỗi ô tọa độ ~11m
const geoCache = new Map<string, CacheEntry>();

function buildCoordinateKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
}

function formatFallbackCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

/**
 * Quy đổi tọa độ GPS sang địa chỉ tiếng Việt qua OSM Nominatim miễn phí.
 * Có cache theo tọa độ làm tròn để giảm tải quota Nominatim (1 req/s).
 */
export async function reverseGeocodeNominatim(
  latitude: number,
  longitude: number,
): Promise<ReverseGeocodeResult> {
  const cacheKey = buildCoordinateKey(latitude, longitude);
  const now = Date.now();
  const hit = geoCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return {
      address: hit.address,
      provider: "nominatim",
      cached: true,
    };
  }

  const { nominatimBaseUrl, nominatimUserAgent } = getServerEnv();
  const url = new URL("/reverse", nominatimBaseUrl);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("accept-language", "vi");
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": nominatimUserAgent,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        address: formatFallbackCoordinates(latitude, longitude),
        provider: "fallback",
        cached: false,
      };
    }

    const data = (await response.json()) as {
      display_name?: string;
    };

    const address =
      data.display_name?.trim() || formatFallbackCoordinates(latitude, longitude);

    geoCache.set(cacheKey, {
      address,
      expiresAt: now + CACHE_TTL_MS,
    });

    return {
      address,
      provider: data.display_name ? "nominatim" : "fallback",
      cached: false,
    };
  } catch {
    return {
      address: formatFallbackCoordinates(latitude, longitude),
      provider: "fallback",
      cached: false,
    };
  } finally {
    clearTimeout(timeout);
  }
}
