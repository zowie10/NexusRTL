import { AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame } from "remotion";
import { C, EASE, FONT, MONO } from "../theme";

export const Scene2Product: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.bg,
        fontFamily: FONT,
        alignItems: "center",
        justifyContent: "center",
        padding: "140px 160px",
      }}
    >
      <Interactive.Div
        name="TopBar"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          background: C.accent,
          opacity: interpolate(frame, [0, 12], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />

      <Interactive.Div
        name="ProductName"
        style={{
          fontSize: 190,
          fontWeight: 700,
          color: C.ink,
          letterSpacing: 4,
          opacity: interpolate(frame, [8, 30], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: `0px ${interpolate(frame, [8, 34], [36, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          })}px`,
        }}
      >
        NexusRTL
      </Interactive.Div>

      <Interactive.Div
        name="AccentBar"
        style={{
          width: interpolate(frame, [30, 52], [0, 280], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          }),
          height: 8,
          background: C.accent,
          borderRadius: 4,
          marginTop: 18,
        }}
      />

      <Interactive.Div
        name="Tagline"
        style={{
          marginTop: 76,
          fontSize: 84,
          fontWeight: 600,
          color: C.ink,
          textAlign: "center",
          lineHeight: 1.45,
          opacity: interpolate(frame, [58, 84], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: `0px ${interpolate(frame, [58, 88], [28, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          })}px`,
        }}
      >
        不直接生成代码
        <br />
        先生成一份可审查的
        <span style={{ color: C.accent }}> 硬件 IR</span>
      </Interactive.Div>

      <Interactive.Div
        name="SubNote"
        style={{
          marginTop: 48,
          fontFamily: MONO,
          fontSize: 42,
          color: C.muted,
          letterSpacing: 2,
          opacity: interpolate(frame, [120, 145], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        AI-driven Verilog / RTL Design Platform
      </Interactive.Div>

      <Interactive.Div
        name="ConfirmLine"
        style={{
          position: "absolute",
          bottom: 96,
          fontSize: 46,
          color: C.faint,
          opacity: interpolate(frame, [175, 200], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        你与大模型之间的设计契约 —— 每一项都可确认
      </Interactive.Div>
    </AbsoluteFill>
  );
};
