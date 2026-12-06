import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Scene1Pain } from "./scenes/Scene1Pain";
import { Scene2Product } from "./scenes/Scene2Product";
import { Scene3Pipeline } from "./scenes/Scene3Pipeline";
import { Scene4IR } from "./scenes/Scene4IR";
import { Scene5Quality } from "./scenes/Scene5Quality";
import { Scene6Contact } from "./scenes/Scene6Contact";

export const PromoVideo: React.FC = () => {
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={240} name="S1 痛点">
        <Scene1Pain />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />
      <TransitionSeries.Sequence durationInFrames={300} name="S2 产品亮相">
        <Scene2Product />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />
      <TransitionSeries.Sequence durationInFrames={540} name="S3 流水线">
        <Scene3Pipeline />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />
      <TransitionSeries.Sequence durationInFrames={480} name="S4 IR 表格">
        <Scene4IR />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />
      <TransitionSeries.Sequence durationInFrames={420} name="S5 质量闭环">
        <Scene5Quality />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 14 })} />
      <TransitionSeries.Sequence durationInFrames={420} name="S6 联系方式">
        <Scene6Contact />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};
