// @ts-nocheck
// Edge build: only the extractors the retained providers actually use.
//   reanime       -> FlixCloud
//   anikoto       -> megaplay (HLS; node:vm replaced with a Function body)
// The remaining upstream extractors (byse, datasv, nova, vidplay, vidmoly,
// voe) only serve providers that are not ported here, so they are not shipped.
import { canExtractMegaPlay, extractMegaPlay } from "./megaplay.js";

export { extractFlixcloud } from "./flixcloud.js";
export { canExtractMegaPlay, extractMegaPlay, extractMegaPlayDetails } from "./megaplay.js";

const videoExtractors = [
  { name: "megaplay", matches: canExtractMegaPlay, extract: extractMegaPlay },
];

export function findVideoExtractor(url) {
  return videoExtractors.find((extractor) => extractor.matches(url)) ?? null;
}
