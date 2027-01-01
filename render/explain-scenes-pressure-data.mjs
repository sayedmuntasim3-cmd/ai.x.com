// Reviewed narration cues. S1 for the test, scale, crew and sealing. S1/S2 for well control.
// Format: spoken sentence, then action / exact spoken word / screen text. No clock estimates.
export const passages = [
  [
    ["Eleven men died.", ["count", "Eleven", "Eleven lives lost"]],
    ["Hours earlier, the crew ran a test to see if the well was safe.", ["panel", "test", "Well safety test"]],
    ["The test said it was not.", ["warning", "not", "Conflicting readings"]],
    ["They decided it was.", ["accepted", "decided", "Crew decision • Safe"]],
    ["How did experienced people read a warning and talk themselves out of it?", ["question", "warning", "Why dismiss the warning?"]],
    ["One of the men at that test was Jason Anderson.", ["name", "Jason", "Jason Anderson"]],
  ],
  [
    ["At about nine forty-five, mud began shooting out of the drill floor.", ["fountain", "mud", "Mud erupts on the drill floor"]],
    ["Then came gas.", ["mist", "gas", "Gas spreads across the deck"]],
    ["Then the gas found a spark.", ["spark", "spark", "Ignition"]],
    ["The last line of defense, a five-story machine on the sea floor, failed to shut the well.", ["gap", "failed", "The well stays open"]],
  ],
  [
    ["The well went down another thirteen thousand feet below the sea floor, into rock holding oil and gas under dangerous pressure.", ["section", "well", "Water • 5,000 ft"], ["bed", "thirteen", "Rock • 13,000 ft"], ["pool", "oil", "Oil and gas"]],
    ["So what exactly were they holding back, a mile of water and two and a half miles of rock below their feet?", ["depth", "holding", "Pressure below the seabed"]],
    ["Drilling a well like this is a constant battle with pressure.", ["balance", "pressure", "Pressure in the well"]],
    ["The oil and gas want to rush up.", ["push", "rush", "Oil and gas push up"]],
    ["The crew holds them down with heavy drilling mud filling the well.", ["weight", "mud", "Heavy drilling mud"]],
    ["The weight of that column of mud pushes back against the pressure in the rock.", ["counter", "pushes", "Mud pushes back"]],
  ],
  [
    ["Think of a bottle of soda.", ["bottle", "bottle", "Soda under pressure"]],
    ["While the cap is on, the gas stays dissolved and calm.", ["capOn", "cap", "Gas stays dissolved"]],
    ["Loosen the cap even a little, and bubbles rise.", ["turn", "cap", "Loosen the cap"], ["fizz", "bubbles", "Bubbles rise"]],
    ["Loosen it fast, and the drink sprays out of the bottle.", ["openCap", "fast", "Rapid release"], ["spray", "sprays", "Liquid sprays out"]],
    ["A deep oil reservoir is like that bottle, but at a scale that is hard to imagine.", ["returnWell", "reservoir", "From bottle to reservoir"]],
    ["The heavy mud is the cap.", ["lid", "mud", "Mud acts as the cap"]],
    ["As long as the mud is heavy enough, the oil and gas stay put.", ["hold", "stay", "Pressure held in balance"]],
  ],
  [
    ["If the pressure in the well drops below the pressure in the rock, oil and gas start to slip in.", ["loss", "drops", "Well pressure falls"], ["entry", "slip", "Gas enters the well"]],
    ["Drillers call that a kick.", ["kick", "kick", "A kick"]],
    ["A kick is not a disaster if it is caught early.", ["early", "early", "If caught early"]],
    ["The crew can close valves, pump heavier mud, and push the gas back.", ["valves", "valves", "Close the valves"], ["dense", "heavier", "Pump heavier mud"], ["reverse", "push", "Push gas back"]],
    ["But a kick that goes unnoticed grows.", ["miss", "unnoticed", "If missed • Gas keeps rising"]],
    ["Gas expands enormously as it rises, because the pressure around it falls.", ["expand", "expands", "Gas expands"], ["fall", "falls", "Less pressure above"]],
    ["Gas that occupies a small space two miles down can fill a huge volume at the surface.", ["small", "small", "At depth"], ["large", "surface", "Near the surface"]],
    ["That is a blowout.", ["breakout", "blowout", "Blowout"]],
    ["And once it reaches the rig, it is a cloud of flammable gas surrounded by engines, lights and electrical equipment.", ["vapour", "cloud", "Flammable gas"], ["motors", "engines", "Engines"], ["lamps", "lights", "Lights and electrical equipment"]],
  ],
  [
    ["When the drilling is finished, the well is sealed so it can be left safely and later turned into a production well.", ["seal", "finished", "Preparing to seal the well"]],
    ["Steel pipe called casing lines the hole.", ["lining", "casing", "Steel casing"]],
    ["Cement is pumped down to seal the bottom and the gap around the casing.", ["grout", "Cement", "Cement at the base"], ["annulus", "gap", "Cement around the casing"]],
    ["Then the heavy mud is replaced with lighter seawater.", ["replace", "seawater", "Lighter seawater replaces mud"]],
    ["That last step is the dangerous one.", ["risk", "dangerous", "Less weight above"]],
    ["Once the heavy mud is gone, only the cement and mechanical seals are holding the oil and gas down.", ["only", "seals", "Cement and mechanical seals"]],
    ["That is what they were holding back: oil and gas under huge pressure, held in place because the rock below their feet was a sealed bottle, two and a half miles deep.", ["below", "pressure", "Pressure below the seal"]],
  ],
  [
    ["So how do you know that the seal you cannot see is really holding?", ["hidden", "seal", "Is the seal holding?"]],
    ["The crew must be sure the cement worked.", ["check", "crew", "Check the seal from above"]],
    ["Engineers talk about barriers.", ["layers", "barriers", "Well barriers"]],
    ["A barrier is anything that stands between the oil and gas in the rock and the people on the rig.", ["between", "between", "Between reservoir and rig"]],
    ["Cement at the bottom of the well is a barrier.", ["base", "Cement", "Cement at the bottom"]],
    ["A mechanical seal at the top of the casing is a barrier.", ["mechanical", "seal", "Seal at the casing head"]],
    ["The heavy mud is a barrier.", ["heavy", "mud", "Heavy mud"]],
    ["The crew watching the well is a barrier.", ["watch", "crew", "Crew monitoring the well"]],
    ["And the blowout preventer on the sea floor is the last barrier of all.", ["last", "preventer", "Blowout preventer"]],
  ],
  [
    ["That same evening, hours before the explosion, managers from both companies were on the rig, praising its safety record.", ["visit", "managers", "Management visit"], ["record", "safety", "Safety record"]],
    ["Why was anyone drilling in water a mile deep in the first place?", ["shore", "drilling", "Why drill so deep?"]],
    ["Because the easy oil was gone.", ["spent", "gone", "Easy oil depleted"]],
    ["The big new discoveries were far offshore, under deep water and miles of rock, where one wrong reading could kill a crew.", ["offshore", "offshore", "Farther offshore"]],
    ["On the night of April twentieth, there were about one hundred and twenty-six people on board.", ["aboard", "hundred", "About 126 aboard"]],
  ],
  [
    ["When the crew finally realized what was happening, the gas was already rising fast.", ["climb", "gas", "Gas rising fast"]],
    ["They did act.", ["response", "act", "Crew response"]],
    ["Mud was routed to a device on the rig called a mud gas separator, instead of being sent overboard into the sea.", ["routeMud", "routed", "Mud diverted"], ["unit", "separator", "Mud gas separator"]],
    ["At about nine forty-one, they closed one of the blowout preventer's rubber seals around the pipe, and a few minutes later another set of rams.", ["rubber", "seals", "Rubber seal closed"], ["rams", "rams", "Rams activated"]],
    ["It was an assistant driller, Steve Curtis, on the rig floor.", ["floor", "floor", "Drill floor"]],
    ["The well is blown out.", ["eruption", "blown", "Well blown out"]],
    ["We have mud going to the crown.", ["crown", "mud", "Mud reaches the crown"]],
    ["Ezell asked whether they had it shut in.", ["uncertain", "whether", "Is the well shut in?"]],
    ["Jason is shutting it in now, Curtis said.", ["attempt", "shutting", "Attempt to shut in"]],
    ["Randy, we need your help.", ["help", "help", "Outcome • The well stayed open"]],
  ],
];

// S1. The panel has no numerical pressure scale. Depth is measured from
// the surface to the seabed and then from the seabed to the reservoir.
export const sectionData = {
  water: 5000, rock: 13000, lost: 11, aboard: 126,
  readings: ["HIGH","ZERO"]
};
