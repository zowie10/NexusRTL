import { AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame } from "remotion";
import { C, EASE, FONT } from "../theme";

const CARDS = [
  { big: "24", unit: "条", label: "静态检查规则", sub: "悬空 / 复位 / CDC / 握手 / 位宽…", at: 70 },
  { big: "0", unit: "Token", label: "本地规则引擎", sub: "不调 LLM，纯 Python 检查", at: 115 },
  { big: "1", unit: "键", label: "自动修复闭环", sub: "方案采纳 → IR 即时更新", at: 160 },
];

export const Scene5Quality: React.FC = () => {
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
          fontSize: 100,
          fontWeight: 700,
          color: C.ink,
          opacity: interpolate(frame, [0, 22], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: `0px ${interpolate(frame, [0, 28], [30, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(...EASE),
          })}px`,
        }}
      >
        把缺陷，
        <span style={{ color: C.accent }}>挡在 RTL 生成之前</span>
      </Interactive.Div>

      <Interactive.Div name="Cards" style={{ display: "flex", gap: 44, marginTop: 100 }}>
        {CARDS.map((card) => (
          <Interactive.Div
            key={card.label}
            name={`card-${card.label}`}
            style={{
              flex: 1,
              borderRadius: 22,
              border: `2px solid ${C.panel2}`,
              backgroundColor: C.panel,
              padding: "48px 44px",
              opacity: interpolate(frame, [card.at, card.at + 16], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
              translate: `0px ${interpolate(frame, [card.at, card.at + 22], [30, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
                easing: Easing.bezier(...EASE),
              })}px`,
            }}
          >
            <Interactive.Div name={`big-${card.big}`} style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <Interactive.Div style={{ fontSize: 120, fontWeight: 700, color: C.accent, lineHeight: 1 }}>
                {card.big}
              </Interactive.Div>
              <Interactive.Div style={{ fontSize: 40, color: C.muted }}>{card.unit}</Interactive.Div>
            </Interactive.Div>
            <Interactive.Div
              name={`label-${card.label}`}
              style={{ marginTop: 30, fontSize: 50, fontWeight: 600, color: C.ink }}
            >
              {card.label}
            </Interactive.Div>
            <Interactive.Div name={`sub-${card.label}`} style={{ marginTop: 16, fontSize: 32, color: C.muted, lineHeight: 1.5 }}>
              {card.sub}
            </Interactive.Div>
          </Interactive.Div>
        ))}
      </Interactive.Div>

      <Interactive.Div
        name="TrustLine"
        style={{
          marginTop: 100,
          fontSize: 48,
          color: C.muted,
          opacity: interpolate(frame, [250, 275], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        不信任大模型 —— 交付校验 Fail-Fast，仿真波形自检，通过了才算数
      </Interactive.Div>

      <Interactive.Div
        name="ProgressBar"
        style={{
          marginTop: 46,
          height: 10,
          borderRadius: 5,
          background: C.panel2,
          overflow: "hidden",
        }}
      >
        <Interactive.Div
          name="ProgressFill"
          style={{
            height: "100%",
            width: `${interpolate(frame, [280, 400], [0, 100], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: Easing.bezier(...EASE),
            })}%`,
            background: C.accent,
            borderRadius: 5,
          }}
        />
      </Interactive.Div>
    </AbsoluteFill>
  );
};
