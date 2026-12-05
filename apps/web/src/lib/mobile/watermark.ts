import {
  formatVietnamDateTime,
  MAX_ATTENDANCE_PHOTO_BYTES,
  type CheckInMode,
} from "@chamcong/shared";

export interface WatermarkOptions {
  mode: CheckInMode;
  employeeName: string;
  employeeCode: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  address: string;
  fieldNote?: string;
  capturedAt?: Date;
}

export interface WatermarkedPhotoResult {
  blob: Blob;
  previewUrl: string;
  sizeBytes: number;
}

const MODE_LABELS: Record<CheckInMode, string> = {
  branch: "Tại chi nhánh",
  field: "Hiện trường",
  wfh: "Làm việc từ xa (WFH)",
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Không thể nén ảnh từ canvas."));
        }
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Chụp khung hình từ WebRTC <video>, vẽ trực tiếp dấu địa điểm GPS + thời gian + nhân viên
 * lên HTML5 <canvas> theo nhận diện VDCD Group và nén JPEG < 300 KB.
 */
export async function captureWatermarkedPhoto(
  video: HTMLVideoElement,
  options: WatermarkOptions,
): Promise<WatermarkedPhotoResult> {
  const srcWidth = video.videoWidth || 720;
  const srcHeight = video.videoHeight || 960;
  const maxWidth = 960;
  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
  const width = Math.round(srcWidth * scale);
  const height = Math.round(srcHeight * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Trình duyệt không hỗ trợ Canvas 2D.");
  }

  ctx.drawImage(video, 0, 0, width, height);

  const fontSize = Math.max(13, Math.round(width * 0.022));
  const lineHeight = Math.round(fontSize * 1.42);
  const paddingX = Math.round(width * 0.032);
  const maxTextWidth = width - paddingX * 2;

  ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, sans-serif`;

  const capturedAt = options.capturedAt ?? new Date();
  const timeText = formatVietnamDateTime(capturedAt);
  const accText =
    options.accuracyMeters !== undefined
      ? ` (±${Math.round(options.accuracyMeters)}m)`
      : "";

  const headerLine = `CHAM CONG GPS · ${MODE_LABELS[options.mode]} · Mobile Web`;
  const empLine = `${options.employeeName} (${options.employeeCode}) · ${timeText}`;
  const gpsLine = `GPS: ${options.latitude.toFixed(6)}, ${options.longitude.toFixed(6)}${accText}`;
  const addressLines = wrapCanvasText(
    ctx,
    `Địa điểm: ${options.address}`,
    maxTextWidth,
  ).slice(0, 3);
  const noteLines = options.fieldNote
    ? wrapCanvasText(ctx, `Nhiệm vụ: ${options.fieldNote}`, maxTextWidth).slice(0, 2)
    : [];

  const allLines = [headerLine, empLine, gpsLine, ...addressLines, ...noteLines];
  const barPaddingY = Math.round(fontSize * 0.9);
  const barHeight = allLines.length * lineHeight + barPaddingY * 2;
  const barTop = Math.max(0, height - barHeight);

  // Nền tối bán trong suốt + vạch đỏ thương hiệu VDCD ở mép trên khung watermark
  ctx.fillStyle = "rgba(15, 23, 42, 0.80)";
  ctx.fillRect(0, barTop, width, barHeight);
  ctx.fillStyle = "#E11D2E";
  ctx.fillRect(0, barTop, width, 4);

  let y = barTop + barPaddingY + fontSize;
  for (let i = 0; i < allLines.length; i++) {
    ctx.fillStyle = i === 0 ? "#F8FAFC" : i === 1 ? "#E0F2FE" : "#F1F5F9";
    ctx.font =
      i === 0
        ? `700 ${fontSize}px "Segoe UI", system-ui, sans-serif`
        : `500 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(allLines[i]!, paddingX, y);
    y += lineHeight;
  }

  let blob = await canvasToJpegBlob(canvas, 0.84);
  for (const quality of [0.72, 0.6, 0.48, 0.36]) {
    if (blob.size <= MAX_ATTENDANCE_PHOTO_BYTES) {
      break;
    }
    blob = await canvasToJpegBlob(canvas, quality);
  }

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    sizeBytes: blob.size,
  };
}
