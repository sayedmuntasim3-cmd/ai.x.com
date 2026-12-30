// Store only synthetic, reviewed examples in version control. A film can
// nominate a time for review but never grants itself a training label.
export const approvedCorrections=[
  {label:"pass",predicate:"[coursed] through",positive:"Water coursed through the breach.",negative:"Water nearly coursed through the breach."},
  {label:"enter",predicate:"[filtered] into",positive:"Groundwater filtered into the tunnel.",negative:"Groundwater was filtered into samples."},
  {label:"leave",predicate:"[dripped] from",positive:"Oil dripped from the valve.",negative:"The price of oil dripped from the chart."},
  {label:"lateral",predicate:"[slipped] sideways",positive:"The girder slipped sideways.",negative:"The girder might have slipped sideways."},
  {label:"buckle",predicate:"[bowed] out of line",positive:"The brace bowed out of line.",negative:"The brace never bowed out of line."}
];

export function reviewedVocabulary(base,records){
  const rows=structuredClone(base);
  for(const {label,predicate,positive,negative} of records){
    if(!Object.hasOwn(rows,label)||label==="reject"||!/^([a-z]+ )*\[[a-z]+\]( [a-z]+)*$/.test(predicate)||
      !positive?.toLowerCase().includes(predicate.replace(/[\[\]]/g,""))||!negative||positive===negative)
      throw Error("Review needs a known action and contrasting examples");
    rows[label].push(predicate);
  }
  return rows;
}
