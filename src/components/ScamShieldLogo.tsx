"use client";

interface ScamShieldLogoProps {
  compact?: boolean;
}

/**
 * Minimalist Swiss-monochrome Scam Shield emblem: solid white geometric shield
 * with a crisp negative-space "S" barrier carved through the center.
 */
export function ScamShieldLogo({ compact = false }: ScamShieldLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        viewBox="0 0 28 28"
        className="h-7 w-7 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M14 2L24.5 6.1V13.5C24.5 19.95 20.05 24.65 14 26.5C7.95 24.65 3.5 19.95 3.5 13.5V6.1L14 2Z"
          fill="#FFFFFF"
        />
        <path
          d="M17.8 9.2H11.4L9.9 12.1L18.1 15.3L16.6 18.4H10.2"
          stroke="#0C0C0C"
          strokeWidth="2.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {!compact && (
        <span className="text-sm font-black tracking-[0.12em] text-white uppercase">
          Scam Shield
        </span>
      )}
    </span>
  );
}
