import type React from "react";
import { Interactive } from "remotion";
import { CityBackdrop } from "./components/CityBackdrop";

// One scene = backdrop + whatever characters/overlays are passed as children.
const SceneInner: React.FC<{
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly children?: React.ReactNode;
}> = ({ skyTop, skyBottom, children }) => (
  <>
    <CityBackdrop skyTop={skyTop} skyBottom={skyBottom} />
    {children}
  </>
);

export const Scene = Interactive.create({
  Component: SceneInner,
  layout: "absolute-fill",
  schema: {
    skyTop: { type: "color", default: "#ff9a5a", description: "Sky top" },
    skyBottom: { type: "color", default: "#ffd36e", description: "Sky bottom" },
  },
});
