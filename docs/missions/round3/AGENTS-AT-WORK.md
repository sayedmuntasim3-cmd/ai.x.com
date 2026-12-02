# Agents at work (P3)

Every role in engine/src/agent-roster.mjs: status (code / model / planned), the file that implements it, and whether it ran in a real film (inferred from wiring; V8 coverage of the latest real film run is the authority).

| Role id | Name | Status | Implementing file | Ran in real film |
|---|---|---|---|---|
| research-primary-source | Primary Source Scout | model | research-desk.mjs | yes (wired) |
| research-fact-ledger | Claim Ledger Analyst | model | - | yes (wired) |
| research-date-check | Chronology & Date Auditor | model | - | yes (wired) |
| research-statistics | Statistics Verifier | model | - | yes (wired) |
| research-peer-review | Academic Literature Scout | code | script-agents.mjs | yes (wired) |
| research-counterevidence | Counter-Evidence Hunter | model | - | yes (wired) |
| research-geography | Geography & Place Verifier | code | script-agents.mjs | yes (wired) |
| research-people-orgs | People & Organization Verifier | model | - | yes (wired) |
| research-source-diversity | Source Independence Auditor | code | source-check.mjs | yes (wired) |
| research-freshness | Source Freshness Monitor | code | script-agents.mjs | yes (wired) |
| story-transcript-integrity | Transcript Integrity Auditor | code | voice-scenes.mjs | yes (wired) |
| story-chapter-arc | Chapter Arc Architect | model | - | yes (wired) |
| story-opening-hook | Opening Hook Specialist | model | role-craft.mjs | yes (wired) |
| story-open-loops | Open-Loop Editor | code | - | yes (wired) |
| story-exposition | Complexity-to-Clarity Editor | code | script-agents.mjs | yes (wired) |
| story-narration | Spoken-Language Editor | model | - | yes (wired) |
| story-continuity | Narrative Continuity Editor | model | - | yes (wired) |
| story-emotional-arc | Emotional Arc Analyst | model | - | yes (wired) |
| story-ending | Ending & Payoff Editor | model | - | yes (wired) |
| story-script-coverage | Narration Coverage Auditor | code | scene-lines.mjs | yes (wired) |
| cinematography-visual-director | Visual Director | model | shot-plan.mjs | yes (wired) |
| cinematography-composition | Composition Specialist | code | film-agents.mjs | yes (wired) |
| cinematography-lens-language | Lens & Perspective Specialist | model | - | yes (wired) |
| cinematography-camera-motion | Camera Motion Designer | code | motion.mjs | yes (wired) |
| cinematography-lighting | Lighting Continuity Specialist | planned | - | no |
| cinematography-environment | Location & Environment Scout | model | - | yes (wired) |
| cinematography-archive-language | Archival Visual Specialist | model | role-craft.mjs | yes (wired) |
| cinematography-visual-metaphor | Visual Metaphor Specialist | code | film-agents.mjs | yes (wired) |
| cinematography-shot-variety | Shot Variety Analyst | code | - | yes (wired) |
| cinematography-accessibility | Visual Accessibility Reviewer | planned | - | no |
| animation-motion-director | Motion Design Director | code | motion.mjs | yes (wired) |
| animation-map-motion | Map Animation Specialist | code | maps.mjs | yes (wired) |
| animation-data-graphics | Data Visualization Specialist | code | - | yes (wired) |
| animation-kinetic-type | Kinetic Typography Specialist | code | role-craft.mjs | yes (wired) |
| animation-diagram-builder | Diagram & Explainer Specialist | code | film-agents.mjs | yes (wired) |
| animation-2d-animation | 2D Animation Specialist | planned | - | no |
| animation-3d-visualization | 3D Visualization Specialist | planned | - | no |
| animation-parallax | Parallax & Depth Specialist | code | - | yes (wired) |
| animation-transition-logic | Transition Logic Designer | code | motion.mjs | yes (wired) |
| animation-fx-qc | Effects Quality Controller | planned | - | no |
| footage-asset-strategist | Asset Search Strategist | model | shot-plan.mjs | yes (wired) |
| footage-exact-match | Exact Asset Finder | code | - | yes (wired) |
| footage-provider-coverage | Provider Coverage Auditor | code | - | yes (wired) |
| footage-metadata | Media Metadata Auditor | code | - | yes (wired) |
| footage-license | License Term Reviewer | code | role-craft.mjs | yes (wired) |
| footage-attribution | Attribution Writer | code | - | yes (wired) |
| footage-duplicate-assets | Duplicate & Reuse Detector | code | - | yes (wired) |
| footage-scene-fit | Scene-to-Footage Matchmaker | code | - | yes (wired) |
| footage-release-risk | Release & Property Risk Reviewer | code | role-craft.mjs | yes (wired) |
| footage-rights-gate | Rights Gatekeeper | code | role-craft.mjs | yes (wired) |
| editing-runtime | Runtime Controller | code | scene-lines.mjs | yes (wired) |
| editing-pace | Pacing Analyst | model | shot-plan.mjs | yes (wired) |
| editing-coverage | Coverage Editor | code | - | yes (wired) |
| editing-cut-logic | Cut Logic Specialist | model | voice-film.mjs | yes (wired) |
| editing-timeline-integrity | Timeline Integrity Auditor | code | timeline.mjs | yes (wired) |
| editing-continuity-match | Visual Match Editor | code | film-agents.mjs | yes (wired) |
| editing-b-roll-balance | B-roll Balance Editor | code | - | yes (wired) |
| editing-chapter-transitions | Chapter Transition Editor | code | - | yes (wired) |
| editing-intro-outro | Intro & Outro Editor | code | film-agents.mjs | yes (wired) |
| editing-edit-qc | Edit Decision Quality Reviewer | code | - | yes (wired) |
| audio-voice-sync | Voiceover Sync Analyst | code | - | yes (wired) |
| audio-noise | Noise & Room-Tone Reviewer | code | - | yes (wired) |
| audio-dialogue-level | Dialogue Level Controller | code | - | yes (wired) |
| audio-ducking | Music Ducking Specialist | code | role-craft.mjs | yes (wired) |
| audio-sound-effects | SFX Editor | code | sound-kit.mjs | yes (wired) |
| audio-music-arc | Music Arc Composer | code | music-kit.mjs | yes (wired) |
| audio-loudness | Loudness & Peak Auditor | code | - | yes (wired) |
| audio-silence | Silence & Pause Editor | model | - | yes (wired) |
| audio-pronunciation | Pronunciation & Names Reviewer | code | voice.mjs | yes (wired) |
| audio-audio-qc | Audio Mix Quality Controller | code | - | yes (wired) |
| color-color-match | Shot Matching Colorist | code | - | yes (wired) |
| color-exposure | Exposure Auditor | code | film-agents.mjs | yes (wired) |
| color-white-balance | White Balance Specialist | code | film-agents.mjs | yes (wired) |
| color-skin-tone | Skin Tone Fidelity Reviewer | planned | - | no |
| color-look-dev | Look Development Artist | code | role-craft.mjs | yes (wired) |
| color-archive-grade | Archival Grade Specialist | code | - | yes (wired) |
| color-artifact-check | Image Artifact Reviewer | code | film-agents.mjs | yes (wired) |
| color-subtitle-style | Subtitle Styling Specialist | code | - | yes (wired) |
| color-encode | Encoding & Bitrate Auditor | code | - | yes (wired) |
| color-final-master | Mastering QC Reviewer | code | - | yes (wired) |
| quality-hallucination | Hallucination & Unsupported-Claim Auditor | code | script-agents.mjs | yes (wired) |
| quality-defamation | Defamation & Allegation Reviewer | model | - | yes (wired) |
| quality-sensitive-context | Sensitive-Context Reviewer | model | - | yes (wired) |
| quality-artifact-qc | Visual Artifact QC Agent | code | film-agents.mjs | yes (wired) |
| quality-subtitle-text | Subtitle Text Auditor | code | - | yes (wired) |
| quality-timeline-qc | Timeline Technical Auditor | code | scene-lines.mjs | yes (wired) |
| quality-license-qc | License Manifest Auditor | code | - | yes (wired) |
| quality-claim-language | Certainty & Attribution Auditor | model | - | yes (wired) |
| quality-accessibility-qc | Accessibility QA Agent | planned | - | no |
| quality-release-gate | Pre-Export Release Gate | code | - | yes (wired) |
| audience-retention | Retention Curve Analyst | model | retention.mjs | yes (wired) |
| audience-audience-fit | Audience Fit Researcher | model | - | yes (wired) |
| audience-title | Title & Promise Auditor | model | - | yes (wired) |
| audience-thumbnail | Thumbnail Composition Reviewer | code | thumbnails.mjs | yes (wired) |
| audience-first-minute | First Minute Reviewer | code | script-agents.mjs | yes (wired) |
| audience-midpoint | Midpoint Re-Engagement Reviewer | model | - | yes (wired) |
| audience-cta | Call-to-Action Editor | model | - | yes (wired) |
| audience-platform-specs | Delivery Specs Auditor | code | cuts.mjs | yes (wired) |
| audience-metadata | Metadata & Search Relevance Editor | model | - | yes (wired) |
| audience-panel-review | Audience Panel Synthesizer | model | - | yes (wired) |
| intake-transcriber | Speech-to-Text Transcriber | code | voice-film.mjs | yes (wired) |
| intake-language-detector | Language & Script Detector | code | content-intel.mjs | yes (wired) |
| intake-recitation-identifier | Recitation Identifier | code | quran.mjs | yes (wired) |
| intake-content-classifier | Content Classifier | code | content-intel.mjs | yes (wired) |
| intake-intent-interpreter | Intent Interpreter | code | - | yes (wired) |
| intake-fact-fiction-judge | Fact or Fiction Judge | code | - | yes (wired) |
| intake-rights-intake | Rights Intake Officer | planned | - | no |
| intake-version-planner | Version Planner | code | - | yes (wired) |
| intake-duration-planner | Duration & Scale Planner | code | - | yes (wired) |
| intake-brief-writer | Production Brief Writer | code | film-run.mjs | yes (wired) |
| voice-recording-analyst | Recording Analyst | code | - | yes (wired) |
| voice-voice-guardian | Voice Preservation Guard | code | - | yes (wired) |
| voice-repair-engineer | Repair Engineer | planned | - | no |
| voice-tone-dynamics | Tone & Dynamics Engineer | code | narrator.mjs | yes (wired) |
| voice-loudness-engineer | Loudness Engineer | code | - | yes (wired) |
| voice-elevenlabs-operator | ElevenLabs Voice Operator | code | voice.mjs | yes (wired) |
| voice-pronunciation | Pronunciation Lexicon Keeper | code | voice.mjs | yes (wired) |
| voice-pacing-editor | Pacing & Pause Editor | code | timeline.mjs | yes (wired) |
| voice-music-supervisor | Music Supervisor | code | music-kit.mjs | yes (wired) |
| voice-mix-engineer | Mix Engineer | code | - | yes (wired) |
| quran-ayah-aligner | Ayah Timing Aligner | code | voice-understand.mjs | yes (wired) |
| quran-text-guardian | Quran Text Guardian | code | quran-film.mjs | yes (wired) |
| quran-reference-checker | Reference Checker | code | quran.mjs | yes (wired) |
| quran-translation-curator | Translation Curator | planned | - | no |
| quran-meaning-researcher | Meaning & Context Researcher | planned | - | no |
| quran-visual-matcher | Ayah Visual Matcher | planned | - | no |
| quran-visual-adab-guard | Visual Adab Guard | planned | quran-film.mjs | no |
| quran-recitation-editor | Recitation Editor | code | quran-film.mjs | yes (wired) |
| quran-arabic-typographer | Arabic Typographer | planned | - | no |
| quran-islamic-reviewer | Islamic Audience Reviewer | planned | - | no |
| screenplay-premise-architect | Premise Architect | model | - | yes (wired) |
| screenplay-era-researcher | Era & World Researcher | model | - | yes (wired) |
| screenplay-character-designer | Character Designer | model | - | yes (wired) |
| screenplay-plot-architect | Plot & Twist Architect | model | - | yes (wired) |
| screenplay-hook-doctor | Hook Doctor | model | - | yes (wired) |
| screenplay-money-path-auditor | Money Path Auditor | model | - | yes (wired) |
| screenplay-scene-writer | Scene Writer | model | - | yes (wired) |
| screenplay-narration-writer | Narration Writer | code | - | yes (wired) |
| screenplay-realism-auditor | Realism & Anti-Robotic Auditor | model | - | yes (wired) |
| screenplay-ai-scene-director | AI Scene Director | code | ai-scenes.mjs | yes (wired) |
| screenplay-fiction-label-guard | Fiction Label & Ethics Guard | code | - | yes (wired) |
| versions-arabic-writer | Arabic Transcreator | planned | - | no |
| versions-english-writer | English (USA) Transcreator | model | - | yes (wired) |
| versions-bangla-writer | Bangla Transcreator | planned | - | no |
| versions-arabic-reviewer | Arabic Audience Reviewer | planned | - | no |
| versions-english-reviewer | US Audience Reviewer | model | - | yes (wired) |
| versions-bangla-reviewer | Bangladesh Audience Reviewer | planned | - | no |
| versions-numerals-typography | Numerals & Typography Checker | planned | - | no |
| versions-separation-guard | Version Separation Guard | code | scene-lines.mjs | yes (wired) |
| versions-subtitle-builder | Subtitle Builder | code | - | yes (wired) |
| versions-packaging-localizer | Title & Thumbnail Localizer | planned | - | no |
