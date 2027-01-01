// Reviewed narration cues. S1 for the test, scale, crew and sealing. S1/S2 for well control.
// Format: spoken sentence, then action / exact spoken word / screen text. No clock estimates.
export const passages = [
  [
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
];
