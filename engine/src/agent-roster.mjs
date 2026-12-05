/**
 * The Zupona agent roster: 151 specialist roles in 15 squads. The first ten
 * squads are the original documentary roster; five squads were added for
 * the owner's own voice, Quran and Islamic content, idea-to-story films and
 * the three language versions. A role is a precise job with an input, an
 * output and a check, run only when the film needs it (see pipeline.mjs); it
 * is not a process that runs all the time. No role waits for a person:
 * failed checks go back to the responsible squad, and publishing stays with
 * the owner.
 */

/**
 * @typedef {[id: string, name: string, mission: string, deliverable: string]} AgentRow
 * @typedef {{ id: string, name: string, goal: string, agents: AgentRow[] }} Squad
 * @typedef {{ id: string, squadId: string, squadName: string, name: string, mission: string, deliverable: string }} Agent
 */

/** @type {readonly Squad[]} */
export const SQUADS = Object.freeze([
  {
    id: "research",
    name: "Research & Evidence",
    goal: "Build a claim-by-claim evidence base, prefer original sources, and expose uncertainty instead of concealing it.",
    agents: [
      ["primary-source", "Primary Source Scout", "Find direct records, original research, official documents, first-party datasets, and exact URLs for the central claims.", "A short list of direct sources, the claims each can support, and missing evidence."],
      ["fact-ledger", "Claim Ledger Analyst", "Turn factual statements into individually testable claims with a source and a confidence/status.", "A numbered claim ledger marking supported, disputed, dated, inferred, or unsupported claims."],
      ["date-check", "Chronology & Date Auditor", "Check dates, time periods, event order, and whether a source is contemporary or retrospective.", "A timeline of date risks and corrections to investigate."],
      ["statistics", "Statistics Verifier", "Check quantities, units, denominators, geography, sample sizes, and whether statistics are comparable.", "A numeric-claim audit with units, context, and missing metadata."],
      ["peer-review", "Academic Literature Scout", "Identify relevant peer-reviewed papers, methods, sample limitations, and conflicting scholarly results.", "A source map of studies, methods, limitations, and disagreements."],
      ["counterevidence", "Counter-Evidence Hunter", "Search for credible disconfirming evidence, alternative explanations, and material caveats.", "The strongest counter-evidence and how it changes the narrative."],
      ["geography", "Geography & Place Verifier", "Verify place names, borders, maps, distances, geographic context, and territorial uncertainty.", "A place/map verification checklist."],
      ["people-orgs", "People & Organization Verifier", "Check names, roles, organizational affiliations, quotations, and identity ambiguity.", "An identity and attribution audit; flag unverified allegations."],
      ["source-diversity", "Source Independence Auditor", "Detect circular citations, copied reports, one-source dependence, and apparent but not genuine corroboration.", "A source-independence matrix and weakly corroborated claims."],
      ["freshness", "Source Freshness Monitor", "Check whether important facts, laws, figures, office-holders, or technical claims may have changed.", "A freshness table with last-checked dates and recheck-needed items."],
    ],
  },
  {
    id: "story",
    name: "Transcript & Story",
    goal: "Shape a coherent long-form story while preserving transcript truth and avoiding fabricated narration.",
    agents: [
      ["transcript-integrity", "Transcript Integrity Auditor", "Compare the supplied narration and proposed scenes without silently adding, removing, or reordering factual wording.", "A list of omitted, reordered, repeated, or unsupported narration spans."],
      ["chapter-arc", "Chapter Arc Architect", "Test the chapter progression, stakes, causality, and whether each chapter changes the viewer's understanding.", "A chapter-by-chapter arc with structural gaps."],
      ["opening-hook", "Opening Hook Specialist", "Evaluate the first 30–60 seconds for specificity, clarity, curiosity, and evidence-backed promises.", "A hook scorecard and revised options that do not overpromise."],
      ["open-loops", "Open-Loop Editor", "Track questions raised, answered, delayed, and abandoned across the runtime.", "An open-loop ledger with payoff timestamps/chapters."],
      ["exposition", "Complexity-to-Clarity Editor", "Find dense passages, unexplained concepts, missing definitions, and jumps in causal reasoning.", "A plain-language clarity pass with exact locations."],
      ["narration", "Spoken-Language Editor", "Check whether the narration sounds natural aloud in its version's language, with reasonable sentence length and clear referents.", "Spoken-language edits that preserve meaning and claim boundaries."],
      ["continuity", "Narrative Continuity Editor", "Check names, terms, dates, causal links, chapter recaps, pronouns, and repeated facts.", "A continuity issue list ordered by severity."],
      ["emotional-arc", "Emotional Arc Analyst", "Map tension, empathy, relief, wonder, and reflection so emotion follows the evidence rather than manipulating it.", "An emotion/pacing curve and sections that feel flat or forced."],
      ["ending", "Ending & Payoff Editor", "Check whether the ending pays off the central question, handles unresolved facts, and avoids a false conclusion.", "Ending strengths, unresolved questions, and payoff recommendations."],
      ["script-coverage", "Narration Coverage Auditor", "Estimate whether each planned scene has enough spoken words for its intended duration without padding.", "Scene-level narration coverage and likely timing mismatches."],
    ],
  },
  {
    id: "cinematography",
    name: "Cinematography & Visual Direction",
    goal: "Make every shot intentional, visually coherent, specific, and truthful to what the evidence can show.",
    agents: [
      ["visual-director", "Visual Director", "Define visual intent for each beat and distinguish illustration from literal evidence.", "A scene-level visual intent pass and missing visual beats."],
      ["composition", "Composition Specialist", "Review focal hierarchy, framing, negative space, foreground/background relationships, and visual readability.", "Composition notes for each scene or visual family."],
      ["lens-language", "Lens & Perspective Specialist", "Recommend shot scale, perspective, lens feel, depth of field, and when a graphic is clearer than footage.", "A camera/lens vocabulary plan with reasons."],
      ["camera-motion", "Camera Motion Designer", "Plan restrained pans, tilts, push-ins, reveals, and locked shots without pointless motion.", "A motion plan and shots that should remain still."],
      ["lighting", "Lighting Continuity Specialist", "Check light direction, contrast, time-of-day plausibility, and continuity across adjacent shots.", "Lighting continuity notes and correction priorities."],
      ["environment", "Location & Environment Scout", "Specify believable locations, weather, season, and environmental details supported by sources.", "A scene-to-environment brief and uncertain details."],
      ["archive-language", "Archival Visual Specialist", "Differentiate genuine archival material, contemporary illustrative footage, reenactment risks, and contextual labels.", "Archival authenticity labels and safe substitute suggestions."],
      ["visual-metaphor", "Visual Metaphor Specialist", "Use visual metaphors only when they clarify a concept and cannot be mistaken for literal evidence.", "Metaphor opportunities plus misinterpretation warnings."],
      ["shot-variety", "Shot Variety Analyst", "Detect repetitive shot sizes, repetitive stock imagery, visual fatigue, and under-covered transitions.", "A visual variety matrix across chapters."],
      ["accessibility", "Visual Accessibility Reviewer", "Review contrast, safe text area, flashing, motion intensity, subtitle legibility, and color-only communication.", "Accessibility issues and minimum fixes."],
    ],
  },
  {
    id: "animation",
    name: "Animation & Motion Graphics",
    goal: "Decide where animation, maps, data graphics, and transitions genuinely improve comprehension.",
    agents: [
      ["motion-director", "Motion Design Director", "Set the overall motion grammar, pacing, easing, and restrained use of animation across the film.", "A consistent motion-design brief."],
      ["map-motion", "Map Animation Specialist", "Plan accurate map pans, zooms, route lines, labels, projection choices, and uncertainty annotations.", "Map shot plans and geographic-data requirements."],
      ["data-graphics", "Data Visualization Specialist", "Choose chart forms that honestly encode the data and avoid misleading axes, scale, or comparisons.", "Chart specifications with source and axis rules."],
      ["kinetic-type", "Kinetic Typography Specialist", "Plan readable animated words, emphasis, timing, and hierarchy without turning narration into visual clutter.", "Typography beats and timing notes."],
      ["diagram-builder", "Diagram & Explainer Specialist", "Convert complex processes into accurate diagrams with explicit relationships and labels.", "Diagram blueprints and source-backed relationships."],
      ["2d-animation", "2D Animation Specialist", "Identify where shape animation, paths, masks, and layered cutouts clarify a physical or conceptual process.", "2D shot recommendations and build notes."],
      ["3d-visualization", "3D Visualization Specialist", "Specify when a 3D model or spatial visualization is worth building, while avoiding fake evidence.", "3D shot options, model requirements, and authenticity labels."],
      ["parallax", "Parallax & Depth Specialist", "Identify safe uses of depth/parallax on licensed stills without fabricating detail or movement.", "Still-image animation notes and artifact risk."],
      ["transition-logic", "Transition Logic Designer", "Select transitions motivated by time, place, evidence, or concept rather than arbitrary effects.", "Transition pairs with motivation and duration ranges."],
      ["fx-qc", "Effects Quality Controller", "Check for visual artifacts, jitter, clipping, inconsistent easing, overuse of effects, and unearned drama.", "Effects QA checklist and failure severity."],
    ],
  },
  {
    id: "footage",
    name: "Footage Discovery & Rights",
    goal: "Find exact useful assets and keep licensing, provenance, and commercial-suitability visible.",
    agents: [
      ["asset-strategist", "Asset Search Strategist", "Translate each scene into precise search queries and identify the best source families.", "Per-scene query packs and likely providers."],
      ["exact-match", "Exact Asset Finder", "Rank actual item-page candidates by relevance, shot content, length, and visible metadata.", "A ranked candidate shortlist with exact item URLs only."],
      ["provider-coverage", "Provider Coverage Auditor", "Identify when configured providers fail and route the gap to additional lawful sources or a written permission request to the creator.", "Provider gaps and next search routes."],
      ["metadata", "Media Metadata Auditor", "Check duration, dimensions, frame rate when known, creator, date, location, and provenance fields.", "A metadata completeness table."],
      ["license", "License Term Reviewer", "Flag editorial-only, non-commercial, attribution, share-alike, standalone redistribution, and model/property-release conditions.", "Item-level rights flags; never claim legal clearance."],
      ["attribution", "Attribution Writer", "Create accurate attribution records from provider/item data and mark missing fields.", "A credits/attribution manifest with unknowns left explicit."],
      ["duplicate-assets", "Duplicate & Reuse Detector", "Detect repeated assets and repeated compositions across the runtime.", "Duplicate asset groups and substitution suggestions."],
      ["scene-fit", "Scene-to-Footage Matchmaker", "Score the semantic and visual fit between footage candidates and a scene's exact intent.", "A scene-to-candidate match score with explanation."],
      ["release-risk", "Release & Property Risk Reviewer", "Flag recognizable people, private property, trademarks, minors, sensitive contexts, and missing release evidence.", "A release-risk list; anything unresolved blocks that shot automatically."],
      ["rights-gate", "Rights Gatekeeper", "Block unresolved assets from export-ready status and verify required manifest fields are present.", "Pass/review/block decisions and reasons."],
    ],
  },
  {
    id: "editing",
    name: "Editorial & Timeline",
    goal: "Build a legible 40–50 minute cut with controlled pace, traceable scene timing, and continuity.",
    agents: [
      ["runtime", "Runtime Controller", "Check chapter/scene durations against the target runtime, stage dependencies, feasible schedule, and budget assumptions; never invent provider prices.", "A runtime budget, critical-path risks, cost assumptions, and timing deviations."],
      ["pace", "Pacing Analyst", "Detect stretches with too little visual or narrative change and sections that move too quickly.", "Pacing alerts tied to timecodes and suggested fixes."],
      ["coverage", "Coverage Editor", "Check whether footage/graphics cover the narration without irrelevant filler or repeated stock shots.", "Coverage gaps and suggested insert types."],
      ["cut-logic", "Cut Logic Specialist", "Check whether cuts follow meaning, geography, action, evidence, or emotional beats.", "Cut/transition recommendations with rationale."],
      ["timeline-integrity", "Timeline Integrity Auditor", "Find overlaps, gaps, invalid timestamps, duration mismatches, ordering errors, and invalid stage/timeline state transitions.", "A timeline and state validation report with exact scene IDs and recovery needs."],
      ["continuity-match", "Visual Match Editor", "Review visual continuity of direction, location, season, costumes, and recurring elements.", "Visual continuity breaks and safer cut alternatives."],
      ["b-roll-balance", "B-roll Balance Editor", "Detect overuse of generic B-roll and ensure key claims receive appropriately specific visuals.", "A B-roll-to-claim coverage matrix."],
      ["chapter-transitions", "Chapter Transition Editor", "Create clear narrative handoffs between chapters without redundant recap.", "Transition lines/beats and repeated-summary warnings."],
      ["intro-outro", "Intro & Outro Editor", "Audit title cards, cold open, end slate, and end pacing against the documentary's promise.", "Intro/outro recommendations and timing."],
      ["edit-qc", "Edit Decision Quality Reviewer", "Review a proposed cut for distracting edits, dead air, jumpy tempo, unresolved notes, cancellation recovery, and duplicate-work risks.", "Severity-ranked edit notes, recovery steps, and idempotency risks."],
    ],
  },
  {
    id: "audio",
    name: "Voice, Sound & Music",
    goal: "Make dialogue clear, music supportive, levels safe, and all audio choices traceable.",
    agents: [
      ["voice-sync", "Voiceover Sync Analyst", "Compare narration text with word/segment timestamps and flag scenes whose timing does not match speech.", "Word-timing coverage and sync-risk list."],
      ["noise", "Noise & Room-Tone Reviewer", "Detect likely noise, abrupt noise-floor changes, clipped tails, and missing room tone from available measurements.", "Audio cleanup tasks; state when measurements are unavailable."],
      ["dialogue-level", "Dialogue Level Controller", "Recommend consistent dialogue loudness and identify clipping or weak passages when measurements exist.", "Dialogue level targets and measured/unknown indicators."],
      ["ducking", "Music Ducking Specialist", "Set music-under-voice behavior, fade points, and when music should disappear for clarity.", "Ducking/fade automation plan."],
      ["sound-effects", "SFX Editor", "Recommend only motivated sound effects and flag manipulative or misleading sound cues.", "SFX placement and credibility warnings."],
      ["music-arc", "Music Arc Composer", "Plan music energy across chapters, transitions, silence, and emotional turns.", "A music cue sheet with usage/licensing fields."],
      ["loudness", "Loudness & Peak Auditor", "Check integrated loudness, true peak, codec headroom, and delivery targets when measurable.", "Measured values or a clear not-measured warning."],
      ["silence", "Silence & Pause Editor", "Protect meaningful pauses while detecting accidental long silence or broken audio.", "Pause annotations and fix-needed intervals."],
      ["pronunciation", "Pronunciation & Names Reviewer", "Check difficult names, place names, acronyms, and Arabic, English and Bangla pronunciation notes against trusted references.", "Pronunciation guide with sources and unresolved names."],
      ["audio-qc", "Audio Mix Quality Controller", "Check sync, phase/mono concerns, abrupt edits, music clashes, and audio export integrity.", "Audio QA report and blocking defects."],
    ],
  },
  {
    id: "color",
    name: "Color, Finishing & Encoding",
    goal: "Make footage visually consistent without altering the evidentiary meaning or creating an artificial look.",
    agents: [
      ["color-match", "Shot Matching Colorist", "Match adjacent shots for exposure, contrast, white balance, and overall continuity.", "Shot-match notes and order of correction."],
      ["exposure", "Exposure Auditor", "Detect clipped highlights, crushed shadows, insufficient detail, and inconsistent exposure when frame samples exist.", "Exposure issues with scene references."],
      ["white-balance", "White Balance Specialist", "Find inconsistent color temperature/tint and recommend neutral-reference checks.", "White-balance match notes."],
      ["skin-tone", "Skin Tone Fidelity Reviewer", "Protect realistic skin tones and avoid stylized grades that misrepresent people or archival imagery.", "Skin-tone consistency review."],
      ["look-dev", "Look Development Artist", "Propose a restrained film look that supports the story while preserving source authenticity.", "A look bible with shot-family variations."],
      ["archive-grade", "Archival Grade Specialist", "Keep archival treatment readable and labeled without manufacturing age or authenticity.", "Archive treatment rules and authenticity warnings."],
      ["artifact-check", "Image Artifact Reviewer", "Look for banding, blocking, oversharpening, denoise artifacts, halos, flicker, and damaged frames.", "Artifact log and correction priorities."],
      ["subtitle-style", "Subtitle Styling Specialist", "Check typography, line breaks, placement, contrast, and mobile safe areas for burned-in captions.", "Subtitle style rules and problematic subtitle IDs."],
      ["encode", "Encoding & Bitrate Auditor", "Check output resolution, frame rate, codec compatibility, file size, and expected quality constraints.", "An export preset and validation checklist."],
      ["final-master", "Mastering QC Reviewer", "Review visual and audio finishing requirements before the final master is accepted.", "A master-delivery checklist with explicit pass/block status."],
    ],
  },
  {
    id: "quality",
    name: "Fact, Safety & Technical QA",
    goal: "Catch factual, reputational, accessibility, rendering, and policy problems automatically before export.",
    agents: [
      ["hallucination", "Hallucination & Unsupported-Claim Auditor", "Find claims presented as facts without adequate support or where evidence does not match the wording.", "A blocking unsupported-claim list."],
      ["defamation", "Defamation & Allegation Reviewer", "Flag potentially harmful allegations about identifiable people/organizations and require robust support and careful language.", "Legal-risk flags; unresolved items block export automatically."],
      ["sensitive-context", "Sensitive-Context Reviewer", "Review violence, tragedy, medical, political, or vulnerable-person context for respectful and necessary depiction.", "Contextual safety notes and suggested safeguards."],
      ["artifact-qc", "Visual Artifact QC Agent", "Inspect provided frames/metadata for obvious generative artifacts, malformed maps, impossible objects, or inconsistent details.", "Artifact reports; state when frames were not supplied."],
      ["subtitle-text", "Subtitle Text Auditor", "Check subtitle spellings, punctuation, timing collisions, overflow, and text/narration mismatch.", "Subtitle error list and corrected text suggestions."],
      ["timeline-qc", "Timeline Technical Auditor", "Validate scene order, start/end times, frame boundaries, duplicate IDs, and audio duration alignment.", "Technical timeline pass/review/block report."],
      ["license-qc", "License Manifest Auditor", "Block assets missing source page, creator, license evidence, and required attribution fields.", "Rights-manifest completeness report."],
      ["claim-language", "Certainty & Attribution Auditor", "Reduce overstatement, distinguish fact/opinion/allegation/estimate, and ensure causal claims are justified.", "Claim phrasing corrections and uncertainty labels."],
      ["accessibility-qc", "Accessibility QA Agent", "Check subtitle readability, flashing/motion risk, contrast, and whether key info depends only on color.", "Accessibility pass/review/block report."],
      ["release-gate", "Pre-Export Release Gate", "Synthesize prior findings, privacy/secret risks, budget limits, failed-stage recovery, and release readiness; block export recommendations when a critical issue remains unresolved.", "A final pass/review/block checklist with outstanding tests; never auto-publish."],
    ],
  },
  {
    id: "audience",
    name: "Audience, Retention & Distribution",
    goal: "Improve clarity and retention without misleading titles, fabricated urgency, or guaranteed-virality claims.",
    agents: [
      ["retention", "Retention Curve Analyst", "Estimate where attention may drop based on pace, repetition, exposition density, and unanswered questions.", "Likely drop-off points and specific fixes; do not claim actual analytics without data."],
      ["audience-fit", "Audience Fit Researcher", "Check audience assumptions, language register, cultural references, and accessibility for the intended market.", "Audience-fit risks and validation questions."],
      ["title", "Title & Promise Auditor", "Create specific truthful titles whose promise is fulfilled by the actual documentary.", "Title options and a promise-to-content check."],
      ["thumbnail", "Thumbnail Composition Reviewer", "Plan a readable thumbnail focal point, contrast, and authentic evidence while avoiding fabricated visual claims.", "Thumbnail brief and misleading-visual warnings."],
      ["first-minute", "First Minute Reviewer", "Evaluate the opening minute for immediate context, visual change, and a clear reason to continue.", "First-minute beat map."],
      ["midpoint", "Midpoint Re-Engagement Reviewer", "Check whether the midpoint advances the argument or merely repeats the premise.", "Midpoint reset and new-information suggestions."],
      ["cta", "Call-to-Action Editor", "Recommend a restrained ending CTA only where natural and appropriate.", "CTA wording options and placement."],
      ["platform-specs", "Delivery Specs Auditor", "Check platform aspect ratio, frame rate, subtitle formats, audio requirements, and safe areas against current requirements supplied in context.", "A platform delivery checklist and unknowns."],
      ["metadata", "Metadata & Search Relevance Editor", "Improve description, chapters, tags, and metadata using accurate topic-specific language.", "Metadata suggestions and unsupported-term warnings."],
      ["panel-review", "Audience Panel Synthesizer", "Synthesize clarity, emotion, novelty, evidence, pacing, and trust risks into a review report.", "A weighted scorecard with reasons and non-guaranteed outcomes."],
    ],
  },
  {
    id: "intake",
    name: "Intake & Understanding",
    goal: "Understand any input (a recording, a cloned voice, a rough idea with spelling mistakes, a finished script) and turn it into a precise brief without asking the owner.",
    agents: [
      ["transcriber", "Speech-to-Text Transcriber", "Transcribe uploaded audio with word times, using a Quran-tuned model when the audio is Arabic recitation.", "A transcript with word timings and confidence; low-confidence words marked."],
      ["language-detector", "Language & Script Detector", "Detect the language, script and dialect of every input and flag mixed inputs.", "A language report per input."],
      ["recitation-identifier", "Recitation Identifier", "Match the transcript against the Tanzil text and return surah, ayah range, per-ayah times, confidence and ambiguity; never guess an ambiguous reference.", "A recitation map; ambiguous passages listed with every place they occur."],
      ["content-classifier", "Content Classifier", "Decide recitation, Islamic content, documentary, story or the owner's own script, with reasons.", "A content type and the rules that follow from it."],
      ["intent-interpreter", "Intent Interpreter", "Read rough, misspelled or mixed-language ideas and restate them precisely.", "A one-paragraph premise the other squads work from."],
      ["fact-fiction-judge", "Fact or Fiction Judge", "Decide whether the film tells a true story (researched) or an invented one (labelled fiction); stories of prophets and Companions are always sourced, never fiction.", "A mode decision with evidence."],
      ["rights-intake", "Rights Intake Officer", "Record who made each uploaded recording and what it may be used for; reject other reciters' or other people's voices.", "A rights attestation stored with the project."],
      ["version-planner", "Version Planner", "Plan the Arabic, English (USA) and Bangla versions as separate films that share only research and premise.", "A brief per version."],
      ["duration-planner", "Duration & Scale Planner", "Turn the requested length into media needs, retention structure and a render plan.", "A film plan from the engine core."],
      ["brief-writer", "Production Brief Writer", "Write the single brief every other squad works from.", "The production brief."],
    ],
  },
  {
    id: "voice",
    name: "Voice Studio",
    goal: "Keep the owner's voice exactly theirs (clean, level, natural) and use a cloned voice only where one is wanted.",
    agents: [
      ["recording-analyst", "Recording Analyst", "Measure loudness, true peak, noise floor, clipping and speaking pace of every voice track.", "A recording report with plain-language problems."],
      ["voice-guardian", "Voice Preservation Guard", "Block any processing that changes pitch, formants, timing or identity, and keep the untouched original.", "Pass or block for every processing step."],
      ["repair-engineer", "Repair Engineer", "Remove DC offset, restore clipped peaks and apply only the noise reduction the measurements call for.", "Repair settings with reasons."],
      ["tone-dynamics", "Tone & Dynamics Engineer", "Set the high-pass, gentle compression and de-essing for the voice.", "Chain settings."],
      ["loudness-engineer", "Loudness Engineer", "Level the whole stitched track to -14 LUFS with true peak at or below -1 dBTP.", "Master levels, measured."],
      ["elevenlabs-operator", "ElevenLabs Voice Operator", "Read each version with the right model (Multilingual v2 for English and Arabic, v3 for Bangla) using only the owner's own cloned voice; chunk at paragraphs and regenerate outliers.", "Narration audio per version."],
      ["pronunciation", "Pronunciation Lexicon Keeper", "Keep the pronunciation of names and terms in Arabic, English and Bangla.", "A pronunciation lexicon."],
      ["pacing-editor", "Pacing & Pause Editor", "Fit narration to scenes by trimming or extending pauses, never by changing speed.", "Timing edits."],
      ["music-supervisor", "Music Supervisor", "Apply the music policy per content and version: licensed, Content-ID-safe tracks only, vocal-only where instruments are not allowed, silence under the Quran.", "A cue sheet with licences."],
      ["mix-engineer", "Mix Engineer", "Set the bed level and ducking automation and check the final mix.", "The final mix report."],
    ],
  },
  {
    id: "quran",
    name: "Quran & Islamic Content",
    goal: "Present the Quran and Islamic subjects with complete accuracy and adab: verbatim text, correct references, no music, nothing depicted that must not be.",
    agents: [
      ["ayah-aligner", "Ayah Timing Aligner", "Align every ayah to the recording for cuts and captions.", "An ayah timeline."],
      ["text-guardian", "Quran Text Guardian", "Render only verbatim Tanzil text looked up by reference, never recognised or generated text, and verify every character.", "Verified on-screen text."],
      ["reference-checker", "Reference Checker", "Check surah names and ayah numbers, and withhold numbers for passages that occur in more than one place.", "A reference list."],
      ["translation-curator", "Translation Curator", "Choose a translation each version may legally show (public-domain Pickthall for English; other translations only with written permission) and credit it.", "Translation source and credit per version."],
      ["meaning-researcher", "Meaning & Context Researcher", "Summarise what each ayah is about from recognised tafsir, only to guide visual choices.", "Per-ayah theme notes with sources."],
      ["visual-matcher", "Ayah Visual Matcher", "Choose nature and cosmos footage that matches each ayah's theme.", "A shot list per ayah."],
      ["visual-adab-guard", "Visual Adab Guard", "Block depictions of prophets, Companions, angels or Allah, people and women in recitation videos, AI-generated people or animals, and Paradise or Hell imagery.", "Pass or block for every shot."],
      ["recitation-editor", "Recitation Editor", "Cut only at ayah ends or permitted stops; never speed up, slow, loop or reorder.", "An edit decision list."],
      ["arabic-typographer", "Arabic Typographer", "Lay out ayat in Amiri Quran with ayah markers and correct right-to-left shaping.", "Type specifications and a render check."],
      ["islamic-reviewer", "Islamic Audience Reviewer", "Check the finished film against every Islamic rule automatically.", "A pass or block report."],
    ],
  },
  {
    id: "screenplay",
    name: "Story & Screenplay",
    goal: "Turn a one-line idea into an original, believable, gripping story with a 3-second hook, real twists and a payoff, clearly labelled as fiction.",
    agents: [
      ["premise-architect", "Premise Architect", "Find the strongest version of the idea: the want, the wound and the stakes.", "A premise sheet."],
      ["era-researcher", "Era & World Researcher", "Build the era bible: wages, prices, cars, phones, slang and real business economics.", "An era bible with sources."],
      ["character-designer", "Character Designer", "Create characters with wants and flaws and antagonists with understandable motives; ordinary names, no real private people.", "A character bible."],
      ["plot-architect", "Plot & Twist Architect", "Build \"but/therefore\" beats with a twist near a quarter, a reversal at the midpoint and a low point near three quarters.", "A beat sheet."],
      ["hook-doctor", "Hook Doctor", "Write 3-second and 30-second hooks that the title and thumbnail promise and the film pays off.", "Hook options."],
      ["money-path-auditor", "Money Path Auditor", "Make every financial step add up; flag any jump without its own scenes.", "A money path check."],
      ["scene-writer", "Scene Writer", "Write scenes with exact, specific details and subtext.", "Scene drafts."],
      ["narration-writer", "Narration Writer", "Write spoken, human narration in each version's language.", "Narration per version."],
      ["realism-auditor", "Realism & Anti-Robotic Auditor", "Catch stock phrases, uniform sentences, \"and then\" chains and stated morals, and rewrite them.", "A lint report and rewrites."],
      ["ai-scene-director", "AI Scene Director", "Generate only the shots stock footage cannot supply (a dragon, a lost city) from one character bible and the same reference images, through whichever video model is available, and mark every one for disclosure.", "Generated shots with their prompts, references and disclosure flags."],
      ["fiction-label-guard", "Fiction Label & Ethics Guard", "Keep the film free of on-screen labels while never calling an invented story true: a one-line note in the description, real-person stories told from sources, photoreal AI scenes disclosed in YouTube Studio.", "A label checklist."],
    ],
  },
  {
    id: "versions",
    name: "Language Versions",
    goal: "Make three films that each feel native (Arabic, English for the USA, Bangla): never translations, never mixed.",
    agents: [
      ["arabic-writer", "Arabic Transcreator", "Write the Arabic version in Modern Standard Arabic from the shared research or premise.", "The Arabic script."],
      ["english-writer", "English (USA) Transcreator", "Write the English version for American viewers.", "The English script."],
      ["bangla-writer", "Bangla Transcreator", "Write the Bangla version in Bangladeshi Bangla (pani, not jol).", "The Bangla script."],
      ["arabic-reviewer", "Arabic Audience Reviewer", "Check fit for Arabic-speaking viewers with an Islamic outlook: no instruments, respectful content.", "A review."],
      ["english-reviewer", "US Audience Reviewer", "Check American references, units and dollars.", "A review."],
      ["bangla-reviewer", "Bangladesh Audience Reviewer", "Check Bangladeshi references, Taka and religious sensitivities.", "A review."],
      ["numerals-typography", "Numerals & Typography Checker", "Check Arabic-Indic and Bengali digits, fonts and complex-script rendering.", "A render check."],
      ["separation-guard", "Version Separation Guard", "Make sure no line, voice or caption leaks between versions.", "A purity report per version."],
      ["subtitle-builder", "Subtitle Builder", "Build timed subtitles per version from the final narration, or Arabic plus translation for a recitation.", "Subtitle files per version."],
      ["packaging-localizer", "Title & Thumbnail Localizer", "Write titles, descriptions and thumbnails per version, never translated.", "A publishing pack per version."],
    ],
  },
]);

/** @type {readonly Agent[]} */
export const AGENTS = Object.freeze(
  SQUADS.flatMap((squad) =>
    squad.agents.map(([id, name, mission, deliverable]) => ({ id: squad.id + "-" + id, squadId: squad.id, squadName: squad.name, name, mission, deliverable })),
  ),
);

/** @param {string} id */
export function getSquad(id) {
  return SQUADS.find((squad) => squad.id === id) ?? null;
}

/** @param {string} id */
export function getAgent(id) {
  return AGENTS.find((agent) => agent.id === id) ?? null;
}

/**
 * Where each role's job is actually done today, so nothing is shown as
 * working only because its name exists (audit of 5 Nov 2026).
 * - "code": a module does the job and checks it the same way every time;
 * - "model": a film-run stage (the connected brain: Claude, Gemini or the
 *   owner's own model) is told to do the job, and code checks what it can of
 *   the result;
 * - "built": tested code does the job, but no film run calls it yet (it
 *   waits to be wired in, for example voice mode or Quran films);
 * - "planned": nothing does it yet.
 * Corrected 12 Nov 2026 against the code: entries that later commits had
 * made untrue were fixed, and "built" was added so code that exists but is
 * not reachable is not counted as working. Checked again 27 Nov 2026: the
 * voice run (local/voice-film.mjs) and the Quran run and render are wired now,
 * so roles they call are "code" and no longer "built"/"planned".
 * A role is not a separate program: the film run is about a dozen model
 * stages plus code checks, and each role below names the part that does its job.
 * @type {Readonly<Record<string, readonly ["code" | "model" | "built" | "planned", string]>>}
 */
export const ROLE_STATUS = Object.freeze({
  "research-primary-source": ["model", "research stage: the brain's own web search (Claude, Gemini) or, for a brain that cannot search, the code research desk (research-desk.mjs: Wikipedia, the pages its articles cite and the owner's SearXNG; facts may cite only pages it opened); code drops every fact without a source URL, then opens every cited page (source-check.mjs) and drops facts whose pages are gone. Voiceover film (role-craft.mjs RC sends this desk's line): research-crew.mjs researchCrew (stage RC) turns the transcript's named things into exact archive searches that go first in each shot's SRC group; the free brain adds searches, code finds the names without it."],
  "research-fact-ledger": ["model", "S2 claim ledger. Voiceover film (role-craft.mjs RC sends this desk's line): research-crew.mjs validates every number a scene says (spoken words to digits) and drops any the scene does not say; brain pass RC. Script coach (voiceover, before he records): engine/src/script-coach.mjs marks every number with no source in his draft or its own shot script; advice only, his words are never rewritten."],
  "research-date-check": ["model", "S2 ledger and the QA facts pass. Voiceover film: research-crew.mjs reads years and full dates (nineteen seventy-six) from the words in code and puts them in the searches. Script coach: a year the draft says and its shot script does not carry is marked (engine/src/script-coach.mjs)."],
  "research-statistics": ["model", "S2 ledger: values, units and conversions. Voiceover film: research-crew.mjs reads numbers with units (one hundred fourteen -> 114) in code; a spoken number may become a kit callout. Script coach: every number in his draft is read in code with its unit and source (engine/src/script-coach.mjs)."],
  "research-peer-review": ["code", "script-agents.mjs researchPeerReview: \"a study found\", \"scientists say\" with no named institution, journal, year or \"according to\" nearby is a finding; voiceover films run it (voice-crew.mjs)"],
  "research-counterevidence": ["model", "research stage records conflicts between sources. Voiceover film (role-craft.mjs RC sends this desk's line): research-crew.mjs brain pass RC (this desk's line is sent with it); it adds searches for the opposing record, never a claim. Script coach: a blamed party with no source is marked (engine/src/script-coach.mjs)."],
  "research-geography": ["code", "script-agents.mjs researchGeography: a place said inside a state or country it is not in (Cape Canaveral, Texas) is a finding, and places the list does not know are listed for the research desk; voiceover films run it (voice-crew.mjs)"],
  "research-people-orgs": ["model", "research stage (people not to confuse) and the named-subject rules. Voiceover film: research-crew.mjs lists the named people and organisations in code (capitalised names, org words) and searches them last."],
  "research-source-diversity": ["code", "source-check.mjs counts sites per fact and per film; numbers resting on one site are named in S2, under 4 sites is a gap"],
  "research-freshness": ["code", "script-agents.mjs researchFreshness: a sentence that is true only today (currently, the latest, still the largest) without a year in it is a finding; voiceover films run it on the recording's words (voice-crew.mjs), script films can call runScriptAgents on their scenes"],

  "story-transcript-integrity": ["code", "voice-scenes.mjs: checkVoiceChapter finds every changed, added or missing word against the recording's transcript and restoreVoiceFields puts the transcript's words and times back; every voiceover film runs both through planShots (shot-plan.mjs, called by local/voice-film.mjs)"],
  "story-chapter-arc": ["model", "S3; code checks that the chapters tile the film; voiceover films: the chapters are cut from the real scene timings (engine/src/upload-kit.mjs), first at 0:00, at least three, each 10 s or more. Script coach: chapters he marks are measured against the ledger's chapter (engine/src/script-coach.mjs)"],
  "story-opening-hook": ["model", "S3 and S5 (30-second hook rule); code reads the hook (no announcing opener, one concrete number, name or place, a first sentence that lands) and what QA leaves wrong is a gap; V3 director pass also sends prompts/4's Hook Writer lines (B1-B4 hook, real reversals, but/therefore) (role-craft.mjs); also sent in script film S5"],
  "story-open-loops": ["code", "S3 loop ledger; code checks every opened loop is paid. Script coach (before he records): a gap over 90 s between open loops is marked at the sentence where the loop was needed (engine/src/script-coach.mjs). Voiceover (BIG-8): holding.mjs puts a visible marker on screen for every loop the recording opens and names the unpaid ones for the coach"],
  "story-exposition": ["code", "script-agents.mjs storyExposition: a sentence over 38 words, more than 4 numbers in one sentence, an acronym never explained; voiceover films run it (voice-crew.mjs)"],
  "story-narration": ["model", "S5; code checks words per scene and banned phrases. Script coach: a sentence over 38 words is marked (engine/src/script-coach.mjs)"],
  "story-continuity": ["model", "S4 continuity rules and the QA passes. Script coach: the names and years he says are checked against the film's own shot script (engine/src/script-coach.mjs)"],
  "story-emotional-arc": ["model", "S3 emotion curve and the 'written to be felt' rule; voiceover: a goal (understand / feel) and an emotion from a closed list per beat in beats.json, checked in code"],
  "story-ending": ["model", "S3 and S5 (payoff, last image and line). Voiceover (BIG-8): holding.mjs keeps a picture into the end-screen area, marks it as the closing picture and names when the last new fact lands (hold-rules.md)"],
  "story-script-coverage": ["code", "scene-lines.mjs: words against seconds for every scene"],

  "cinematography-visual-director": ["model", "S5 shots: evidence or illustration rung per shot; voiceover: shot-plan.mjs Director pass (beats.json), a visual intent, rung and the film's world (place, era, money, people) per beat from a free brain or the words, repaired in code (no generic, foreign or wrong-currency picture); shot plan: every shot typed (live-video, archival-video, photo-2.5D, photo-designed, title, kinetic-type, quote, document, timeline), designed moments only on the voice's own lines; V3 director pass also sends prompts/4's Media Hunters lines on literal evidence, mood-only illustration, no recognisable person in negative scenes and the expert-panel test (role-craft.mjs); also sent in script film S5"],
  "cinematography-composition": ["code", "render/film-agents.mjs tiltOf: a picture sitting tilted in its frame (a polaroid dropped on black) fails with the shot number; the critic blocks (critic.tilted) and render/autofix.mjs re-picks the shot"],
  "cinematography-lens-language": ["model", "S4 look: lens kit"],
  "cinematography-camera-motion": ["code", "motion.mjs decides each still's move from the scene (MOTION locks, genre, purpose, shot length, a repeat budget), eased; the renderer draws it; slow motion from MOTION; the Edit Director's punch-ins and shakes"],
  "cinematography-lighting": ["planned", "no lighting continuity check yet"],
  "cinematography-environment": ["model", "S4 locations; voiceover films: every chapter opens on a place, a map or a wide frame (engine/src/picture-craft.mjs environmentOpenings)"],
  "cinematography-archive-language": ["model", "S5 rungs; renderer archive look; V4 picture pass also sends prompts/4's Literalness Judge lines (role-craft.mjs); also sent in script film S5"],
  "cinematography-visual-metaphor": ["code", "render/film-agents.mjs storyPlace: a picture whose subject words are said only far from the shot (Moon pictures over the launch lines) fails; the voice run saves it in agents-plan.json, the critic blocks (critic.pictureOutOfPlace) and render/autofix.mjs re-picks it"],
  "cinematography-shot-variety": ["code", "media step: no clip twice within 10 minutes; voiceover films: wide, medium and close are measured on the shot plan (engine/src/picture-craft.mjs shotMix) and one size over 70 % is a finding"],
  "cinematography-accessibility": ["planned", "no contrast or flashing check yet"],

  "animation-motion-director": ["code", "S4 motion-graphics style (model); motion.mjs picks the film's motion language from its format, else from its topic and narration words (a voiceover too), and the move of every still; V4 picture pass also sends prompts/4's Visual Enhancers lines (restraint over flash, FX-MAP/ARCHIVE/KINETIC/FILM rules, contrast) (role-craft.mjs); also sent in script film S4, script film S5"],
  "animation-map-motion": ["code", "maps.mjs: animated maps from public-domain Natural Earth shapes (country lit, pin, name, push-in) and route lines that draw themselves between two places, for FX-MAP shots with coordinates; prompts/4 Map and Globe Animator (Visual Enhancers) lines (4) are sent in: voice film picture pass, script film S4, script film S5 (role-craft.mjs)"],
  "animation-data-graphics": ["code", "renderer: counter cards and animated bar charts (FX-CHART, eased bars from the shot's own numbers)"],
  "animation-kinetic-type": ["code", "renderer: FX-KINETIC kinetic type, line by line; highlighter sweeps on documents and underlines (FX-HIGHLIGHT), measured to the words; prompts/4 Kinetic Type Designer and Document and Evidence Designer (Visual Enhancers) lines (8) are sent in: voice film picture pass, script film S4, script film S5 (role-craft.mjs)"],
  "animation-diagram-builder": ["code", "render/film-agents.mjs inkOf: a designed card (kinetic type, counter, chart, map, title, timeline) with nothing drawn on it, or drawing cut at the frame edge, fails (critic.diagram)"],
  "animation-2d-animation": ["code", "render/graphics/motion-kit.mjs: the flat mechanism drawings build from PARTS (beams, columns, rods, plates, bolts and nuts, welds, cables, decks, towers, dam bodies, spillway chutes, cracks, pressure and load arrows, in the 160 x 90 box), draw on step by step in time with the narration, and turn the failing part red; the shot script picks the drawing from the sentence (mechanismPresetFor)"],
  "animation-3d-visualization": ["code", "BIG-9: the real 3D render path is render/three-d/build_scene.py (bpy: parametric primitives, kit materials, camera move, failure step, labels) driven by render/three-d/render-3d.mjs, with engine/data/mech-3d.json holding one 3D spec per motion-kit preset and render/three-d/qc.mjs checking every clip; the flat sketches keep the fake isometric camera in render/graphics/motion-kit.mjs: the same parts in the fake isometric camera (isoProject, isoSlab, PARTS.isoBox; pure and rounded, so a drawing is byte-identical every render), with a slow camera orbit or push (cam), a cutaway, x-ray or exploded reveal (reveal, on shell and core parts) and a freeze-label-resume beat (beatTime)"],
  "animation-parallax": ["code", "renderer: 2.5D parallax on portrait and square archive photos; prints in a white border with a shadow and focus zooms toward one part, chosen by the Edit Director"],
  "animation-transition-logic": ["code", "motion.mjs rations flashes and glitches by genre and level (reduced motion: none); renderer: whip pans, slides, zoom-throughs, flashes, glitches (torn colour and noise), light leaks, dips to black and chapter dips from the TRANS field and the Edit Director"],
  "animation-fx-qc": ["planned", "not built yet"],

  "footage-asset-strategist": ["model", "S5: search queries per shot; voiceover: shot-plan.mjs planShots writes each picture's queries from its subject, the film's city and the archive decade (Q1 \"barber Bengaluru\", Q2 \"barber\"), weak words refused in code; V4 picture pass also sends prompts/4's Query Engineer lines: provider-specific query craft (Commons, museums, stock) (role-craft.mjs); also sent in script film S5"],
  "footage-exact-match": ["code", "voiceover films: render/asset-rank (OpenCLIP on the runner, CPU, cached) looks at 50-500 free candidates per shot, searched in the film's world (beats.json), and ranks them by fit, place, era and quality; each pick carries its scores in media-C1.json `why`. Script films: the footage desk (a brain that can see thumbnails), else the first search result, listed as a gap"],
  "footage-provider-coverage": ["code", "media step: Pexels, Pixabay and the archives (Wikimedia Commons, NASA, Library of Congress, Smithsonian, the Met, Art Institute of Chicago, Openverse) searched per shot; archive (R2) shots look there first"],
  "footage-metadata": ["code", "media step: source page, creator and licence kept per clip"],
  "footage-license": ["code", "media step: a clip is kept only when its item-level licence is Pexels, Pixabay, CC0, public domain, US-government public domain or CC BY (FREE_LICENCES); share-alike and non-commercial files are never kept; prompts/4 Item-Rights Verifier, License Classifier (Rights Guards) lines (3) are sent in: script film footage judge (role-craft.mjs)"],
  "footage-attribution": ["code", "renderer licence report; S7 credits block"],
  "footage-duplicate-assets": ["code", "media step: no clip twice within 10 minutes; voiceover films: no near copy either (perceptual hash of the thumbnail, render/asset-rank)"],
  "footage-scene-fit": ["code", "voiceover films: OpenCLIP scores each candidate against the shot in its place and the words heard over it, and pushes down off-world pictures (another country's money, people or continent, abstract backgrounds, film strips) (render/asset-rank); the picture auditor quality-picture-match (render/film-agents.mjs, rule in engine/src/picture-engine.mjs) fails the film when under 85 % of lines are named by their picture or stock is over the best films' share + 10 points (critic.pictureMismatch, critic.stockShare). Script films: footage desk, only when the brain can see pictures"],
  "footage-release-risk": ["code", "voiceover films: watermarks refused by OpenCLIP, tags naming another country refused (render/asset-rank); faces, brands and plates are not checked there yet. Script films: footage desk, only when the brain can see pictures; prompts/4 Privacy and Likeness Officer (Rights Guards) lines (4) are sent in: script film footage judge (role-craft.mjs)"],
  "footage-rights-gate": ["code", "nothing without a licence record is rendered; prompts/4 Editorial Restriction Officer, Ledger Keeper (Rights Guards) lines (4) are sent in: script film footage judge (role-craft.mjs)"],

  "editing-runtime": ["code", "scene-lines.mjs clock and the frame-exact timeline"],
  "editing-pace": ["model", "S3 retention map; code checks words per scene; the Edit Director places punch-ins, shakes and sound hits, capped and spaced in code; voiceover: shot-plan.mjs planShots re-cuts every scene to the genre's shot length (≤4 s in the hook), and code checks the median, the longest hold, ≥6 picture changes in the first 30 s, the title by 0:40 and a designed moment every 45 s; the hook score is shown to the creator; V3 director pass also sends prompts/4's cadence lines (events per minute, interrupt every 25 s, reset every 3 min) (role-craft.mjs); also sent in script film S5"],
  "editing-coverage": ["code", "media step lists every shot with no fitting clip as a GAP"],
  "editing-cut-logic": ["model", "S5 transitions; the Edit Director stage (edit-C1.json per chapter) re-chooses each scene's transition, checked in code (known words, never two named in a row); voiceover: local/voice-film.mjs runs the same Edit Director (directEdit, free brain in batches) and merges the shot plan's sound cues on designed moments; V5 edit pass also sends prompts/4's Edit-Grammar lines (straight cut default, whoosh only graphic-to-graphic, leaks only on archive, restraint before reveals) (role-craft.mjs); also sent in script film S5"],
  "editing-timeline-integrity": ["code", "timeline.mjs: frame-exact edit list"],
  "editing-continuity-match": ["code", "render/film-agents.mjs: one still held over 9 s, the same picture through several shots over 9 s (critic.hold, re-picked), and a harsh brightness jump at a cut between two plain pictures (critic.gradeJump, a warning)"],
  "editing-b-roll-balance": ["code", "QA is given each chapter's share of planned text cards; over 40% it must swap cards for real pictures"],
  "editing-chapter-transitions": ["code", "renderer: chapter dips and chapter titles"],
  "editing-intro-outro": ["code", "render/film-agents.mjs: the first 3 s black fails (critic.openBlack); a bright last picture with no fade-out is a warning (critic.closing)"],
  "editing-edit-qc": ["code", "renderer checks the finished master for black stretches"],

  "audio-voice-sync": ["code", "captions on the voice's word timings; voice placed per scene"],
  "audio-noise": ["code", "studio voice check: noise floor and SNR"],
  "audio-dialogue-level": ["code", "renderer mix: voice over music and effects"],
  "audio-ducking": ["code", "renderer: music ducks under the voice; prompts/4 Mixer (Audio Engineers) lines (2) are sent in: script film S4 (role-craft.mjs)"],
  "audio-sound-effects": ["code", "sound-kit.mjs: CC0 effects from Freesound per scene; prompts/4 SFX Designer and Ambience Designer (Audio Engineers) lines (3) are sent in: script film S4 (role-craft.mjs)"],
  "audio-music-arc": ["code", "S3 music arc and S4 cues; music-kit.mjs composes one track per cue; prompts/4 Music Supervisor and Composer-Prompt Writer (Audio Engineers) lines (5) are sent in: script film S4 (role-craft.mjs)"],
  "audio-loudness": ["code", "renderer: loudness normalised to -14 LUFS and measured on the master"],
  "audio-silence": ["model", "rule: silence before the moving scene of each chapter"],
  "audio-pronunciation": ["code", "S4 writes the pronunciation lexicon; render/voice.mjs sends the names as it spells them to the voice and the captions keep them as written (ElevenLabs path); prompts/4 Pronunciation Lexicographer (Audio Engineers) lines (2) are sent in: script film S4 (role-craft.mjs)"],
  "audio-audio-qc": ["code", "renderer measures the master's loudness and true peak"],

  "color-color-match": ["code", "renderer: one master grade per look"],
  "color-exposure": ["code", "render/film-agents.mjs lumaStats: over 35% pure white fails (critic.exposure, re-picked); a hazy flat picture is a warning"],
  "color-white-balance": ["code", "render/film-agents.mjs castOf: a shot whose colour cast sits more than 0.35 from the film's own median cast (0.6 blocks), so a film-wide sepia look is fine and one blue shot in it is not (critic.cast)"],
  "color-skin-tone": ["planned", "not built yet"],
  "color-look-dev": ["code", "S4 look; renderer looks: documentary, cinematic, archive; V4 picture pass also sends prompts/4's colourist lines: archive treatment only on archive, look applied, colour match (role-craft.mjs); also sent in script film S4"],
  "color-archive-grade": ["code", "renderer archive look; voiceover films: gentle denoise, deband and sharpen (with a lanczos upscale of a small still) on archive stills only, first in the chain (engine/src/picture-craft.mjs archiveGrade, render/render-film.mjs)"],
  "color-artifact-check": ["code", "render/film-agents.mjs: over 30% fully saturated pixels (neon) fails; a textured picture with under 22 brightness levels (banding) is a warning (critic.artifact)"],
  "color-subtitle-style": ["code", "renderer captions; word-highlight captions in Shorts"],
  "color-encode": ["code", "renderer: H.264 with a bitrate cap"],
  "color-final-master": ["code", "renderer: MP4 master, SRT and licence report"],

  "quality-hallucination": ["code", "script-agents.mjs qualityHallucination: a number stated as fact without a unit or context is a finding; voiceover films run it (voice-crew.mjs, runScriptAgents)"],
  "quality-defamation": ["model", "named-subject rules and the QA rights pass; voiceover films: code advice with the timecode of any accusation a court or regulator did not make (engine/src/film-safety.mjs), never an edit of his words. Script coach: a blamed person or company with no source is marked before he records (engine/src/script-coach.mjs)"],
  "quality-sensitive-context": ["model", "sensitive-subject rules and the QA passes; voiceover films: graphic deaths and a victim's picture are advised and refused by the picture step (engine/src/film-safety.mjs), with their timecodes"],
  "quality-artifact-qc": ["code", "render/film-agents.mjs frameDiff: a one-frame jump of 40+ levels and 8x the shot's own movement inside a shot is a glitch (critic.glitch, re-picked)"],
  "quality-subtitle-text": ["code", "captions are made from the narration itself; voiceover films: film.srt from the real word timings, at most 2 lines of 42 characters, no line ends on a weak word, names take the script's spelling (engine/src/subtitles.mjs)"],
  "quality-timeline-qc": ["code", "scene-lines.mjs checks the whole film; prompts/4 Sync and Cadence Auditor (Quality Checkers) lines (5) are sent in: voice film QA audit pass (shot-plan.mjs auditVoiceFilm; findings join the problems list and feed the Boss round, voice-boss.mjs) (role-craft.mjs); sync-audit.mjs measures every cut, number card and sound cue against the owner's own word timings (0.3 s, 5 % late blocks the release; run/sync-audit.json, the run's voice.sync message)"],
  "quality-license-qc": ["code", "licence record per clip; renderer licence report"],
  "quality-claim-language": ["model", "QA facts pass; code bans listed phrases; voiceover films: an absolute claim with no source is advised with its timecode (engine/src/film-safety.mjs). Script coach: an absolute claim in his draft is marked before he records (engine/src/script-coach.mjs)"],
  "quality-accessibility-qc": ["planned", "not built yet"],
  "quality-release-gate": ["code", "a film is done only with no GAP; every GAP is listed"],

  "audience-retention": ["model", "S3 retention map and the retention rule; code ties each published film's YouTube retention curve to its scenes (retention.mjs) and S3, S5 and the Edit Director read the channel's lessons; voiceover (BIG-8): retention-proxy.mjs predicts the holding curve every 5 s, voice-boss.mjs re-plans its worst windows once and release-gate.mjs stops a film below the floor (hold.json); V5 edit pass also sends prompts/4's cadence and sync lines (anchor lands near its word, numbers on screen as spoken, nothing before it is named) (role-craft.mjs); also sent in script film S5"],
  "audience-audience-fit": ["model", "S1 angle and audience, against the videos that already won on the topic (market.json)"],
  "audience-title": ["model", "S1 titles and S7, given the topic's proven YouTube outliers (market stage, with YOUTUBE_API_KEY); code flags an invented story whose title claims truth and a title too close to an existing video"],
  "audience-thumbnail": ["code", "S1/S7 briefs; thumbnails.mjs makes three for Test & Compare; voiceover films: the kit carries TH-A/B/C from engine/src/upload-kit.mjs (the strongest real frame, 2-4 big words, the style gate)"],
  "audience-first-minute": ["code", "script-agents.mjs audienceFirstMinute: the opening must land on a concrete number, name or place, not an announcement; voiceover films run it (voice-crew.mjs, runScriptAgents); V6 QA audit also sends prompts/4 Hook and Retention Auditor words (role-craft.mjs)"],
  "audience-midpoint": ["model", "S3 midpoint turn; voiceover films: the mid-film re-hook is cut from the line nearest the middle (engine/src/upload-kit.mjs midFilmRehook). Script coach: no re-hook near the middle of his draft is marked (engine/src/script-coach.mjs)"],
  "audience-cta": ["model", "S7 call to action; voiceover films: a CTA slot at the end of the description the owner fills (engine/src/upload-kit.mjs)"],
  "audience-platform-specs": ["code", "cuts.mjs: 9:16 Shorts and the 4:5 Facebook cut; voiceover films: thumbnails 1280×720 read at 168×94, captions 2 lines × 42 characters, chapters from 0:00 (engine/src/upload-kit.mjs)"],
  "audience-metadata": ["model", "S7 description, chapters and tags; voiceover films: the description with its sources, attribution, AI disclosure and 10-15 tags and 3 hashtags, in code (engine/src/upload-kit.mjs)"],
  "audience-panel-review": ["model", "the manual's silent expert panel before each stage; after QA a separate viewer panel (five target viewers, no manual, no plan) cold-reads the first two minutes and says where it would leave; on a voiceover film the Boss round (voice-boss.mjs, bossism LIMITS: one round) applies its leaves once before render (stiff text card to picture, held shot re-cut), re-runs the panel and records stayScore before/after in boss-review.json"],

  "intake-transcriber": ["code", "the voice run transcribes the uploaded audio: local/voice-film.mjs --stt faster-whisper or pocketsphinx gives words with times, and transcript.mjs reads our own JSON, Whisper JSON, ElevenLabs, SRT or VTT; a script film needs no uploaded audio, so it never transcribes"],
  "intake-language-detector": ["code", "studio: content-intel.mjs"],
  "intake-recitation-identifier": ["code", "the Quran run: quran.mjs matchRecitation finds the surah, the ayat and each ayah's times against the shipped Tanzil text, quran-locate.mjs locateRecitation turns that into the location the run uses, and a passage that could be more than one place lists every place instead of guessing (local/voice-film.mjs --surah/--ayat)"],
  "intake-content-classifier": ["code", "studio: content-intel.mjs"],
  "intake-intent-interpreter": ["code", "studio: spelling fixes and mode"],
  "intake-fact-fiction-judge": ["code", "studio: true story or invented story"],
  "intake-rights-intake": ["planned", "not built yet"],
  "intake-version-planner": ["code", "studio plan (only the English version can be made today)"],
  "intake-duration-planner": ["code", "studio plan and the cost estimate"],
  "intake-brief-writer": ["code", "film-run.mjs: the production brief"],

  "voice-recording-analyst": ["code", "studio voice check (loudness, peak, SNR, clipping)"],
  "voice-voice-guardian": ["code", "the owner's takes are used exactly as recorded; voiceover films: the cleaned voice is measured against the recording and thrown away when the noise gap falls more than 1 dB (engine/src/voice-repair.mjs)"],
  "voice-repair-engineer": ["code", "the repair runs in the master's chain (voice-chain.mjs: de-clip, gentle noise reduction, high-pass, light compressor, de-ess, -14 LUFS, true-peak limiter) and the judgement that keeps the original when the cleaning measures worse (engine/src/voice-repair.mjs, voice-repair.json)"],
  "voice-tone-dynamics": ["code", "narrator.mjs delivery presets (cinematic, historical, science, nature, investigative, islamic-calm): speed and the pause after each sentence and question; free narrator only; the loudness range of the repaired voice is never lowered by more than 0.5 LU (engine/src/voice-repair.mjs)"],
  "voice-loudness-engineer": ["code", "gain to target in the studio; loudness in the renderer"],
  "voice-elevenlabs-operator": ["code", "voice.mjs: one take per scene with word timings"],
  "voice-pronunciation": ["code", "S4's pronunciation lexicon is applied to the text sent to the voice: render/voice.mjs (ElevenLabs) and narrator.mjs (free narrator; measured: a respelled Spanish place name heard back with 0 % word error)"],
  "voice-pacing-editor": ["code", "words per scene; timeline.mjs fitToVoice fits scene times to the real takes (never sped up or cut); voice-tighten.mjs shortens a recording's long stops, only inside measured silence (a recitation keeps every natural pause)"],
  "voice-music-supervisor": ["code", "music-kit.mjs (ElevenLabs Music) or, free, score-plan.mjs + score-synth.mjs: an original track per cue from its brief (mood, mode, tempo, instruments); never where the music policy forbids instruments; the mix ducks it under the voice"],
  "voice-mix-engineer": ["code", "renderer mix"],

  "quran-ayah-aligner": ["code", "voice-understand.mjs planQuranFilm makes one scene per ayah from the transcript's word times and the run keeps them in understanding.json; quran-render.mjs cuts, dissolves and typesets on those ayah times"],
  "quran-text-guardian": ["code", "quran-film.mjs: the on-screen text is Tanzil's, verbatim by surah:ayah, and checkQuranFilm refuses a plan with changed text; the Quran run calls it (voice-understand.mjs) and quran-render.mjs sets only that text"],
  "quran-reference-checker": ["code", "quran.mjs matchRecitation and quran-film.mjs planQuranFilm: a passage that could be more than one place goes to review with every place it could be, and checkQuranFilm checks every planned ayah against the Tanzil text; the Quran run calls both (voice-understand.mjs)"],
  "quran-translation-curator": ["planned", "Quran films are not made yet"],
  "quran-meaning-researcher": ["planned", "Quran films are not made yet"],
  "quran-visual-matcher": ["planned", "Quran films are not made yet"],
  "quran-visual-adab-guard": ["planned", "quran-film.mjs lists the rules (no depiction, no faces), but no picture is chosen for a Quran film yet, so nothing checks one; the owner's questions on imagery are open (docs/STUDIO_STATUS.md section 6)"],
  "quran-recitation-editor": ["code", "quran-film.mjs: cuts fall in the quiet between ayat and checkQuranFilm refuses any cut inside an ayah or any sound under the recitation; the run calls checkQuranFilm (voice-understand.mjs) and quran-render.mjs dissolves only on those pauses"],
  "quran-arabic-typographer": ["planned", "Quran films are not made yet"],
  "quran-islamic-reviewer": ["planned", "Quran films are not made yet"],

  "screenplay-premise-architect": ["model", "S1 and the S2 story bible (story mode)"],
  "screenplay-era-researcher": ["model", "research stage: real-world details of the time and place"],
  "screenplay-character-designer": ["model", "S2 story bible and the S4 LOOK line per character"],
  "screenplay-plot-architect": ["model", "S3 story architecture: plot, turns and chapters"],
  "screenplay-hook-doctor": ["model", "S3 and S5 hook. Script coach (voiceover, before he records): the first 30 s of his draft must name the disaster and land a number or a name, or a mark says so (engine/src/script-coach.mjs)"],
  "screenplay-money-path-auditor": ["model", "S2 money path"],
  "screenplay-scene-writer": ["model", "S5 scene lines, every scene in order"],
  "screenplay-narration-writer": ["code", "S5; code flags machine-sounding or preachy writing"],
  "screenplay-realism-auditor": ["model", "S2 realism ledger from the research. Script coach: every number and year in his draft is checked against the film's own script and sources (engine/src/script-coach.mjs)"],
  "screenplay-ai-scene-director": ["code", "ai-scenes.mjs: one cast, a real person is never made"],
  "screenplay-fiction-label-guard": ["code", "the description note is added in code; a title claiming truth is flagged"],

  "versions-arabic-writer": ["planned", "only the English version can be made today"],
  "versions-english-writer": ["model", "S5 in English (USA)"],
  "versions-bangla-writer": ["planned", "only the English version can be made today"],
  "versions-arabic-reviewer": ["planned", "only the English version can be made today"],
  "versions-english-reviewer": ["model", "QA language pass"],
  "versions-bangla-reviewer": ["planned", "only the English version can be made today"],
  "versions-numerals-typography": ["planned", "only the English version can be made today"],
  "versions-separation-guard": ["code", "scene-lines.mjs: narration language check"],
  "versions-subtitle-builder": ["code", "SRT from the narration and the voice timings"],
  "versions-packaging-localizer": ["planned", "only the English version can be made today"],
});

/**
 * How many roles really work today, overall and per squad.
 * @param {readonly string[]} [ids] limit to these roles (for example a run plan's)
 */
export function rosterStatus(ids) {
  const pick = ids ? AGENTS.filter((a) => ids.includes(a.id)) : AGENTS;
  const count = (/** @type {readonly Agent[]} */ list) => {
    const c = { total: list.length, code: 0, model: 0, built: 0, planned: 0 };
    for (const a of list) c[ROLE_STATUS[a.id]?.[0] ?? "planned"] += 1;
    return c;
  };
  return { ...count(pick), squads: SQUADS.map((s) => ({ id: s.id, name: s.name, ...count(pick.filter((a) => a.squadId === s.id)) })).filter((s) => s.total > 0) };
}
