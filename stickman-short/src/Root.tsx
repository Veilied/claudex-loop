import { Composition } from "remotion";
import { StickmanShortComposition } from "./Composition";
import { VoxelGlow } from "./voxel/VoxelGlow";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <StickmanShortComposition />
      <Composition
        id="VoxelGlow"
        component={VoxelGlow}
        durationInFrames={240}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
