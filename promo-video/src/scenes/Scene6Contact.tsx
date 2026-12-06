import { AbsoluteFill, Easing, Interactive, interpolate, staticFile, useCurrentFrame } from "remotion";
import { CanvasImage } from "remotion";
import { C, EASE, FONT, MONO } from "../theme";

export const Scene6Contact: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.bg,
        fontFamily: FONT,
        padding: "130px 150px",
        flexDirection: "row",
        alignItems: "center",
        gap: 100,
      }}
    >
      <Interactive.Div name="LeftCol" style={{ flex: "1 1 0" }}>
        <Interactive.Div
          name="Slogan1"
          style={{
            fontSize: 68,
            fontWeight: 700,
            color: C.ink,
            lineHeight: 1.35,
            opacity: interpolate(frame, [0, 24], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
            translate: `0px ${interpolate(frame, [0, 30], [30, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: Easing.bezier(...EASE),
            })}px`,
          }}
        >
          把繁琐交给算法
        </Interactive.Div>

        <Interactive.Div
          name="Slogan2"
          style={{
            marginTop: 18,
            fontSize: 68,
            fontWeight: 700,
            color: C.ink,
            lineHeight: 1.35,
            opacity: interpolate(frame, [30, 54], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
            translate: `0px ${interpolate(frame, [30, 60], [30, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: Easing.bezier(...EASE),
            })}px`,
          }}
        >
          把伟大的构想，
          <br />
          <span style={{ color: C.accent }}>留给人类</span>
        </Interactive.Div>

        <Interactive.Div
          name="BrandLine"
          style={{
            marginTop: 66,
            fontSize: 52,
            fontWeight: 600,
            color: C.ink,
            lineHeight: 1.5,
            opacity: interpolate(frame, [80, 105], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          NexusRTL Copilot
          <br />
          让硬件设计更简单
        </Interactive.Div>

        <Interactive.Div
          name="MetaLine"
          style={{
            marginTop: 30,
            fontFamily: MONO,
            fontSize: 34,
            color: C.muted,
            lineHeight: 1.8,
            opacity: interpolate(frame, [115, 140], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          MIT 开源 · BYOK 自托管
          <br />
          github.com/zowie10/NexusRTL
        </Interactive.Div>
      </Interactive.Div>

      <Interactive.Div
        name="ContactCard"
        style={{
          width: 880,
          padding: 16,
          borderRadius: 24,
          backgroundColor: "#F4F4F5",
          opacity: interpolate(frame, [60, 90], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: `0px ${interpolate(frame, [60, 96], [34, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          })}px`,
          scale: interpolate(frame, [60, 96], [0.97, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
            output: "perceptual-scale",
          }),
        }}
      >
        <CanvasImage
          src={staticFile("contact.png")}
          fit="fill"
          style={{ width: 848, height: 538, borderRadius: 12 }}
        />
      </Interactive.Div>
    </AbsoluteFill>
  );
};
