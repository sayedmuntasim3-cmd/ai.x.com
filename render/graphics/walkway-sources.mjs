// A matched place name is insufficient evidence for a particular building.
// The first automatic review also let a rejected image return through moments.
export function unrelatedWalkwaySource(v, subject) {
  if (v?.owner || v?.locked || !/\bhyatt\b/i.test(subject ?? "")) return false;
  const title = [v?.sourceTitle, v?.title, v?.url].join(" ").replace(/[_+]/g," ");
  return /frimärke|philatelic|filatelistiska|postage stamp|old hospital,? fort scott|digital sketch of skywalk design with curving footpath/i.test(title);
}

export function acceptedMoments(pack,bad,subject) {
  if (!Array.isArray(pack?.moments)) return pack;
  return {...pack, moments:pack.moments.filter(m => !bad.has(m.url) && !unrelatedWalkwaySource(m, subject))};
}
