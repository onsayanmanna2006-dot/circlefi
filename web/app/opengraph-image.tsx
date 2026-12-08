import { ImageResponse } from "next/og";

export const alt = "CircleFi: one savings habit, three cultures, one contract";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Instrument Serif from Google Fonts, fetched at build time; falls back to the default font if offline.
async function serif() {
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Instrument+Serif", { headers: { "User-Agent": "" } })).text();
    const url = css.match(/src: url\((.+?)\) format\('truetype'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function Image() {
  const font = await serif();
  const seats = [1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    return { x: 150 + 110 * Math.cos(a) - 14, y: 150 + 110 * Math.sin(a) - 14 };
  });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 90px", background: "#0c0b09", color: "#f3ede2", fontFamily: font ? "Instrument Serif" : "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 700 }}>
          <div style={{ fontSize: 40, color: "#e9b44c" }}>CircleFi</div>
          <div style={{ fontSize: 84, lineHeight: 1.05, marginTop: 24 }}>One savings habit. Three cultures. One contract.</div>
          <div style={{ fontSize: 30, color: "#b3aa9a", marginTop: 28 }}>A rotating savings circle on Stellar</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: 300, height: 300 }}>
          <div style={{ position: "absolute", left: 40, top: 40, width: 220, height: 220, borderRadius: 110, border: "3px solid rgba(243,237,226,0.3)" }} />
          {seats.map((p, i) => (
            <div key={i} style={{ position: "absolute", left: p.x, top: p.y, width: 28, height: 28, borderRadius: 14, background: "#f3ede2" }} />
          ))}
          <div style={{ position: "absolute", left: 150 - 22, top: 40 - 22, width: 44, height: 44, borderRadius: 22, background: "#e9b44c" }} />
        </div>
      </div>
    ),
    { ...size, fonts: font ? [{ name: "Instrument Serif", data: font, style: "normal" as const }] : undefined },
  );
}
