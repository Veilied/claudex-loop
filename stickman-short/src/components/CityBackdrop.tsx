import type React from "react";

// A flat, stylized street: sky gradient, a row of colorful buildings and a tiled sidewalk.
const BUILDINGS = [
  { x: -40, w: 300, h: 1250, color: "#f2a65a" },
  { x: 240, w: 260, h: 1050, color: "#e8577a" },
  { x: 480, w: 320, h: 1350, color: "#3d7dd8" },
  { x: 780, w: 340, h: 1150, color: "#8cc84b" },
];

export const CityBackdrop: React.FC<{ readonly skyTop: string; readonly skyBottom: string }> = ({
  skyTop,
  skyBottom,
}) => {
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(${skyTop}, ${skyBottom})` }}>
      {BUILDINGS.map((b) => (
        <div
          key={b.x}
          style={{
            position: "absolute",
            left: b.x,
            bottom: 520,
            width: b.w,
            height: b.h,
            backgroundColor: b.color,
            border: "8px solid #1a1a1a",
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0 40px, rgba(20,40,90,0.55) 40px 90px, transparent 90px 130px)," +
              "repeating-linear-gradient(0deg, transparent 0 60px, rgba(0,0,0,0) 60px 140px)",
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 560,
          backgroundColor: "#f08a3c",
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0 4px, transparent 4px 90px)," +
            "repeating-linear-gradient(90deg, rgba(0,0,0,0.12) 0 4px, transparent 4px 90px)",
          borderTop: "8px solid #1a1a1a",
        }}
      />
    </div>
  );
};
