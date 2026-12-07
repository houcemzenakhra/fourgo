import { ImageResponse } from "next/og";

/** PWA / favicon icon: the Fourgo mark on a full-bleed Atlas Navy square (maskable-safe). */
export async function GET(_req: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const { size: s } = await ctx.params;
  const size = Math.min(1024, Math.max(32, Number(s) || 192));
  const small = size < 300;
  const k = (small ? 0.9 : 0.62) * size;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, background: "#16255c", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: small ? size * 0.22 : 0 }}>
        <svg width={k} height={k} viewBox="6 8 52 48">
          <rect x="11" y="14" width="27" height="21" rx="3.5" fill="#ff6b1a" />
          <path d="M40 20h7.2a3 3 0 0 1 2.5 1.35l4.1 6.1a3 3 0 0 1 .5 1.7V33a2 2 0 0 1-2 2H40z" fill="#ff6b1a" />
          <path d="M42.5 23h4.2l3.3 5h-7.5z" fill="#16255c" />
          <circle cx="19" cy="36" r="4.6" fill="#16255c" stroke="#ff6b1a" strokeWidth="2.6" />
          <circle cx="45" cy="36" r="4.6" fill="#16255c" stroke="#ff6b1a" strokeWidth="2.6" />
          <path d="M49 47.5C41 51.5 25 51.5 16 47.8" fill="none" stroke="#0fb5a2" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M10.4 45.6L18.3 44.2L15.1 51.9Z" fill="#0fb5a2" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
