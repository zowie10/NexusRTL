import { Composition, Folder } from "remotion";
import { PromoVideo } from "./PromoVideo";
import { Scene1Pain } from "./scenes/Scene1Pain";
import { Scene2Product } from "./scenes/Scene2Product";
import { Scene3Pipeline } from "./scenes/Scene3Pipeline";
import { Scene4IR } from "./scenes/Scene4IR";
import { Scene5Quality } from "./scenes/Scene5Quality";
import { Scene6Contact } from "./scenes/Scene6Contact";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="NexusRTLPromo"
        component={PromoVideo}
        durationInFrames={2330}
        fps={30}
        width={1920}
        height={1080}
      />
      <Folder name="NexusRTLPromo-Scenes">
        <Composition id="Scene1-Pain" component={Scene1Pain} durationInFrames={240} fps={30} width={1920} height={1080} />
        <Composition id="Scene2-Product" component={Scene2Product} durationInFrames={300} fps={30} width={1920} height={1080} />
        <Composition id="Scene3-Pipeline" component={Scene3Pipeline} durationInFrames={540} fps={30} width={1920} height={1080} />
        <Composition id="Scene4-IR" component={Scene4IR} durationInFrames={480} fps={30} width={1920} height={1080} />
        <Composition id="Scene5-Quality" component={Scene5Quality} durationInFrames={420} fps={30} width={1920} height={1080} />
        <Composition id="Scene6-Contact" component={Scene6Contact} durationInFrames={420} fps={30} width={1920} height={1080} />
      </Folder>
    </>
  );
};
