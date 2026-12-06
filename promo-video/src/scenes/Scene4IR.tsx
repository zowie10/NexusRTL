import { AbsoluteFill, Easing, Interactive, interpolate, staticFile, useCurrentFrame } from "remotion";
import { CanvasImage } from "remotion";
import { C, EASE, FONT } from "../theme";

// ir-editor.png 原图 825x1618，标题行在图中的纵向比例（用于高亮圈定位）
const RINGS = [
  { frac: 0.099, tag: "①", at: 60 },
  { frac: 0.232, tag: "②", at: 95 },
  { frac: 0.364, tag: "③", at: 130 },
  { frac: 0.499, tag: "④", at: 165 },
  { frac: 0.626, tag: "⑤", at: 200 },
  { frac: 0.78, tag: "⑤", at: 200 },
];

const ROWS = [
  { tag: "①", name: "接口定义", en: "Interface", at: 60 },
  { tag: "②", name: "时序与状态迁移", en: "Timing & FSM", at: 95 },
  { tag: "③", name: "控制与数据流", en: "Control & Data Flow", at: 130 },
  { tag: "④", name: "边界约束条件", en: "Constraints", at: 165 },
  { tag: "⑤", name: "注释与异常逻辑", en: "Notes / Exception", at: 200 },
];

const IMG_W = 460;
const IMG_H = 900;

export const Scene4IR: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill
      style={{
        backgroundColor: C.bg,
        fontFamily: FONT,
        padding: "130px 150px",
        flexDirection: "row",
        alignItems: "center",
        gap: 120,
      }}
    >
      <Interactive.Div name="LeftCol" style={{ flex: "1 1 0", maxWidth: 1000 }}>
        <Interactive.Div
          name="Kicker"
          style={{
            fontSize: 44,
            color: C.accent,
            letterSpacing: 4,
            opacity: interpolate(frame, [0, 20], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          四维 IR · 可审查的中间表示
        </Interactive.Div>

        <Interactive.Div
          name="Title"
          style={{
            marginTop: 30,
            fontSize: 84,
            fontWeight: 700,
            color: C.ink,
            lineHeight: 1.3,
            opacity: interpolate(frame, [10, 34], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
            translate: `0px ${interpolate(frame, [10, 38], [26, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: Easing.bezier(...EASE),
            })}px`,
          }}
        >
          每一项，
          <br />
          都可查、可改、可确认
        </Interactive.Div>

        <Interactive.Div name="DimRows" style={{ marginTop: 56 }}>
          {ROWS.map((row) => (
            <Interactive.Div
              key={row.name}
              name={`row-${row.name}`}
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 26,
                marginBottom: 26,
                opacity: interpolate(frame, [row.at, row.at + 16], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
                translate: `${interpolate(frame, [row.at, row.at + 18], [22, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: Easing.bezier(...EASE),
                })}px 0px`,
              }}
            >
              <Interactive.Div
                name={`tag-${row.tag}`}
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 12,
                  border: `2px solid ${C.accent}`,
                  color: C.accent,
                  fontSize: 30,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {row.tag}
              </Interactive.Div>
              <Interactive.Div name={`name-${row.name}`} style={{ fontSize: 52, fontWeight: 600, color: C.ink }}>
                {row.name}
              </Interactive.Div>
              <Interactive.Div name={`en-${row.en}`} style={{ fontSize: 34, color: C.faint }}>
                {row.en}
              </Interactive.Div>
            </Interactive.Div>
          ))}
        </Interactive.Div>
      </Interactive.Div>

      <Interactive.Div
        name="ShotFrame"
        style={{
          width: IMG_W + 36,
          padding: 18,
          borderRadius: 24,
          border: `2px solid ${C.panel2}`,
          backgroundColor: C.panel,
          opacity: interpolate(frame, [0, 24], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: `0px ${interpolate(frame, [0, 480], [0, -16], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })}px`,
          scale: interpolate(frame, [0, 480], [1, 1.03], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        <Interactive.Div name="ShotInner" style={{ position: "relative", width: IMG_W, height: IMG_H }}>
          <CanvasImage
            src={staticFile("ir-editor.png")}
            fit="fill"
            style={{ width: IMG_W, height: IMG_H, borderRadius: 12 }}
          />
          {RINGS.map((ring, i) => (
            <Interactive.Div
              key={i}
              name={`ring-${ring.tag}-${i}`}
              style={{
                position: "absolute",
                left: -6,
                right: -6,
                top: ring.frac * IMG_H - 34,
                height: 68,
                borderRadius: 14,
                border: `3px solid ${C.accent}`,
                opacity: interpolate(frame, [ring.at, ring.at + 14], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            />
          ))}
        </Interactive.Div>
      </Interactive.Div>
    </AbsoluteFill>
  );
};
