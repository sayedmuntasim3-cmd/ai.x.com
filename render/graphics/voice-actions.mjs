// Reviewed predicate examples. A label selects a family of motions. The
// bracket marks its first audible action. Never learn from a render's score.
import {approvedCorrections,reviewedVocabulary} from "./action-feedback.mjs";
export const initialActions={
  partial:["[collapsed] into","[fell] into","[dropped] into","[caved] into"],
  descend:["[dropped]","[dropped] away","[fell]","[came] down"],
  enter:["was [pumped] into","was [diverted] into","was [discharged] into","was [routed] into","[flooded] into","[infiltrated]","[penetrated]","[inundated]","[burst] into","[spilled] inside","[gushed] into","[swept] into","[ran] into","[went] into","[pushed] into","was [flowing] into","[leaked] away into","[entered]","[enters]","[flowed] into","[flows] into","[poured] into","[rushed] into","[flooded]","[seeped] into","[leaked] into","[surged] into","[got] into","[spilled] into","[streamed] into","[made] its way into","[began] flowing into"],
  leave:["was [pumped] out of","was [drained] from","was [released] from","was [discharged] from","[escaped] out of","[rushed] from","[burst] from","[sprayed] from","[spilled] out of","began [gushing] from","[exited]","[left]","[escaped] from","[leaked] from","[leaked] out of","[flowed] out of","[flows] out of","[poured] out of","[poured] from","[rushed] out of","[drained] from","[drained] out of","[spilled] from","[gushed] from","[gushed] out of","[seeped] out of","[streamed] out of"],
  pass:["was [diverted] through","was [routed] through","[gushed] through","[surged] through","[seeped] through","[travelled] through","[traveled] through","[passed] through","[flowed] through","[flows] through","[ran] through","[moved] through","[rushed] through","[streamed] through","[poured] through","was [pumped] through"],
  across:["[ran] across","[flowed] across","[spread] across","[went] out across","[swept] across"],
  sag:["[sagged]","[sags]","[bowed] downward","[bent] down","[bent] downward","[deflected] downward","[deflected] downwards","[drooped]"],
  buckle:["[buckled] and moved off center","[buckled]","[buckles]","[bowed] sideways under compression","[buckled] sideways"],
  separate:["[broke]","[snapped]","[ruptured]","[broke] apart","[parted]","[tore] apart","[split] in two","[broke] in two"],
  fracture:["[split] along the seam","[split] along the weld","[cracked]","[fractured]","[developed] a crack","[developed] cracks","[split] open"],
  extend:["[stretched]","[elongated]","[lengthened]","[grew] longer","[expanded] lengthwise"],
  shorten:["[contracted]","[shortened]","[grew] shorter","[shrank] lengthwise"],
  hoist:["was [lifted]","was [raised]","was [hoisted]","was [lifted] into place","was [hoisted] into place","was [jacked] up","was [raised] into position"],
  lower:["was [lowered]","was [lowered] into place","was [lowered] into position","was [let] down"],
  lateral:["[shifted] sideways","[slid] sideways","[moved] laterally","[shifted] laterally","[moved] sideways"],
  settle:["[settled]","[sank]","[subsided]","[settled] downward"],
  reject:["was expected to fail","almost failed","did not move","might collapse","was tested","stopped flowing into","was repaired","was under pressure","remained intact","was inspected","seemed to move","appeared to crack"]
};

export const actions=reviewedVocabulary(initialActions,approvedCorrections);
