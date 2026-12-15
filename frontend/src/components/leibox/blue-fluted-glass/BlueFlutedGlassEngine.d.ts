import type { MotionOptions, MotionController } from "./motion-runtime";
export type BlueFlutedGlassOptions = MotionOptions & {
  palette?: "blue" | "champagne";
  hideLogo?: boolean;
  interactive?: boolean;
};
export function mountBlueFlutedGlass(target: HTMLElement, options?: BlueFlutedGlassOptions): MotionController;
