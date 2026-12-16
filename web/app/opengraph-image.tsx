import { ImageResponse } from "next/og";

export const alt = "CircleFi: one savings habit, three cultures, one contract";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const seats = [1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    return { x: 150 + 110 * Math.cos(a) - 14, y: 150 + 110 * Math.sin(a) - 14 };
  });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 90px", background: "#1c1d20", color: "#f2f4f1", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 700 }}>
          <div style={{ fontSize: 40, color: "#ffc928" }}>CircleFi</div>
          <div style={{ fontSize: 76, lineHeight: 1.05, fontWeight: 700, letterSpacing: "-0.03em", marginTop: 24 }}>One savings habit. Three cultures. One contract.</div>
          <div style={{ fontSize: 30, color: "#b4b7b2", marginTop: 28 }}>A rotating savings circle on Stellar</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: 300, height: 300 }}>
          <div style={{ position: "absolute", left: 40, top: 40, width: 220, height: 220, borderRadius: 110, border: "3px solid rgba(242,244,241,0.3)" }} />
          {seats.map((p, i) => (
            <div key={i} style={{ position: "absolute", left: p.x, top: p.y, width: 28, height: 28, borderRadius: 14, background: "#f2f4f1" }} />
          ))}
          <div style={{ position: "absolute", left: 150 - 22, top: 40 - 22, width: 44, height: 44, borderRadius: 22, background: "#ffc928" }} />
        </div>
      </div>
    ),
    size,
  );
}
