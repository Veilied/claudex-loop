import { PoppingWordCaptions } from "./popping-word-captions.element";
import { Composition, Track, useVideoConfig } from "remotion";
import { Banner, Minimap } from "./components/Hud";
import { Stickman } from "./components/Stickman";
import { Scene } from "./Scene";

export const StickmanShort: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <>
      <Track name="Scenes">
        <Scene name="Arrival" durationInFrames={3 * fps} shot="street" backgroundBlur={0} skyColor="#ffb27a" sunColor="#ffd9a0">
          <Stickman
            name="Hero (nervous)"
            mood="nervous"
            shirtColor="#bdb6a8"
            skinColor="#f2c48d"
            style={{ position: "absolute", left: 420, top: 820, scale: 0.85 }}
          />
        </Scene>
        <Scene name="NPC reveal" from={3 * fps} durationInFrames={2.5 * fps} shot="overhead" backgroundBlur={0} skyColor="#ffb27a" sunColor="#ffd9a0">
          <Stickman
            name="Hero (tiny, overhead)"
            mood="nervous"
            shirtColor="#bdb6a8"
            skinColor="#f2c48d"
            style={{ position: "absolute", left: 640, top: 1080, scale: 0.22 }}
          />
        </Scene>
        <Scene name="Respawn" from={5.5 * fps} durationInFrames={2.5 * fps} shot="closeup" backgroundBlur={7} skyColor="#c39bff" sunColor="#ffc2e0">
          <Stickman
            name="Hero (happy)"
            mood="happy"
            shirtColor="#bdb6a8"
            skinColor="#f2c48d"
            style={{ position: "absolute", left: 330, top: 760 }}
          />
          <Banner name="Respawn banner" style={{ position: "absolute", top: 330, width: "100%", textAlign: "center" }}>
            RESPAWN
          </Banner>
        </Scene>
      </Track>
      <Minimap name="Minimap" style={{ position: "absolute", left: 90, bottom: 140 }} />
      <PoppingWordCaptions
        captions={[
          { text: "I", startMs: 0, endMs: 350, timestampMs: 175, confidence: null },
          { text: " woke", startMs: 350, endMs: 700, timestampMs: 525, confidence: null },
          { text: " up", startMs: 700, endMs: 1000, timestampMs: 850, confidence: null },
          { text: " inside", startMs: 1000, endMs: 1450, timestampMs: 1225, confidence: null },
          { text: " a", startMs: 1450, endMs: 1600, timestampMs: 1525, confidence: null },
          { text: " video", startMs: 1600, endMs: 2000, timestampMs: 1800, confidence: null },
          { text: " game.", startMs: 2000, endMs: 2700, timestampMs: 2350, confidence: null },
          { text: " Turns", startMs: 2700, endMs: 3050, timestampMs: 2875, confidence: null },
          { text: " out", startMs: 3050, endMs: 3350, timestampMs: 3200, confidence: null },
          { text: " I'm", startMs: 3350, endMs: 3700, timestampMs: 3525, confidence: null },
          { text: " an", startMs: 3700, endMs: 3900, timestampMs: 3800, confidence: null },
          { text: " NPC.", startMs: 3900, endMs: 4700, timestampMs: 4300, confidence: null },
          { text: " So", startMs: 4700, endMs: 5000, timestampMs: 4850, confidence: null },
          { text: " I", startMs: 5000, endMs: 5200, timestampMs: 5100, confidence: null },
          { text: " walked", startMs: 5200, endMs: 5600, timestampMs: 5400, confidence: null },
          { text: " into", startMs: 5600, endMs: 5900, timestampMs: 5750, confidence: null },
          { text: " traffic.", startMs: 5900, endMs: 6700, timestampMs: 6300, confidence: null },
          { text: " Respawn.", startMs: 6700, endMs: 7800, timestampMs: 7250, confidence: null }
        ]}
        combineTokensWithinMilliseconds={800}
        width={900}
        durationInFrames={240}
        name="Script captions"
        from={0}
        style={{ position: "absolute", top: 1140, translate: "90px 0px" }}
      />
    </>
  );
};

export const StickmanShortComposition = () => {
  return (
    <Composition
      id="StickmanShort"
      component={StickmanShort}
      durationInFrames={240}
      fps={30}
      width={1080}
      height={1920}
    />
  );
};
