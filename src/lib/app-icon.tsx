import { ImageResponse } from "next/og";

export const ICON_TEAL = "#0b6e69";
export const ICON_PAPER = "#f6f4ef";

/**
 * Stride's app icon: a warm off-white route line on teal, starting at a ring and ending at a dot.
 * `inset` shrinks the mark (maskable icons keep it inside the central safe zone);
 * `radius` rounds the corners of the teal square, as a fraction of its size.
 */
export function appIcon(size: number, { inset = 1, radius = 0 } = {}): ImageResponse {
  const mark = Math.round(size * inset);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: ICON_TEAL,
        borderRadius: Math.round(size * radius),
      }}
    >
      <svg width={mark} height={mark} viewBox="0 0 100 100">
        <path
          d="M26 62 C 26 50, 56 60, 52 44 S 66 28, 74 28"
          fill="none"
          stroke={ICON_PAPER}
          strokeWidth={8}
          strokeLinecap="round"
        />
        <circle cx={26} cy={73} r={6} fill="none" stroke={ICON_PAPER} strokeWidth={4} />
        <circle cx={74} cy={28} r={9} fill={ICON_PAPER} />
      </svg>
    </div>,
    { width: size, height: size },
  );
}
