import type React from "react";
import { Interactive, spring, useCurrentFrame, useVideoConfig } from "remotion";

// Round minimap in the corner, like a game HUD.
const MinimapInner: React.FC<{ readonly style?: React.CSSProperties }> = ({ style }) => (
  <div
    style={{
      width: 230,
      height: 230,
      borderRadius: "50%",
      border: "8px solid #1a1a1a",
      backgroundColor: "#8f98a3",
      overflow: "hidden",
      position: "relative",
      boxShadow: "0 0 0 6px white",
      ...style,
    }}
  >
    <div style={{ position: "absolute", left: 95, top: 0, width: 40, height: "100%", backgroundColor: "#dfe3e8" }} />
    <div style={{ position: "absolute", left: 0, top: 120, width: "100%", height: 40, backgroundColor: "#dfe3e8" }} />
    <div style={{ position: "absolute", left: 100, top: 125, width: 30, height: 30, borderRadius: "50%", backgroundColor: "#ff4d6d", border: "4px solid white" }} />
  </div>
);

export const Minimap = Interactive.create({
  Component: MinimapInner,
  layout: "none",
  schema: {},
});

// A big punchy word that pops in, e.g. "RESPAWN".
const BannerInner: React.FC<{
  readonly children: React.ReactNode;
  readonly style?: React.CSSProperties;
}> = ({ children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 9 } });
  return (
    <div
      style={{
        fontFamily: "Impact, 'Arial Black', sans-serif",
        fontSize: 150,
        color: "#5ee7ff",
        fontWeight: 900,
        textShadow: [
          "6px 0 #1a1a1a", "-6px 0 #1a1a1a", "0 6px #1a1a1a", "0 -6px #1a1a1a",
          "4px 4px #1a1a1a", "-4px -4px #1a1a1a", "4px -4px #1a1a1a", "-4px 4px #1a1a1a",
          "0 12px 0 rgba(0,0,0,0.35)",
        ].join(", "),
        letterSpacing: 4,
        transform: `scale(${pop})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Banner = Interactive.create({
  Component: BannerInner,
  layout: "none",
  schema: {
    ...Interactive.textSchema,
    ...Interactive.childrenSchema,
  },
});
