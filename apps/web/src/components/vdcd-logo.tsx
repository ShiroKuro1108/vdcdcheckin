interface VdcdLogoProps {
  compact?: boolean;
  showSubtitle?: boolean;
  className?: string;
}

export function VdcdLogo({
  compact = false,
  showSubtitle = false,
  className = "",
}: VdcdLogoProps) {
  return (
    <div className={`inline-flex flex-col ${className}`}>
      <div className="flex items-center gap-2">
        <svg
          viewBox="0 0 180 42"
          className={compact ? "h-6 w-auto" : "h-9 w-auto"}
          role="img"
          aria-label="VDCD Group"
        >
          {/* Chữ V hai nét đen - đỏ đặc trưng VDCD */}
          <path
            d="M4 6 L19 36 L24 27 L13 6 Z"
            fill="#0F172A"
          />
          <path
            d="M21 36 L36 6 L27 6 L17 26 Z"
            fill="#E11D2E"
          />
          {/* D */}
          <path
            d="M44 6 H60 C70 6 76 12 76 21 C76 30 70 36 60 36 H44 V6 Z M52 13 V29 H59 C65 29 68 26 68 21 C68 16 65 13 59 13 H52 Z"
            fill="#0F172A"
          />
          {/* C */}
          <path
            d="M112 14 C109 10 105 8 99 8 C89 8 83 14 83 21 C83 28 89 34 99 34 C105 34 109 32 112 28 L106 23 C104 26 102 27 99 27 C94 27 91 25 91 21 C91 17 94 15 99 15 C102 15 104 16 106 19 Z"
            fill="#0F172A"
          />
          {/* D */}
          <path
            d="M120 6 H136 C146 6 152 12 152 21 C152 30 146 36 136 36 H120 V6 Z M128 13 V29 H135 C141 29 144 26 144 21 C144 16 141 13 135 13 H128 Z"
            fill="#0F172A"
          />
        </svg>
      </div>

      {!compact && (
        <div className="mt-1">
          <p className="text-[10px] font-semibold tracking-[0.38em] text-slate-500">
            GROUP
          </p>
          <div className="mt-1.5 h-[3px] w-full rounded-full bg-[#E11D2E]" />
        </div>
      )}

      {showSubtitle && (
        <p className="mt-2 text-xs font-semibold tracking-wide text-slate-700">
          TRUNG TÂM ĐỔI MỚI SÁNG TẠO <span className="font-extrabold text-slate-900">GIA LAI</span>
        </p>
      )}
    </div>
  );
}
