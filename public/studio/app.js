// Zupona AI Studio, first screen. Some checks run in the browser; making a
// engine modules in ./engine/ (an exact copy of /engine/src): no server, no
// API keys, nothing uploaded anywhere.
import { createRecordingAnalyzer } from "./engine/loudness.mjs";
import { planIdea, planRecording } from "./engine/studio.mjs";
import { isWav, measureWavFile } from "./engine/wav.mjs";
import { coachMarkedHtml, coachReportMarkdown, coachScript } from "./engine/script-coach.mjs";
import { brainThrough, clockOf, DOCTOR_DIMS, doctorScript, doctorWithBrain, improveByCode } from "./engine/script-doctor.mjs";
import { doctorMarkdown, flaggedRows } from "./engine/doctor-report.mjs";
import { factCheck } from "./engine/fact-check.mjs";
import { lookupPack } from "./engine/fact-lookup.mjs";
import { anniversariesAhead, radarSuggestions } from "./engine/topic-radar.mjs";
import { say } from "./engine/messages.mjs";

const T = {
  bn: {
    studio: "স্টুডিও",
    lead: "একটা আইডিয়া লিখুন, অথবা আপনার ভয়েস রেকর্ডিং দিন। এটি অ্যাডভান্সড স্টুডিও: কিছু কাজ ব্রাউজারেই হয়, আর ফিল্ম বানানোর কাজ সার্ভারে যায়।",
    ideaTitle: "আইডিয়া বা বিষয়",
    ideaPlaceholder: "যেকোনো ভাষায় লিখুন, বানান ভুল থাকলেও চলবে। যেমন: একটা গরিব ছেলে ৫০ টাকা দিয়ে শুরু করে রোলস রয়েস কিনল",
    tryExample: "উদাহরণ:",
    modeLabel: "ছবির ধরন",
    modeAuto: "নিজে বুঝে নাও",
    modeReal: "সত্য ঘটনা (ডকুমেন্টারি)",
    modeStory: "বানানো গল্প",
    lengthLabel: "দৈর্ঘ্য",
    lengthAuto: "ফরম্যাট অনুযায়ী",
    lengthShort: "Short (১ মিনিট)",
    planButton: "প্ল্যান বানাও",
    voiceTitle: "ভয়েস রেকর্ডিং",
    dropMain: "রেকর্ডিং বেছে নিন বা এখানে টেনে আনুন",
    dropHint: "WAV সবচেয়ে নিখুঁত; MP3, M4A, OGG, FLAC, WebM-ও চলবে",
    voiceLang: "রেকর্ডিংয়ের ভাষা",
    contentLabel: "কী ধরনের",
    ctDoc: "ন্যারেশন (ডকুমেন্টারি)",
    ctStory: "গল্পের ন্যারেশন",
    ctIslamic: "ইসলামিক আলোচনা",
    ctQuran: "কুরআন তিলাওয়াত",
    footer: "এই পাতা শুধু প্ল্যান বানায় ও রেকর্ডিং মাপে। স্ক্রিপ্ট লেখা, ট্রান্সক্রিপশন আর রেন্ডার Cloudflare যুক্ত হলে চালু হবে।",
    emptyIdea: "আগে একটা আইডিয়া বা বিষয় লিখুন।",
    tooBig: "ফাইলটা খুব বড় (৪ GB-এর বেশি)। ছোট অংশ দিন।",
    tooBigDevice: (need, have) => need ? `এই ফাইল খুলতে প্রায় ${need} MB মেমরি লাগবে, আর এই ডিভাইসে ব্রাউজার নিরাপদে প্রায় ${have} MB ব্যবহার করতে পারে। ফোন যাতে ক্র্যাশ না করে, তাই এটি এখানে মাপা হলো না। WAV বা MP3 হিসেবে export করে দিন (সেগুলো অল্প অল্প করে মাপা যায়), অথবা কম্পিউটারে খুলুন।` : `এই ফাইলের দৈর্ঘ্য জানা যাচ্ছে না, তাই এটি এই ডিভাইসে নিরাপদে খোলা যাবে কিনা বলা যাচ্ছে না। WAV বা MP3 হিসেবে export করে দিন, অথবা কম্পিউটারে খুলুন।`,
    measuringPct: (p) => `লাউডনেস আর নয়েজ মাপা হচ্ছে… ${p}%`,
    decodingPart: (i, n) => `অডিও খোলা হচ্ছে… অংশ ${i}/${n}`,
    approximate: "ফাইলটি অংশে অংশে খোলা হয়েছে, তাই মানগুলো আনুমানিক",
    decodeFail: "এই ফাইলটা পড়া গেল না। WAV বা MP3 হিসেবে export করে আবার দিন।",
    reading: "ফাইল পড়া হচ্ছে…",
    decoding: "অডিও খোলা হচ্ছে…",
    measuring: "লাউডনেস আর নয়েজ মাপা হচ্ছে…",
    measured: "মাপা শেষ",
    understood: "আমি যা বুঝলাম",
    fixedSpelling: "বানান ঠিক করেছি:",
    noFix: "বানান ঠিক আছে।",
    language: "ভাষা",
    langNames: { en: "English", bn: "বাংলা", ar: "আরবি", "bn-latin": "বাংলা (ইংরেজি অক্ষরে)", mixed: "মিশ্র", unknown: "অজানা" },
    filmType: "ছবির ধরন",
    modeDocumentary: "ডকুমেন্টারি (সত্য, সোর্সসহ)",
    "modeOwn-script": "আপনার নিজের স্ক্রিপ্ট",
    modeStoryLabel: "বানানো গল্প (মুভির মতো)",
    islamic: "ইসলামিক",
    aiVisuals: "AI দৃশ্য লাগবে (জানিয়ে)",
    research: "গবেষণা লাগবে",
    confidence: "নিশ্চয়তা",
    conf: { high: "উচ্চ", medium: "মাঝারি", low: "কম" },
    why: "কেন (ইঞ্জিনের যুক্তি)",
    format: "ফরম্যাট",
    length: "দৈর্ঘ্য",
    hook: "হুক",
    visuals: "দৃশ্য",
    music: "মিউজিক",
    closestStyle: "সবচেয়ে কাছের স্টাইল",
    beats: "স্টোরি বিট",
    reHooks: (n) => `প্রতি ৩ মিনিটে নতুন প্রশ্ন (re-hook): ${n} বার`,
    versionsTitle: "তিনটি ভার্সনের প্ল্যান",
    versionsLead: "প্রতিটি ভার্সন নিজ ভাষায় আলাদা করে লেখা হবে, অনুবাদ নয়।",
    audience: "দর্শক",
    register: "ভাষার ধরন",
    words: "ন্যারেশন",
    wordsValue: (w, wpm) => `প্রায় ${w} শব্দ (${wpm} শব্দ/মিনিট)`,
    voice: "ভয়েস",
    voiceValue: (m) => `আপনার রেকর্ডিং (শুধু পরিষ্কার করা), নয়তো আপনার ElevenLabs ভয়েস: ${m}`,
    musicPolicy: { none: "কিছুই না", "no-instruments": "বাদ্যযন্ত্র ছাড়া (sound design / ভোকাল নাশিদ)", score: "লাইসেন্সড স্কোর, কণ্ঠের অনেক নিচে" },
    fonts: "ফন্ট",
    descNote: "ডেসক্রিপশনের এক লাইন (স্ক্রিনে কোনো লেবেল নয়):",
    runTitle: "স্বয়ংক্রিয় রান",
    agentsUsed: (n) => `${n} জন এজেন্ট`,
    working: (w) => `${w.total}টি কাজের মধ্যে আজ সত্যিই চলে ${w.code + w.model}টি: ${w.code}টি কোডে (প্রতিবার একইভাবে যাচাই), ${w.model}টি মডেলের ধাপে (Claude, Gemini বা আপনার নিজের মডেল); ${w.built ? `${w.built}টির কোড তৈরি ও যাচাই করা, কিন্তু এখনো কোনো রানে যুক্ত নয়; ` : ""}${w.planned}টি এখনও তৈরি হয়নি। এখন শুধু English (USA) ভার্সনের ফিল্ম বানানো যায়।`,
    stageWorking: (w) => `${w.code + w.model}/${w.total} চালু`,
    approvals: "রানের ভেতরে human approval: ০টি। শেষে আপনি নিজে পাবলিশ করবেন।",
    perVersion: "প্রতি ভার্সনে",
    gates: "স্বয়ংক্রিয় চেক",
    rulesTitle: "যে নিয়ম মানা হবে",
    download: "প্ল্যান JSON ডাউনলোড",
    copy: "কপি",
    copied: "কপি হয়েছে",
    rules: {
      "legal-footage-only": "ফুটেজ শুধু বৈধ ফ্রি সোর্স (stock সাইট, Commons, NASA, Library of Congress, Smithsonian, Met, Art Institute, Openverse) বা ক্রিয়েটরের লিখিত অনুমতিতে। Facebook, X, YouTube, TikTok থেকে কোনো ডাউনলোড নয়।",
      "versions-native": "ইংরেজি (USA) আর আরবি (ইসলামিক দৃষ্টিভঙ্গি): দুটোই আলাদা করে নিজ ভাষায় লেখা।",
      "no-approval-step": "রানের ভেতরে কোনো human approval নেই; আপনি নিজে পাবলিশ করবেন।",
      "no-label-on-screen": "স্ক্রিনে \"fictional story\" লেবেল নেই; শুধু ডেসক্রিপশনে এক লাইনের নোট।",
      "never-real-person": "বানানো গল্পকে কখনো সত্য বলা হবে না, কোনো বাস্তব মানুষের সাথেও জোড়া হবে না।",
      "every-claim-sourced": "প্রতিটি তথ্য সোর্সসহ যাচাই করা হবে।",
      "quran-verbatim": "কুরআন: শুধু Tanzil-এর হুবহু টেক্সট, কাটা শুধু আয়াতের শেষে, কুরআন কখনো synthesise করা হবে না।",
      "nothing-under-quran": "তিলাওয়াতের নিচে কিছুই নয়: মিউজিক, নাশিদ বা প্রকৃতির শব্দ নয়।",
      "no-depiction": "নবী, সাহাবি, ফেরেশতা বা আল্লাহকে কখনো দেখানো হবে না।",
      "ai-visuals-disclosed": "AI দৃশ্য শুধু যেখানে stock দিয়ে সম্ভব নয়, আর তা জানিয়ে দেওয়া হবে।",
    },
    notices: {
      "names-in-story": (names) => `গল্পে নাম আছে: ${names}। এটি বাস্তব মানুষ হলে "সত্য ঘটনা" বেছে নিন; তখন সোর্স থেকে ডকুমেন্টারি হবে।`,
      "prophet-never-fiction": () => "নবী বা সাহাবির কাহিনি কখনো বানানো গল্প হয় না; এটি সোর্স থেকে ডকুমেন্টারি হিসেবেই থাকবে।",
      "factual-topic": () => "এটি বাস্তব বিষয়, তাই ডকুমেন্টারি হিসেবে গবেষণা হবে। বানানো গল্প চাইলে \"বানানো গল্প\" বেছে নিন।",
    },
    verdict: { ready: "রেকর্ডিং তৈরি", usable: "চলবে, কিছু জিনিস ঠিক করা হবে", "fix-first": "আগে ঠিক করা ভালো" },
    reportTitle: "লাউডনেস ও নয়েজ রিপোর্ট",
    engineNotes: "ইঞ্জিনের নোট",
    planTitle: "ভয়েস প্ল্যান",
    ownVoice: "আপনার কণ্ঠ কখনো বদলানো হবে না। মূল ফাইল রাখা হবে।",
    neverTitle: "যা কখনো করা হবে না",
    editingTitle: "এডিটিং",
    gain: (g, t) => `চূড়ান্ত লেভেল ${t} LUFS করতে ${g > 0 ? "+" : ""}${g} dB`,
    limiter: "পিক -1 dBTP-তে ধরে রাখতে limiter লাগবে",
    otherVersions: "অন্য দুই ভার্সনের ভয়েস",
    sameRecitation: "একই তিলাওয়াত সব ভার্সনে; শুধু অনুবাদের সাবটাইটেল আলাদা।",
    viaElevenLabs: (m) => `আপনার ElevenLabs ভয়েস, মডেল ${m}`,
    nativeRate: (r, b) => `ফাইলের নিজের ${r / 1000} kHz${b ? ", " + b + "-bit" : ""}-এ মাপা হয়েছে।`,
    resampled: (r) => `ব্রাউজার অডিওটা ${r / 1000} kHz-এ খুলেছে; আসল sample rate দেখতে WAV দিন।`,
    quranLang: "কুরআন তিলাওয়াত সবসময় আরবি; ভাষা আরবি করা হলো।",
    tabIdea: "আইডিয়া",
    tabVoice: "ভয়েসওভার",
    qTitle: "কুরআন তিলাওয়াতের ফিল্ম",
    qSurah: "সূরা",
    qAyat: "আয়াত",
    qSurahHint: "সূরা ও আয়াত দিলে সবচেয়ে নিশ্চিত হয়। না দিলে রেকর্ডিং শুনে খোঁজা হবে; নিশ্চিত না হলে আপনাকে জিজ্ঞেস করা হবে, অনুমান করা হবে না।",
    qAdab: "ছবিতে কী দেখানো যাবে",
    adabStrict: "শুধু প্রকৃতি ও স্থাপত্য, কোনো প্রাণী নয়",
    adabNature: "প্রাণী ও পাখি চলবে, মানুষ নয়",
    adabPeople: "দূর থেকে মানুষ (মুখ নয়)",
    qFormat: "ফরম্যাট",
    qSpace: "কণ্ঠের পরিবেশ",
    spaceMosque: "মসজিদের হল",
    spaceClean: "শুকনো, পরিষ্কার",
    spaceGrand: "বড় হল",
    qReciter: "কারীর নাম",
    qArabic: "পর্দায় আরবি আয়াত (Tanzil-এর যাচাই করা লেখা)",
    qTranslation: "অনুবাদের সাবটাইটেল (এখন বন্ধ; পরে ইউটিউবের আলাদা ক্যাপশন হিসেবে)",
    qCommands: "আপনার কম্পিউটারে ফিল্ম বানানোর ধাপ",
    qCommandsHint: "এই কমান্ডগুলো রিপোজিটরির ফোল্ডারে চালান (Node, ffmpeg লাগবে)। শেষ ধাপে একজন রিভিউয়ারের নাম ছাড়া ফিল্ম প্রকাশযোগ্য হবে না।",
    items: {
      duration: "দৈর্ঘ্য",
      loudness: "লাউডনেস (integrated)",
      "true-peak": "ট্রু পিক",
      snr: "কণ্ঠ বনাম নয়েজ (SNR)",
      "noise-floor": "নয়েজ ফ্লোর",
      clipping: "ক্লিপিং",
      "dc-offset": "DC offset",
      "sample-rate": "Sample rate",
      pauses: "চুপ থাকার অংশ",
    },
    explain: {
      duration: { good: "", bad: "এক সেকেন্ডের কম" },
      loudness: { good: "লক্ষ্যের কাছেই", ok: "মিক্সে লেভেল ঠিক করা হবে", bad: "প্রায় নীরব বা খুব আস্তে; আওয়াজও বাড়বে" },
      "true-peak": { good: "নিরাপদ", ok: "সীমার কাছে; limiter সামলাবে", bad: "-1 dBTP পেরিয়েছে; limiter লাগবে" },
      snr: { good: "পরিষ্কার", ok: "কিছুটা আওয়াজ; হালকা noise reduction", bad: "আওয়াজ বেশি; শান্ত ঘরে আবার রেকর্ড করলে ভালো", info: "" },
      "noise-floor": { info: "চুপ থাকার সময় পেছনের আওয়াজ" },
      clipping: { good: "কোথাও ফাটেনি", bad: "কিছু জায়গায় ফেটে গেছে; মাইক থেকে একটু দূরে বা কম gain-এ রেকর্ড করুন" },
      "dc-offset": { good: "", ok: "সামান্য; সরানো হবে", bad: "সরানো হবে" },
      "sample-rate": { good: "", ok: "চলবে", bad: "৩২ kHz-এর কম; কণ্ঠ ভোঁতা শোনাবে", info: "" },
      pauses: { info: "" },
    },
    steps: {
      "dc-removal": () => "DC offset সরানো",
      "de-clip": () => "ফেটে যাওয়া পিক মেরামত",
      "noise-reduction": (s) => `noise reduction: ${s.strength === "light" ? "হালকা" : "মাঝারি"} (সর্বোচ্চ ${s.maxReductionDb} dB)`,
      "high-pass": (s) => `${s.hz} Hz-এর নিচের গুমগুম কাটা`,
      compressor: (s) => `হালকা compressor (${s.ratio}:1)`,
      "de-ess": () => "স/শ-এর তীক্ষ্ণতা একটু কমানো",
      reverb: () => "স্বাভাবিক ঘরের সামান্য reverb",
      loudness: (s) => `পুরো ট্র্যাক একসাথে ${s.targetLufs} LUFS-এ${s.gainDb === null ? "" : ` (${s.gainDb > 0 ? "+" : ""}${s.gainDb} dB)`}`,
      "true-peak-limiter": (s) => `true-peak limiter, সর্বোচ্চ ${s.ceilingDbtp} dBTP`,
      "elevenlabs-tts": (s) => `ElevenLabs ${s.modelId}`,
    },
  },
  en: {
    studio: "Studio",
    lead: "Type an idea, or give your voice recording. This is the advanced studio: some checks run in your browser, and film making runs on the server.",
    ideaTitle: "Idea or topic",
    ideaPlaceholder: "Any language, spelling mistakes are fine. For example: a poor boy starts with $50 and buys a Rolls-Royce",
    tryExample: "Examples:",
    modeLabel: "Kind of film",
    modeAuto: "Decide for me",
    modeReal: "True story (documentary)",
    modeStory: "Invented story",
    lengthLabel: "Length",
    lengthAuto: "From the format",
    lengthShort: "Short (1 min)",
    planButton: "Make the plan",
    voiceTitle: "Voice recording",
    dropMain: "Choose a recording or drop it here",
    dropHint: "WAV is the most exact; MP3, M4A, OGG, FLAC and WebM work too",
    voiceLang: "Language of the recording",
    contentLabel: "What it is",
    ctDoc: "Narration (documentary)",
    ctStory: "Story narration",
    ctIslamic: "Islamic talk",
    ctQuran: "Quran recitation",
    footer: "This page plans films and measures recordings. Script writing, transcription and rendering switch on once Cloudflare is connected.",
    emptyIdea: "Type an idea or a topic first.",
    tooBig: "The file is too large (over 4 GB). Use a shorter part.",
    tooBigDevice: (need, have) => need ? `Opening this file needs about ${need} MB of memory, and the browser on this device can safely use about ${have} MB. It was not measured here, so the phone does not crash. Export it as WAV or MP3 (those are measured a piece at a time), or open it on a computer.` : `This file's length cannot be read, so it is not safe to open on this device. Export it as WAV or MP3, or open it on a computer.`,
    measuringPct: (p) => `Measuring loudness and noise… ${p}%`,
    decodingPart: (i, n) => `Opening the audio… part ${i} of ${n}`,
    approximate: "the file was opened in parts, so the values are approximate",
    decodeFail: "This file could not be read. Export it as WAV or MP3 and try again.",
    reading: "Reading the file…",
    decoding: "Opening the audio…",
    measuring: "Measuring loudness and noise…",
    measured: "Measured",
    understood: "What I understood",
    fixedSpelling: "Spelling fixed:",
    noFix: "No spelling fixes needed.",
    language: "Language",
    langNames: { en: "English", bn: "Bangla", ar: "Arabic", "bn-latin": "Bangla in English letters", mixed: "Mixed", unknown: "Unknown" },
    filmType: "Kind of film",
    modeDocumentary: "Documentary (true, sourced)",
    "modeOwn-script": "Your own script",
    modeStoryLabel: "Invented story (movie-like)",
    islamic: "Islamic",
    aiVisuals: "Needs AI visuals (disclosed)",
    research: "Research needed",
    confidence: "Confidence",
    conf: { high: "high", medium: "medium", low: "low" },
    why: "Why (engine's reasons)",
    format: "Format",
    length: "Length",
    hook: "Hook",
    visuals: "Visuals",
    music: "Music",
    closestStyle: "Closest style",
    beats: "Story beats",
    reHooks: (n) => `A new question every 3 minutes (re-hook): ${n} times`,
    versionsTitle: "Plan for the three versions",
    versionsLead: "Each version is written natively in its own language, never translated.",
    audience: "Audience",
    register: "Register",
    words: "Narration",
    wordsValue: (w, wpm) => `about ${w} words (${wpm} words/min)`,
    voice: "Voice",
    voiceValue: (m) => `your recording (cleaned only), or your ElevenLabs voice: ${m}`,
    musicPolicy: { none: "nothing", "no-instruments": "no instruments (sound design / vocal nasheed)", score: "licensed score, well under the voice" },
    fonts: "Fonts",
    descNote: "Description line (no label on screen):",
    runTitle: "Automatic run",
    agentsUsed: (n) => `${n} agents`,
    working: (w) => `Of ${w.total} jobs, ${w.code + w.model} really run today: ${w.code} in code (checked the same way every time), ${w.model} in the model's stages (Claude, Gemini or your own model); ${w.built ? `${w.built} are built and tested but not wired into a run yet; ` : ""}${w.planned} are not built yet. Only the English (USA) version can be made today.`,
    stageWorking: (w) => `${w.code + w.model}/${w.total} working`,
    approvals: "Human approval steps inside the run: 0. You publish at the end.",
    perVersion: "per version",
    gates: "Automatic checks",
    rulesTitle: "Rules that apply",
    download: "Download plan JSON",
    copy: "Copy",
    copied: "Copied",
    rules: {
      "legal-footage-only": "Footage only from legal free sources (stock sites, Commons, NASA, Library of Congress, Smithsonian, the Met, Art Institute, Openverse) or with the creator's written permission. Nothing downloaded from Facebook, X, YouTube or TikTok.",
      "versions-native": "English (USA) and Arabic (Islamic outlook), each written natively.",
      "no-approval-step": "No human approval step inside the run; you publish.",
      "no-label-on-screen": "No \"fictional story\" label on screen; a one-line note in the description only.",
      "never-real-person": "An invented story is never called true and never tied to a real person.",
      "every-claim-sourced": "Every claim is checked against sources.",
      "quran-verbatim": "Quran: verbatim Tanzil text only, cut only at ayah ends, never synthesised.",
      "nothing-under-quran": "Nothing under recitation: no music, nasheed or nature sounds.",
      "no-depiction": "Prophets, Companions, angels and Allah are never depicted.",
      "ai-visuals-disclosed": "AI visuals only where stock cannot show it, and always disclosed.",
    },
    notices: {
      "names-in-story": (names) => `The story names ${names}. If this is a real person, choose "True story" so it is made from sources.`,
      "prophet-never-fiction": () => "The story of a prophet or a Companion is never fiction; it stays a sourced documentary.",
      "factual-topic": () => "This is a real topic, so it is researched as a documentary. Choose \"Invented story\" for fiction.",
    },
    verdict: { ready: "Recording is ready", usable: "Usable; a few things will be fixed", "fix-first": "Better to fix first" },
    reportTitle: "Loudness and noise report",
    engineNotes: "Engine notes",
    planTitle: "Voice plan",
    ownVoice: "Your voice is never altered. The original file is kept.",
    neverTitle: "Never done",
    editingTitle: "Editing",
    gain: (g, t) => `${g > 0 ? "+" : ""}${g} dB to reach ${t} LUFS`,
    limiter: "a limiter holds the peak at -1 dBTP",
    otherVersions: "Voice for the other two versions",
    sameRecitation: "The same recitation serves every version; only the translation subtitles differ.",
    viaElevenLabs: (m) => `your ElevenLabs voice, model ${m}`,
    nativeRate: (r, b) => `Measured at the file's own ${r / 1000} kHz${b ? ", " + b + "-bit" : ""}.`,
    resampled: (r) => `The browser opened the audio at ${r / 1000} kHz; upload WAV to check the original sample rate.`,
    quranLang: "Quran recitation is always Arabic; the language is set to Arabic.",
    tabIdea: "Idea",
    tabVoice: "Voiceover",
    qTitle: "Quran recitation film",
    qSurah: "Surah",
    qAyat: "Ayat",
    qSurahHint: "Giving the surah and ayat is surest. Without them the recording is listened to; if that is not sure, you are asked, nothing is guessed.",
    qAdab: "What the pictures may show",
    adabStrict: "Nature and architecture only, no living beings",
    adabNature: "Animals and birds allowed, no people",
    adabPeople: "People from afar (no faces)",
    qFormat: "Format",
    qSpace: "Space for the voice",
    spaceMosque: "Mosque hall",
    spaceClean: "Dry and clean",
    spaceGrand: "Grand hall",
    qReciter: "Reciter's name",
    qArabic: "Arabic ayah text on screen (Tanzil's verified text)",
    qTranslation: "Translation subtitles (off for now; later as separate YouTube captions)",
    qCommands: "Steps to make the film on your computer",
    qCommandsHint: "Run these in the repository folder (Node and ffmpeg needed). At the last step the film cannot be marked ready without a reviewer's name.",
    items: {
      duration: "Length",
      loudness: "Loudness (integrated)",
      "true-peak": "True peak",
      snr: "Voice vs noise (SNR)",
      "noise-floor": "Noise floor",
      clipping: "Clipping",
      "dc-offset": "DC offset",
      "sample-rate": "Sample rate",
      pauses: "Pauses",
    },
    explain: {
      duration: { good: "", bad: "under one second" },
      loudness: { good: "close to the target", ok: "the level is set in the mix", bad: "nearly silent or very quiet; noise rises too" },
      "true-peak": { good: "safe", ok: "near the ceiling; the limiter handles it", bad: "over -1 dBTP; a limiter is needed" },
      snr: { good: "clean", ok: "some noise; light noise reduction", bad: "noisy; a quieter room would be better", info: "" },
      "noise-floor": { info: "background sound in the pauses" },
      clipping: { good: "no clipping", bad: "clips in places; record further from the mic or with lower gain" },
      "dc-offset": { good: "", ok: "small; removed", bad: "removed" },
      "sample-rate": { good: "", ok: "fine", bad: "under 32 kHz; the voice will sound dull", info: "" },
      pauses: { info: "" },
    },
    steps: {
      "dc-removal": () => "remove DC offset",
      "de-clip": () => "repair clipped peaks",
      "noise-reduction": (s) => `noise reduction: ${s.strength} (at most ${s.maxReductionDb} dB)`,
      "high-pass": (s) => `cut rumble below ${s.hz} Hz`,
      compressor: (s) => `gentle compressor (${s.ratio}:1)`,
      "de-ess": () => "soften harsh s sounds",
      reverb: () => "a touch of natural room",
      loudness: (s) => `whole track to ${s.targetLufs} LUFS at once${s.gainDb === null ? "" : ` (${s.gainDb > 0 ? "+" : ""}${s.gainDb} dB)`}`,
      "true-peak-limiter": (s) => `true-peak limiter at ${s.ceilingDbtp} dBTP`,
      "elevenlabs-tts": (s) => `ElevenLabs ${s.modelId}`,
    },
  },
};

const VERSION_LANG = { ar: "ar", "en-US": "en", "bn-BD": "bn" };
const MODEL_NAMES = { eleven_multilingual_v2: "Multilingual v2", eleven_v3: "v3" };
const $ = (sel) => document.querySelector(sel);
const state = { lang: "bn", idea: null, analysis: null, nativeRate: true, bits: null, coach: null, coachText: "", coachChoices: new Map() };

function storedLang() {
  try { return localStorage.getItem("studio-lang"); } catch { return null; }
}
function t(key) {
  return T[state.lang][key];
}

/** Build an element; strings become text nodes, so typed text is never parsed as HTML. */
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return hh ? `${hh}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
function minutesLabel(seconds) {
  return seconds < 60 ? `${seconds} s` : `${Math.round((seconds / 60) * 10) / 10} min`;
}
const prettyId = (id) => id.replace(/-/g, " ");

function applyLang(lang) {
  state.lang = lang;
  document.documentElement.lang = lang;
  try { localStorage.setItem("studio-lang", lang); } catch { /* private mode */ }
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll("[data-ph]")) el.placeholder = t(el.dataset.ph);
  if (state.idea) renderIdea();
  if (state.analysis) renderVoice();
  coachCopy();
  radarCopy();
  if (state.coach) renderCoach();
}

// ---------- Idea ----------

function runIdea() {
  const text = $("#idea").value;
  const error = $("#idea-error");
  error.hidden = true;
  if (!text.trim()) {
    error.textContent = t("emptyIdea");
    error.hidden = false;
    state.idea = null;
    $("#idea-out").replaceChildren();
    return;
  }
  const mode = document.querySelector("input[name=mode]:checked").value;
  const minutes = Number($("#minutes").value) || null;
  try {
    state.idea = planIdea({ text, mode, minutes });
    renderIdea();
    $("#idea-out").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    error.textContent = e.message;
    error.hidden = false;
  }
}

function renderIdea() {
  const p = state.idea;
  const L = T[state.lang];
  const r = p.reading;
  const modeText = p.filmMode === "story" ? L.modeStoryLabel : p.filmMode === "own-script" ? L["modeOwn-script"] : L.modeDocumentary;

  const understood = h("div", { class: "panel" },
    h("h3", null, L.understood),
    h("p", { dir: "auto" }, r.fixed),
    r.corrections.length
      ? h("p", { class: "fix" }, L.fixedSpelling, " ", r.corrections.map((c, i) => [i ? ", " : "", h("s", { dir: "auto" }, c.from), " → ", h("b", { dir: "auto" }, c.to)]))
      : h("p", { class: "fix" }, L.noFix),
    h("p", { class: "small muted" }, `${L.language}: ${L.langNames[r.language] || r.language}`),
  );

  const kind = h("div", { class: "panel" },
    h("h3", null, L.filmType),
    h("div", { class: "badges" },
      h("span", { class: "badge main" }, modeText),
      p.islamic && h("span", { class: "badge ok" }, L.islamic),
      p.needsAiVisuals && h("span", { class: "badge warn" }, L.aiVisuals),
      p.needsResearch && h("span", { class: "badge" }, L.research),
      h("span", { class: "badge" }, `${L.confidence}: ${L.conf[p.confidence]}`),
    ),
    p.notices.map((n) => h("p", { class: "notice" }, L.notices[n](p.names.join(", ")))),
    h("details", null, h("summary", null, L.why), h("ul", { lang: "en" }, p.reasons.map((x) => h("li", null, x)))),
  );

  const f = p.format;
  const format = h("div", { class: "panel" },
    h("h3", null, `${L.format}: `, h("span", { lang: "en" }, f.name)),
    h("dl", { class: "kv" },
      h("dt", null, L.length), h("dd", null, minutesLabel(p.durationSeconds)),
      p.closestStyle && [h("dt", null, L.closestStyle), h("dd", { lang: "en" }, p.closestStyle.name)],
      h("dt", null, L.hook), h("dd", { lang: "en" }, f.hook),
      h("dt", null, L.visuals), h("dd", { lang: "en" }, f.visuals),
      h("dt", null, L.music), h("dd", { lang: "en" }, f.music),
    ),
  );

  const beats = h("div", { class: "panel" },
    h("h3", null, L.beats),
    h("ol", { class: "beats", lang: "en" }, p.beats.map((b) => h("li", null, h("span", { class: "time" }, clock(b.atSeconds)), h("span", null, h("span", { class: "beat-id" }, prettyId(b.id)), " — ", b.purpose)))),
    p.reHooks.length ? h("p", { class: "small muted" }, L.reHooks(p.reHooks.length)) : null,
  );

  const versions = h("div", { class: "panel" },
    h("h3", null, L.versionsTitle),
    h("p", { class: "small muted" }, L.versionsLead),
    h("div", { class: "versions" }, p.versions.map((v) => h("article", { class: "version" },
      h("h4", null, h("span", { lang: VERSION_LANG[v.id], dir: v.direction }, v.nativeName), " · ", v.name),
      h("dl", { class: "kv" },
        h("dt", null, L.audience), h("dd", { lang: "en" }, v.audience),
        h("dt", null, L.register), h("dd", { lang: "en" }, v.register),
        h("dt", null, L.words), h("dd", null, L.wordsValue(v.narrationWords, v.wordsPerMinute)),
        h("dt", null, L.voice), h("dd", null, L.voiceValue(MODEL_NAMES[v.voice.elevenlabs] || v.voice.elevenlabs)),
        h("dt", null, L.music), h("dd", null, L.musicPolicy[v.music.policy]),
        h("dt", null, L.fonts), h("dd", { lang: "en" }, `${v.fonts.display}, ${v.fonts.text}`),
      ),
      v.descriptionNote && h("div", { class: "note" }, h("div", { class: "small muted" }, L.descNote), h("div", { lang: VERSION_LANG[v.id], dir: v.direction }, v.descriptionNote)),
    ))),
  );

  const run = h("div", { class: "panel" },
    h("h3", null, `${L.runTitle} · ${L.agentsUsed(p.run.agentsUsed)}`),
    h("p", { class: "small" }, L.approvals),
    p.run.working ? h("p", { class: "small" }, L.working(p.run.working)) : null,
    h("ol", { class: "stages", lang: "en" }, p.run.stages.map((s) => h("li", null, h("span", null, s.title), h("span", { class: "muted small" }, `${s.working ? L.stageWorking(s.working) : s.agents}${s.perVersion ? " · " + L.perVersion : ""}`)))),
    h("details", null, h("summary", null, `${L.gates} (${p.run.gates.length})`), h("ul", { lang: "en" }, p.run.gates.map((g) => h("li", null, h("b", null, g.id), ": ", g.rule)))),
  );

  const rules = h("div", { class: "panel" },
    h("h3", null, L.rulesTitle),
    h("ul", null, p.rules.map((id) => h("li", null, L.rules[id]))),
    h("div", { class: "actions" },
      h("button", { type: "button", class: "ghost", onclick: () => downloadJson(p, "zupona-plan.json") }, L.download),
    ),
  );

  $("#idea-out").replaceChildren(understood, kind, format, beats, versions, run, rules);
}

function downloadJson(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Voice ----------

// The voice check runs in constant memory, so a phone never holds a whole
// recording: a WAV is read by the worker slice by slice; another format is
// decoded by the browser only when it fits this device's memory budget (an
// MP3 that does not fit is decoded in parts and marked approximate), and
// anything else that does not fit is refused with the reason, never a crash.

/** Memory this page may use for decoded audio, from what the device reports (Chrome) or a careful guess. */
export function memoryBudgetMb(nav = navigator) {
  const gb = typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || "");
  const total = gb !== null ? gb * 1024 : mobile ? 2048 : 4096;
  return Math.max(120, Math.min(800, Math.round(total * 0.15)));
}

let worker = null;
/** The audio worker, or null where workers cannot start (the page then measures by itself, still slice by slice). */
function audioWorker() {
  try {
    worker = worker || new Worker(new URL("./audio-worker.js", import.meta.url), { type: "module" });
    return worker;
  } catch {
    return null;
  }
}

/** Send the worker its work and wait for the result; progress goes to onProgress. */
function workerJob(w, start, onProgress) {
  return new Promise((resolve, reject) => {
    w.onmessage = (e) => {
      const d = e.data;
      if (typeof d.progress === "number") { onProgress?.(d.progress); return; }
      if (d.error) reject(new Error(d.error));
      else resolve(d);
    };
    w.onerror = (e) => { e.preventDefault(); worker = null; reject(new Error("worker")); };
    start(w);
  });
}

/** The recording's length from the player's metadata (no decoding), or null. */
function mediaSeconds(player) {
  return new Promise((resolve) => {
    const known = () => (Number.isFinite(player.duration) && player.duration > 0 ? player.duration : null);
    if (known()) return resolve(known());
    const done = () => resolve(known());
    player.addEventListener("loadedmetadata", done, { once: true });
    player.addEventListener("error", () => resolve(null), { once: true });
    setTimeout(done, 4000);
  });
}

/** True when the bytes start like an MP3 (an ID3 tag or a frame sync), which can be decoded in parts. */
function looksLikeMp3(head, file) {
  const b = new Uint8Array(head);
  return (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) || /mpeg|mp3/i.test(file.type) || /\.mp3$/i.test(file.name);
}

/**
 * One decoder for a whole file: an offline context opens no audio device and
 * is reused for every part (a new AudioContext per part piles up memory).
 */
function audioDecoder() {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (Offline) {
    const ctx = new Offline(1, 1, 48000);
    return { decode: (bytes) => new Promise((resolve, reject) => ctx.decodeAudioData(bytes, resolve, reject)), close: () => {} };
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  return { decode: (bytes) => new Promise((resolve, reject) => ctx.decodeAudioData(bytes, resolve, reject)), close: () => { if (ctx.close) ctx.close().catch(() => {}); } };
}

/** Let the browser run its garbage collector between parts. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A decoded buffer to the analyzer in 10-second pieces, so no second full copy is ever made. */
async function sendDecoded(audio, push) {
  const channels = Math.min(2, audio.numberOfChannels);
  const step = audio.sampleRate * 10;
  for (let at = 0; at < audio.length; at += step) {
    const piece = [];
    for (let c = 0; c < channels; c += 1) piece.push(audio.getChannelData(c).slice(at, Math.min(audio.length, at + step)));
    await push(piece);
  }
}

/**
 * Pieces to the worker with backpressure: decoding is faster than measuring,
 * so without waiting, every decoded piece would queue up in the worker at once.
 * At most two pieces are in flight.
 */
function pcmStream(w) {
  let inFlight = 0;
  let wake = null;
  let failed = null;
  w.onmessage = (e) => {
    if (e.data.ack) inFlight -= 1;
    else if (e.data.error) failed = new Error(e.data.error);
    if (wake) { const r = wake; wake = null; r(); }
  };
  w.onerror = (e) => { e.preventDefault(); worker = null; failed = new Error("worker"); if (wake) { const r = wake; wake = null; r(); } };
  return {
    start: (sampleRate, channels) => w.postMessage({ kind: "pcm-start", sampleRate, channels }),
    async send(piece) {
      while (inFlight >= 2 && !failed) await new Promise((r) => { wake = r; });
      if (failed) throw failed;
      inFlight += 1;
      w.postMessage({ kind: "pcm-chunk", channels: piece }, piece.map((c) => c.buffer));
    },
    async drain() {
      while (inFlight > 0 && !failed) await new Promise((r) => { wake = r; });
      if (failed) throw failed;
    },
  };
}

async function handleFile(file) {
  const status = $("#voice-status");
  const error = $("#voice-error");
  error.hidden = true;
  state.analysis = null;
  state.approximate = false;
  $("#voice-out").replaceChildren();
  $("#file-name").textContent = file.name;
  const player = $("#player");
  if (player.src) URL.revokeObjectURL(player.src);
  player.src = URL.createObjectURL(file);
  player.hidden = false;
  const fail = (message) => { status.textContent = ""; error.textContent = message; error.hidden = false; };
  try {
    status.textContent = t("reading");
    const head = await file.slice(0, 65536).arrayBuffer();
    const w = audioWorker();
    const progress = (p) => { status.textContent = t("measuringPct")(Math.round(p * 100)); };
    let result = null;
    if (isWav(head)) {
      if (file.size > 4 * 1024 ** 3) return fail(t("tooBig"));
      status.textContent = t("measuring");
      if (w) result = await workerJob(w, (x) => x.postMessage({ kind: "wav-file", file }), progress).catch(() => null);
      if (!result) {
        // No worker: the page measures it the same way, slice by slice.
        const m = await measureWavFile({ size: file.size, read: (a, b) => file.slice(a, b).arrayBuffer(), analyzer: (r, c) => createRecordingAnalyzer(r, c), maxChannels: 2, onProgress: (d, n) => progress(d / n) });
        result = { analysis: m.analysis, nativeRate: true, bits: m.layout.bits };
      }
    } else {
      const budget = memoryBudgetMb();
      const seconds = await mediaSeconds(player);
      // A decoded second is 48,000 samples a channel, 4 bytes each. Measured in Chromium (12 Nov 2026), decoding a
      // whole file costs about three times that at its peak (the decoder's own buffers), so the estimate is tripled.
      const neededMb = seconds ? 3 * Math.ceil((seconds * 48000 * 2 * 4) / 1048576) + Math.ceil(file.size / 1048576) : null;
      const fits = neededMb !== null && neededMb <= budget;
      const mp3 = looksLikeMp3(head, file);
      if (!fits && !mp3) return fail(t("tooBigDevice")(neededMb, budget));
      // About a minute of MP3 a part: each decodes to some 25 MB, and only one part is held at a time.
      const PART = 1048576;
      const parts = fits ? [file] : Array.from({ length: Math.ceil(file.size / PART) }, (_, i) => file.slice(i * PART, (i + 1) * PART));
      let analyzer = null;
      let started = false;
      let currentRate = 0;
      const stream = w ? pcmStream(w) : null;
      const push = async (piece) => {
        if (!started) {
          started = true;
          if (stream) stream.start(currentRate, piece.length);
          else analyzer = createRecordingAnalyzer(currentRate, piece.length);
        }
        if (stream) await stream.send(piece);
        else analyzer.push(piece);
      };
      const decoder = audioDecoder();
      try {
        for (const [i, part] of parts.entries()) {
          status.textContent = parts.length > 1 ? t("decodingPart")(i + 1, parts.length) : t("decoding");
          const audio = await decoder.decode(await part.arrayBuffer());
          currentRate = audio.sampleRate;
          await sendDecoded(audio, push);
          if (parts.length > 1) await breathe();
        }
      } finally {
        decoder.close();
      }
      if (!started) throw new Error("no audio");
      if (stream) await stream.drain();
      status.textContent = t("measuring");
      const approximate = parts.length > 1;
      result = w ? await workerJob(w, (x) => x.postMessage({ kind: "pcm-end", approximate }), progress) : { analysis: analyzer.finish(), nativeRate: false, bits: null, approximate };
    }
    state.analysis = result.analysis;
    state.nativeRate = result.nativeRate;
    state.bits = result.bits;
    state.approximate = Boolean(result.approximate);
    status.textContent = `${t("measured")} ✓${state.approximate ? ` · ${t("approximate")}` : ""}`;
    renderVoice();
    $("#voice-out").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    fail(t("decodeFail"));
    console.error(e);
  }
}

function formatValue(item, a) {
  const v = item.value;
  if (v === null || v === undefined) return "—";
  switch (item.id) {
    case "duration": return clock(v);
    case "loudness": return `${v.toFixed(1)} LUFS`;
    case "true-peak": return `${v.toFixed(1)} dBTP`;
    case "snr": return `${v.toFixed(0)} dB`;
    case "noise-floor": return `${v.toFixed(0)} dBFS`;
    case "clipping": return String(v);
    case "dc-offset": return v.toFixed(4);
    case "sample-rate": return `${v / 1000} kHz · ${a.channels === 1 ? "mono" : "stereo"}`;
    case "pauses": return `${Math.round(v * 100)}%`;
    default: return String(v);
  }
}

function renderVoice() {
  const L = T[state.lang];
  const a = state.analysis;
  const ctype = $("#ctype").value;
  const versionId = document.querySelector("input[name=vlang]:checked").value;
  const plan = planRecording({ analysis: a, versionId, contentType: ctype, nativeRate: state.nativeRate });
  const report = h("div", { class: "panel" },
    h("div", { class: `verdict ${plan.report.verdict}` }, L.verdict[plan.report.verdict]),
    h("h3", null, L.reportTitle),
    h("table", { class: "report" }, h("tbody", null, plan.report.items.map((item) => {
      const why = (L.explain[item.id] || {})[item.level] || "";
      return h("tr", null,
        h("td", null, h("span", { class: `dot ${item.level}`, title: item.level })),
        h("td", null, L.items[item.id], why && h("div", { class: "small muted" }, why)),
        h("td", { class: "val" }, formatValue(item, a)),
      );
    }))),
    h("p", { class: "small muted" }, state.nativeRate ? L.nativeRate(a.sampleRate, state.bits) : L.resampled(a.sampleRate)),
    a.problems.length ? h("details", { open: true }, h("summary", null, L.engineNotes), h("ul", { lang: "en" }, a.problems.map((x) => h("li", null, x)))) : null,
  );

  const own = plan.own;
  const steps = own.chain.map((s) => h("li", null, (L.steps[s.step] || (() => s.step))(s)));
  const voice = h("div", { class: "panel" },
    h("h3", null, L.planTitle),
    h("p", null, h("b", null, L.ownVoice)),
    h("ol", { class: "chain" }, steps),
    h("p", { class: "small" }, L.gain(plan.gain.gainDb, plan.targetLufs), plan.gain.needsLimiter ? `; ${L.limiter}` : ""),
    h("h4", null, L.music), h("p", null, L.musicPolicy[own.music.policy], h("div", { class: "small muted", lang: "en" }, own.music.reason)),
    h("h4", null, L.editingTitle), h("p", { class: "small", lang: "en" }, `${own.editing.cutAt}; ${own.editing.timing}.`),
    h("details", null, h("summary", null, L.neverTitle), h("ul", { lang: "en" }, own.never.map((x) => h("li", null, x)))),
    own.warnings.length ? h("ul", { lang: "en", class: "small" }, own.warnings.filter((w) => !a.problems.includes(w)).map((w) => h("li", null, w))) : null,
    h("h4", null, L.otherVersions),
    h("ul", null, plan.others.map((o) => h("li", null,
      h("b", { lang: VERSION_LANG[o.versionId] }, o.versionId === "ar" ? "العربية" : o.versionId === "en-US" ? "English" : "বাংলা"), ": ",
      o.kind === "same-recitation" ? L.sameRecitation : L.viaElevenLabs(MODEL_NAMES[o.modelId] || o.modelId),
    ))),
  );
  $("#voice-out").replaceChildren(report, voice);
}

// ---------- Topic radar (engine/src/topic-radar.mjs): which topics have demand now ----------

function radarCopy() {
  const L = (code) => say({ code }, state.lang);
  for (const [id, code] of [["radar-title", "radar.tab"], ["radar-lead", "radar.lead"], ["radar-niche-label", "radar.niche"], ["radar-run", "radar.run"]]) $(`#${id}`).textContent = L(code);
  $("#tab-radar").textContent = L("radar.tab");
  renderMarket();
}

/** The niche market ledger's top 10 (engine/data/niche-market.json, written by local/niche-market.mjs). */
let marketTop = null;
async function renderMarket() {
  try { if (!marketTop) marketTop = await (await fetch("/studio/data/niche-market-top.json")).json(); } catch { marketTop = null; }
  const card = $("#market-card");
  if (!card) return;
  if (!marketTop?.topics?.length) { card.hidden = true; return; }
  card.hidden = false;
  $("#market-title").textContent = say({ code: "market.title" }, state.lang);
  $("#market-lead").textContent = say({ code: "market.lead", params: { n: marketTop.topics.length, films: marketTop.nicheFilms } }, state.lang);
  $("#market-list").replaceChildren(...marketTop.topics.map((t) => h("li", {}, say({ code: "market.row", params: t }, state.lang))));
}

async function runRadar() {
  const out = $("#radar-out"), status = $("#radar-status");
  out.replaceChildren();
  const ahead = anniversariesAhead({ now: Date.now() });
  /** @type {any[] | null} */
  let outliers = null;
  const token = $("#film-token")?.value.trim();
  if (token) {
    status.textContent = state.lang === "bn" ? "ইউটিউবে খোঁজা হচ্ছে…" : "Searching YouTube…";
    try {
      const res = await fetch(`/api/ideas?q=${encodeURIComponent($("#radar-niche").value.trim() || "engineering disaster documentary")}&months=3`, { headers: { authorization: `Bearer ${token}` } });
      const body = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(body.picks)) outliers = body.picks;
      else status.textContent = String(body.error ?? res.status);
    } catch { status.textContent = say({ code: "radar.keyNeeded" }, state.lang); }
  } else status.textContent = say({ code: "radar.keyNeeded" }, state.lang);
  if (outliers) status.textContent = "";
  const picks = radarSuggestions({ anniversaries: ahead, outliers, now: Date.now() });
  if (!picks.length) { out.append(h("p", { class: "muted" }, say({ code: "radar.none" }, state.lang))); return; }
  const list = h("ol", {});
  for (const p of picks) list.append(h("li", {}, say({ code: p.kind === "anniversary" ? "radar.anniversary" : "radar.outlier", params: { title: p.title, ours: p.ours, ...p.why } }, state.lang)));
  out.append(list);
}

// ---------- Script coach (engine/src/script-coach.mjs): his draft, marked in code before he records ----------

function coachCopy() {
  const L = (code) => say({ code }, state.lang);
  for (const [id, code] of [
    ["coach-title", "coach.tab"], ["coach-lead", "coach.lead"], ["coach-topic-label", "coach.topic"],
    ["coach-drop-label", "coach.drop"], ["coach-script-label", "coach.scriptLabel"], ["coach-run", "coach.run"],
  ]) $(`#${id}`).textContent = L(code);
  $("#tab-coach").textContent = L("coach.tab");
  $("#coach-script").placeholder = state.lang === "bn" ? "অথবা আপনার খসড়া এখানে পেস্ট করুন…" : "Or paste your draft here…";
}

function runCoach() {
  const error = $("#coach-error");
  error.hidden = true;
  const text = $("#coach-script").value;
  if (!text.trim()) {
    error.textContent = say({ code: "coach.empty" }, state.lang);
    error.hidden = false;
    state.coach = null;
    state.coachChoices = new Map();
    $("#coach-out").replaceChildren();
    return;
  }
  state.coachText = text;
  state.coach = coachScript({ text, topic: $("#coach-topic").value.trim() });
  state.coachChoices = new Map(state.coach.marks.map((m) => [m.id, ""]));
  $("#coach-status").textContent = "";
  startDoctor(text, $("#coach-topic").value.trim());
  renderCoach();
  $("#coach-out").scrollIntoView({ behavior: "smooth", block: "start" });
}

function chooseCoach(id, choice) {
  if (!state.coach) return;
  state.coachChoices.set(id, state.coachChoices.get(id) === choice ? "" : choice);
  renderCoach();
}

function downloadCoach() {
  if (!state.coach) return;
  const title = $("#coach-topic").value.trim() || "draft";
  const blob = new Blob([coachReportMarkdown(state.coach, { title })], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "script-coach.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function askCoachBrain() {
  if (!state.coach) return;
  const status = $("#coach-status"), error = $("#coach-error");
  error.hidden = true;
  const token = $("#film-token").value.trim();
  if (!token) { status.textContent = say({ code: "coach.brainNeeds" }, state.lang); return; }
  status.textContent = state.lang === "bn" ? "ফ্রি-ব্রেইন পড়ছে…" : "The free brain is reading…";
  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: state.coachText, topic: $("#coach-topic").value.trim() }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      status.textContent = "";
      error.textContent = say({ code: "coach.brainError", params: { why: String(body.error ?? res.status) } }, state.lang);
      error.hidden = false;
      return;
    }
    const report = body.report;
    if (!report) return;
    const before = new Map(state.coachChoices);
    state.coach = report;
    state.coachChoices = new Map(report.marks.map((m) => [m.id, before.get(m.id) ?? ""]));
    status.textContent = report.stopped
      ? say({ code: "coach.brainStopped", params: { why: report.stopped } }, state.lang)
      : report.brainUsed
        ? say({ code: "coach.brainUsed", params: { count: report.marks.filter((m) => m.rule === "brain").length } }, state.lang)
        : say({ code: "coach.brainNone" }, state.lang);
    renderCoach();
  } catch (e) {
    status.textContent = "";
    error.textContent = say({ code: "coach.brainError", params: { why: String(e.message ?? e) } }, state.lang);
    error.hidden = false;
  }
}

function renderCoach() {
  const out = $("#coach-out");
  const r = state.coach;
  if (!r) { out.replaceChildren(); return; }
  const lang = state.lang;
  const L = (code, params) => say({ code, params }, lang);
  const scores = h("div", { class: "panel" },
    h("h3", null, L("coach.scores")),
    h("div", { class: "score-grid" }, r.scores.map((s) => {
      const cls = s.value === null ? "none" : s.value >= 7 ? "ok" : "warn";
      return h("div", { class: `score ${cls}` },
        h("b", null, s.label[lang]),
        h("span", { class: "score-value" }, s.value === null ? "—" : `${s.value}/10`),
        h("span", { class: "small muted" }, s.measured[lang]));
    })),
    r.unmeasured.length ? h("ul", { class: "small" }, r.unmeasured.map((u) => h("li", null, `${u.id}: ${u.why[lang]}`))) : null);

  const fail = r.marks.filter((m) => m.kind === "fail").length;
  const chosen = [...state.coachChoices.values()];
  const accept = chosen.filter((v) => v === "accept").length;
  const ignore = chosen.filter((v) => v === "ignore").length;
  const marks = h("div", { class: "panel" },
    h("h3", null, r.marks.length ? L("coach.marks", { count: r.marks.length, fail }) : L("coach.noMarks")),
    r.marks.length ? h("ol", { class: "coach-marks" }, r.marks.map((m) => {
      const choice = state.coachChoices.get(m.id) ?? "";
      return h("li", { class: `coach-item${m.kind === "info" ? " info" : ""}` },
        h("p", { class: "small muted" }, `${m.rule} · ${clock(m.time ?? 0)}`),
        h("blockquote", { dir: "auto" }, m.quote),
        h("p", null, m.why[lang]),
        h("p", { class: "fix" }, m.fix[lang]),
        h("div", { class: "coach-actions" },
          h("button", { type: "button", class: "chip", "aria-pressed": String(choice === "accept"), onclick: () => chooseCoach(m.id, "accept") }, L("coach.accept")),
          h("button", { type: "button", class: "chip", "aria-pressed": String(choice === "ignore"), onclick: () => chooseCoach(m.id, "ignore") }, L("coach.ignore"))));
    })) : null,
    r.marks.length ? h("p", { class: "small muted" }, L("coach.chosen", { accepted: accept, ignored: ignore, total: r.marks.length })) : null,
    h("p", null,
      h("button", { type: "button", class: "chip", onclick: downloadCoach }, L("coach.download")),
      " ",
      h("button", { type: "button", class: "chip", onclick: askCoachBrain }, L("coach.brain"))));

  const markedText = h("div", { class: "coach-script", dir: "auto" });
  markedText.innerHTML = coachMarkedHtml(state.coachText, r.marks, lang);
  const marked = h("div", { class: "panel" }, h("h3", null, L("coach.marked")), markedText);
  out.replaceChildren(...(state.doctor ? [doctorPanel()] : []), scores, marks, marked);
}

// ---------- Story doctor (engine/src/script-doctor.mjs): what a viewer would feel, the facts, and a version to voice ----------

/** Score the draft and make the improved version from its own words; the facts arrive a moment later. */
function startDoctor(text, topic) {
  const before = doctorScript({ text, topic });
  if (before.total === null) { state.doctor = null; return; }
  const code = improveByCode({ text, topic });
  const d = state.doctor = { topic, source: text, before, text: code.text, after: doctorScript({ text: code.text, topic }), changes: code.changes, parts: [], by: "code", check: null, pack: null, factsWhy: "", busy: "" };
  if (!topic) return;
  lookupPack({ topic, base: "/studio/facts", fetch: (u) => fetch(u) }).then((r) => {
    d.pack = r.pack;
    d.factsWhy = r.error;
    if (r.pack) d.check = factCheck({ pack: r.pack, text });
    if (state.doctor === d) renderCoach();
  });
}

async function rewriteWithBrain() {
  const d = state.doctor, token = $("#film-token").value.trim();
  if (!d || d.busy) return;
  const L = (code, params) => say({ code, params }, state.lang);
  if (!token) { d.busy = ""; d.note = { code: "coach.brainNeeds" }; renderCoach(); return; }
  const brain = brainThrough(async (ask) => {
    const res = await fetch("/api/coach", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ doctor: ask }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String(body.error ?? res.status));
    return String(body.text ?? "");
  });
  const show = (text) => { d.busy = text; const el = $("#doctor-status"); if (el) el.textContent = text; };
  d.note = null;
  const r = await doctorWithBrain({ text: d.source, topic: d.topic, pack: d.pack, brain, onPart: (part, parts) => { show(L("doctor.working", { part, parts })); if (part === 1) renderCoach(); } });
  d.busy = "";
  if ((r.after.total ?? 0) >= (d.after.total ?? 0)) Object.assign(d, { text: r.text, after: r.after, by: r.by, changes: r.by === "code" ? d.changes : [] });
  d.parts = r.parts;
  d.note = r.stopped ? { code: "doctor.stopped", params: { why: r.stopped } } : { code: "doctor.done", params: { changed: r.parts.filter((p) => p.changed).length, parts: r.parts.length } };
  if (state.doctor === d) renderCoach();
}

function downloadDoctor() {
  const d = state.doctor;
  const blob = new Blob([doctorMarkdown({ ...d, sources: d.pack?.sources.length, lang: state.lang })], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "story-doctor.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function doctorPanel() {
  const d = state.doctor, L = (code, params) => say({ code, params }, state.lang);
  const rows = d.check ? flaggedRows(d.check) : [];
  const button = (code, onclick, off = false) => h("button", { type: "button", class: "chip", onclick, ...(off ? { disabled: "" } : {}) }, L(code));
  return h("div", { class: "panel", id: "doctor" },
    h("h3", null, L("doctor.title")),
    h("p", null, L("doctor.total", { before: d.before.total, after: d.after.total })),
    h("p", { class: "small muted" }, L("doctor.ruler")),
    h("div", { class: "score-grid" }, DOCTOR_DIMS.map((x) => {
      const v = d.before.score[x.id], w = d.after.score[x.id];
      return h("div", { class: `score ${w >= 7 ? "ok" : "warn"}` }, h("b", null, L(`doctor.dim.${x.id}`)), h("span", { class: "score-value" }, v === w ? `${v}` : `${v} → ${w}`));
    })),
    d.check
      ? h("div", null, h("h3", null, L("doctor.facts", { checked: d.check.checked, sources: d.pack.sources.length, confirmed: d.check.counts.confirmed, flagged: rows.length })),
        rows.length ? h("ul", { class: "coach-marks" }, rows.map((r) => h("li", { class: "coach-item" },
          h("p", null, L("doctor.factRow", { said: r.said, found: r.found }), " ", h("a", { href: r.url, target: "_blank", rel: "noopener noreferrer" }, r.site)),
          h("blockquote", { dir: "auto" }, r.sentence)))) : null)
      : h("p", { class: "small muted" }, d.topic ? (d.factsWhy ? L("doctor.factsNone", { reason: d.factsWhy }) : "…") : L("doctor.factsTopic")),
    h("details", { open: "" }, h("summary", null, L("doctor.notes", { count: d.before.notes.length })),
      h("ol", { class: "coach-marks" }, d.before.notes.map((n) => h("li", { class: "coach-item" },
        h("p", { class: "small muted" }, clockOf(n.at)), h("blockquote", { dir: "auto" }, n.text), h("p", { class: "fix" }, L(n.code, n.params)))))),
    h("h3", null, L("doctor.improved")),
    h("p", { class: "small muted" }, L(d.by === "brain" ? "doctor.byBrain" : "doctor.byCode")),
    d.changes.length ? h("ul", { class: "small" }, d.changes.map((c) => h("li", null, L(`doctor.change.${c.kind}`, { at: clockOf(c.at) })))) : null,
    h("textarea", { id: "doctor-text", rows: "14", dir: "auto", "aria-label": L("doctor.improved"), oninput: (e) => { d.text = e.target.value; } }, d.text),
    h("p", { class: "status", id: "doctor-status", role: "status" }, d.busy || (d.note ? say(d.note, state.lang) : "")),
    h("p", null,
      button("doctor.copy", async () => { await navigator.clipboard.writeText(d.text); $("#doctor-status").textContent = L("doctor.copied"); }), " ",
      button("doctor.download", downloadDoctor), " ",
      button("doctor.rewrite", rewriteWithBrain, Boolean(d.busy))));
}

// ---------- Wiring ----------

function init() {
  for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => applyLang(b.dataset.lang));
  $("#idea-form").addEventListener("submit", (e) => { e.preventDefault(); runIdea(); });
  for (const c of document.querySelectorAll("[data-example]")) c.addEventListener("click", () => { $("#idea").value = c.dataset.example; runIdea(); });
  for (const r of document.querySelectorAll("input[name=mode]")) r.addEventListener("change", () => state.idea && runIdea());
  $("#minutes").addEventListener("change", () => state.idea && runIdea());

  const file = $("#file");
  file.addEventListener("change", () => file.files[0] && handleFile(file.files[0]));
  const drop = $("#drop");
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
  for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFile(f); });
  $("#voice-form").addEventListener("submit", (e) => e.preventDefault());
  $("#ctype").addEventListener("change", () => {
    if ($("#ctype").value === "quran_recitation") {
      document.querySelector("input[name=vlang][value=ar]").checked = true;
      $("#voice-status").textContent = t("quranLang");
    }
    if (state.analysis) renderVoice();
  });
  for (const r of document.querySelectorAll("input[name=vlang]")) r.addEventListener("change", () => {
    if ($("#ctype").value === "quran_recitation" && r.value !== "ar") $("#ctype").value = "documentary";
    if (state.analysis) renderVoice();
  });

  for (const b of document.querySelectorAll("[data-tab]")) b.addEventListener("click", () => showTab(b.dataset.tab));
  $("#coach-form").addEventListener("submit", (e) => { e.preventDefault(); runCoach(); });
  $("#radar-form").addEventListener("submit", (e) => { e.preventDefault(); runRadar(); });
  $("#coach-file").addEventListener("change", async () => {
    const f = $("#coach-file").files[0];
    if (!f) return;
    try { $("#coach-script").value = await f.text(); runCoach(); } catch { /* not a text file */ }
  });
  for (const id of ["#q-surah", "#q-ayat", "#q-adab", "#q-format", "#q-space", "#q-reciter", "#q-arabic"]) $(id).addEventListener("input", quranSteps);
  $("#ctype").addEventListener("change", quranSteps);
  file.addEventListener("change", quranSteps);

  const saved = storedLang();
  applyLang(saved === "en" || saved === "bn" ? saved : "bn");
  showTab(location.hash === "#voice" ? "voice" : location.hash === "#coach" ? "coach" : location.hash === "#radar" ? "radar" : "idea");
  quranSteps();
}

// ---------- Tabs: Idea and Voiceover ----------

function showTab(name) {
  for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === name));
  $("#panel-idea").hidden = name !== "idea";
  $("#panel-voice").hidden = name !== "voice";
  $("#panel-coach").hidden = name !== "coach";
  $("#panel-radar").hidden = name !== "radar";
  // The full English film (System A) belongs to the Idea tab.
  const film = $("#film");
  if (film) film.hidden = name !== "idea";
  document.querySelector(".grid").classList.add("one-tab");
}

/** A value for a shell command line, quoted. */
const shq = (v) => "'" + String(v).replace(/'/g, "'\\''") + "'";

/** The steps that make the film from the recording, built from the choices on the page. */
function quranSteps() {
  const quran = $("#ctype").value === "quran_recitation";
  $("#quran-opts").hidden = !quran;
  if (!quran) return;
  const f = $("#file").files[0];
  const audio = f ? f.name : "recitation.mp3";
  const name = audio.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-") || "recitation";
  const out = `voice-runs/${name}`;
  const given = [$("#q-surah").value.trim() ? `--surah ${shq($("#q-surah").value.trim())}` : "", $("#q-ayat").value.trim() ? `--ayat ${shq($("#q-ayat").value.trim())}` : ""].filter(Boolean).join(" ");
  const reciter = $("#q-reciter").value.trim();
  const space = $("#q-space").value;
  const lines = [
    `node local/voice-film.mjs --audio ${shq(audio)} ${given || "--kind quran --stt faster-whisper --model tarteel-ai/whisper-base-ar-quran"} --master ${space} --adab ${$("#q-adab").value} --out ${out}`,
    `node local/quran-media.mjs --run ${out} --detect python3`,
    `node render/quran-render.mjs --run ${out} --audio ${out}/master/${space}.wav --format ${$("#q-format").value}${reciter ? ` --reciter ${shq(reciter)}` : ""}${$("#q-arabic").checked ? "" : " --no-text"}`,
    `node local/quran-review.mjs --run ${out} --status`,
    `node local/quran-review.mjs --run ${out} --approve all --by ${shq("REVIEWER NAME")}`,
    `node local/quran-review.mjs --run ${out} --signoff --by ${shq("REVIEWER NAME")} --qualification ${shq("hafiz / ijazah / teacher")} --contact ${shq("email or phone")}`,
    `node local/quran-review.mjs --run ${out} --ready${reciter ? ` --reciter ${shq(reciter)}` : ""}`,
  ];
  $("#q-commands").textContent = lines.join("\n");
}

init();
