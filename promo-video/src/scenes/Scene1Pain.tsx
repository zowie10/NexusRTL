import { AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame } from "remotion";
import { C, EASE, FONT } from "../theme";

const strikePill = (frame: number, start: number) => ({
  opacity: interpolate(frame, [start, start + 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(...EASE),
  }),
  translate: `0px ${interpolate(frame, [start, start + 18], [26, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(...EASE),
  })}px`,
});

const strikeLine = (frame: number, start: number) => ({
  scale: `${interpolate(frame, [start + 10, start + 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(...EASE),
  })} 1`,
  transformOrigin: "left center",
});

export const Scene1Pain: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.bg,
        fontFamily: FONT,
        padding: "140px 160px",
        justifyContent: "center",
      }}
    >
      <Interactive.Div
        name="Kicker"
        style={{
          color: C.accent,
          fontSize: 36,
          letterSpacing: 12,
          marginBottom: 48,
          opacity: interpolate(frame, [0, 16], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        NEXUSRTL · 硬件设计
      </Interactive.Div>

      <Interactive.Div
        name="Headline"
        style={{
          fontSize: 142,
          fontWeight: 700,
          color: C.ink,
          lineHeight: 1.22,
          translate: `0px ${interpolate(frame, [6, 32], [40, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          })}px`,
          opacity: interpolate(frame, [6, 32], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        LLM 写 Verilog，
        <br />
        为什么总是翻车？
      </Interactive.Div>

      <Interactive.Div
        name="PainPoints"
        style={{ display: "flex", gap: 36, marginTop: 72 }}
      >
        {[
          { text: "幻觉信号", at: 60 },
          { text: "逻辑不可控", at: 85 },
          { text: "无法迭代", at: 110 },
        ].map((item) => (
          <Interactive.Div
            key={item.text}
            name={item.text}
            style={{
              position: "relative",
              padding: "22px 46px",
              border: `2px solid ${C.faint}`,
              borderRadius: 999,
              color: C.muted,
              fontSize: 60,
              ...strikePill(frame, item.at),
            }}
          >
            {item.text}
            <Interactive.Div
              name={`${item.text}-strike`}
              style={{
                position: "absolute",
                left: 30,
                right: 30,
                top: "50%",
                height: 5,
                background: C.danger,
                borderRadius: 3,
                ...strikeLine(frame, item.at),
              }}
            />
          </Interactive.Div>
        ))}
      </Interactive.Div>

      <Interactive.Div
        name="SubLine"
        style={{
          marginTop: 84,
          fontSize: 48,
          color: C.muted,
          opacity: interpolate(frame, [150, 175], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        语法能过，逻辑不对；出了问题，只能反复试错。
      </Interactive.Div>
    </AbsoluteFill>
  );
};
