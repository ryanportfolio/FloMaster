// Worker entry for /residential: cuts and packs the house engraving off the main thread.
import { pack } from "./pack.mjs";

self.onmessage = ({ data }) => {
  const sheet = pack(data);
  self.postMessage(sheet, [sheet.data]);
};
