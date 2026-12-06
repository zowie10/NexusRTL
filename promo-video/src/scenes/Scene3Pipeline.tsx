import { AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame } from "remotion";
import { C, EASE, FONT, MONO } from "../theme";

const STEPS = [
  { num: "1", label: "自然语言", sub: "描述硬件需求" },
  { num: "2", label: "HardwareIR", sub: "四维结构化规格" },
  { num: "3", label: "静态检查", sub: "本地规则引擎" },
  { num: "4", label: "可综合 RTL", sub: "SystemVerilog" },
];

export const Scene3Pipeline: React.FC = () => {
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
        name="Title"
        style={{
          fontSize: 96,
          fontWeight: 700,
          color: C.ink,
          opacity: interpolate(frame, [0, 22], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: `0px ${interpolate(frame, [0, 26], [30, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          })}px`,
        }}
      >
        一条流水线，把硬件设计
        <span style={{ color: C.accent }}>工程化</span>
      </Interactive.Div>

      <Interactive.Div
        name="Steps"
        style={{ display: "flex", alignItems: "center", marginTop: 110, gap: 0 }}
      >
        {STEPS.map((step, i) => {
          const at = 30 + i * 70;
          const lit = interpolate(frame, [at, at + 16], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <Interactive.Div key={step.num} name={`step-${step.num}`} style={{ display: "flex", alignItems: "center" }}>
              <Interactive.Div
                name={`card-${step.label}`}
                style={{
                  width: 360,
                  height: 240,
                  borderRadius: 20,
                  border: `2px solid ${lit > 0.5 ? C.accent : C.panel2}`,
                  backgroundColor: lit > 0.5 ? C.accentDim : C.panel,
                  padding: "34px 34px",
                  opacity: interpolate(frame, [at, at + 16], [0.35, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  }),
                  translate: `0px ${interpolate(frame, [at, at + 20], [18, 0], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                    easing: Easing.bezier(...EASE),
                  })}px`,
                }}
              >
                <Interactive.Div
                  name={`num-${step.num}`}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    background: lit > 0.5 ? C.accent : C.panel2,
                    color: lit > 0.5 ? C.bg : C.muted,
                    fontSize: 32,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {step.num}
                </Interactive.Div>
                <Interactive.Div
                  name={`label-${step.label}`}
                  style={{ marginTop: 26, fontSize: 50, fontWeight: 700, color: C.ink }}
                >
                  {step.label}
                </Interactive.Div>
                <Interactive.Div
                  name={`sub-${step.label}`}
                  style={{ marginTop: 12, fontSize: 32, color: C.muted }}
                >
                  {step.sub}
                </Interactive.Div>
              </Interactive.Div>
              {i < STEPS.length - 1 ? (
                <Interactive.Div
                  name={`arrow-${i}`}
                  style={{
                    width: 66,
                    textAlign: "center",
                    fontSize: 44,
                    color: C.accent,
                    opacity: interpolate(frame, [at + 40, at + 56], [0, 1], {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                    }),
                  }}
                >
                  ›
                </Interactive.Div>
              ) : null}
            </Interactive.Div>
          );
        })}
      </Interactive.Div>

      <Interactive.Div
        name="CompilerNote"
        style={{
          marginTop: 100,
          fontFamily: MONO,
          fontSize: 46,
          color: C.muted,
          opacity: interpolate(frame, [340, 365], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        就像编译器：AST → IR → 目标代码
      </Interactive.Div>

      <Interactive.Div
        name="Punchline"
        style={{
          marginTop: 34,
          fontSize: 56,
          fontWeight: 600,
          color: C.ink,
          opacity: interpolate(frame, [410, 435], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        在 IR 层拦截缺陷 —— 而不是等综合之后才发现
      </Interactive.Div>
    </AbsoluteFill>
  );
};
