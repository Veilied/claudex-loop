import type React from "react";
import { Interactive, useCurrentFrame } from "remotion";

type Mood = "happy" | "nervous";

const StickmanInner: React.FC<{
  readonly shirtColor: string;
  readonly skinColor: string;
  readonly mood: Mood;
  readonly style?: React.CSSProperties;
}> = ({ shirtColor, skinColor, mood, style }) => {
  const frame = useCurrentFrame();
  // Gentle idle bob and blink so the character never looks frozen.
  const bob = Math.sin(frame / 8) * 6;
  const blinking = frame % 90 > 84;

  return (
    <svg
      width={420}
      height={900}
      viewBox="0 0 420 900"
      style={{ overflow: "visible", ...style }}
    >
      {/* Contact shadow keeps the flat character grounded in the 3D street */}
      <ellipse cx={210} cy={885} rx={110} ry={22} fill="rgba(40,10,0,0.35)" />
      <g transform={`translate(0 ${bob})`}>
        {/* Legs */}
        <line x1={170} y1={560} x2={160} y2={880} stroke="#1a1a1a" strokeWidth={12} strokeLinecap="round" />
        <line x1={250} y1={560} x2={260} y2={880} stroke="#1a1a1a" strokeWidth={12} strokeLinecap="round" />
        {/* Body */}
        <ellipse cx={210} cy={420} rx={120} ry={170} fill={shirtColor} stroke="#1a1a1a" strokeWidth={10} />
        {[340, 400, 460, 520].map((y) => (
          <circle key={y} cx={210} cy={y} r={8} fill="none" stroke="#1a1a1a" strokeWidth={4} />
        ))}
        {/* Arms */}
        <line x1={95} y1={380} x2={70} y2={600} stroke="#1a1a1a" strokeWidth={10} strokeLinecap="round" />
        <line x1={325} y1={380} x2={350} y2={600} stroke="#1a1a1a" strokeWidth={10} strokeLinecap="round" />
        {/* Head */}
        <circle cx={210} cy={170} r={130} fill={skinColor} stroke="#1a1a1a" strokeWidth={10} />
        {/* Hair */}
        <path d="M 82 150 Q 90 30 210 38 Q 330 30 338 150 Q 270 105 210 115 Q 150 105 82 150 Z" fill="#2b1d16" stroke="#1a1a1a" strokeWidth={8} />
        {/* Eyes */}
        {blinking ? (
          <>
            <line x1={160} y1={180} x2={185} y2={180} stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
            <line x1={235} y1={180} x2={260} y2={180} stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse cx={172} cy={180} rx={10} ry={16} fill="#1a1a1a" />
            <ellipse cx={248} cy={180} rx={10} ry={16} fill="#1a1a1a" />
          </>
        )}
        {/* Mouth */}
        {mood === "happy" ? (
          <path d="M 170 230 Q 210 270 250 230" fill="none" stroke="#1a1a1a" strokeWidth={7} strokeLinecap="round" />
        ) : (
          <path d="M 175 240 q 9 -10 18 0 q 9 10 18 0 q 9 -10 18 0" fill="none" stroke="#1a1a1a" strokeWidth={6} strokeLinecap="round" />
        )}
      </g>
    </svg>
  );
};

export const Stickman = Interactive.create({
  Component: StickmanInner,
  layout: "none",
  schema: {
    shirtColor: { type: "color", default: "#bdb6a8", description: "Shirt color" },
    skinColor: { type: "color", default: "#f2c48d", description: "Skin color" },
    mood: {
      type: "enum",
      default: "happy",
      description: "Mood",
      variants: { happy: {}, nervous: {} },
    },
  },
});
