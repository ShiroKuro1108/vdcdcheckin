import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertUuid(value: string, label = "ID"): string {
  if (!UUID_REGEX.test(value)) {
    throw new ApiError(400, "INVALID_UUID", `${label} không đúng định dạng UUID.`);
  }
  return value;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        ok: false,
        error: error.message,
        code: error.code,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
      { status: error.status },
    );
  }

  console.error("[API Error]", error);
  return NextResponse.json(
    {
      ok: false,
      error: "Lỗi hệ thống nội bộ. Vui lòng thử lại sau.",
      code: "INTERNAL_ERROR",
    },
    { status: 500 },
  );
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodSchema<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Dữ liệu JSON không hợp lệ.");
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ.",
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}
