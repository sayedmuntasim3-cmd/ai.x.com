/**
 * A card that was given a picture kept its card's name ("kinetic-type"), so a photograph with no word on it was read as a text page "too quick
 * to read" (Deepwater 51599706635: 8 photographs) and was missing from the pictures. A picture is named as a picture; words on it keep the name.
 * Pure (browser + Node). @param {any[]} video changed in place @returns {number} how many were renamed
 */
export function nameWornPictures(video) {
  let n = 0;
  for (const v of video ?? []) {
    if (v?.type !== "clip" || !v.url || !["title", "quote", "document", "kinetic-type"].includes(v.shotType)) continue;
    if (String(v.text ?? "").trim() || String(v.title ?? "").trim() || v.graphic || v.map || v.chart || v.counter || v.moment || v.chapterTitle) continue;
    v.shotType = "archival-video"; n += 1;
  }
  return n;
}
