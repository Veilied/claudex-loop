import type React from "react";
import { Interactive } from "remotion";
import { City3D, type Shot } from "./components/City3D";

// One scene = a 3D street shot behind flat 2D characters/overlays (passed as children).
const SceneInner: React.FC<{
  readonly shot: Shot;
  readonly backgroundBlur: number;
  readonly skyColor: string;
  readonly sunColor: string;
  readonly children?: React.ReactNode;
}> = ({ shot, backgroundBlur, skyColor, sunColor, children }) => (
  <>
    <div style={{ position: "absolute", inset: 0, filter: `blur(${backgroundBlur}px)`, transform: "scale(1.03)" }}>
      <City3D shot={shot} skyColor={skyColor} sunColor={sunColor} />
    </div>
    {children}
  </>
);

export const Scene = Interactive.create({
  Component: SceneInner,
  layout: "absolute-fill",
  schema: {
    shot: {
      type: "enum",
      default: "street",
      description: "Camera shot",
      variants: { street: {}, overhead: {}, closeup: {} },
    },
    backgroundBlur: { type: "number", default: 0, min: 0, max: 20, step: 1, description: "Background blur (depth of field)", hiddenFromList: false },
    skyColor: { type: "color", default: "#ffb27a", description: "Sky color" },
    sunColor: { type: "color", default: "#ffd9a0", description: "Sunlight color" },
  },
});
