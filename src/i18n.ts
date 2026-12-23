/**
 * English and Bangla for the whole site. Every word the site's own screens show
 * comes from here; the choice is remembered on the device.
 *
 * Keys are flat; each holds [English, বাংলা]. `t()` falls back to the key so a
 * missing string is visible, never blank.
 */
import { useCallback, useSyncExternalStore } from "react";

export type Lang = "en" | "bn";
const KEY = "zupona:lang";

type Pair = [string, string];

const S: Record<string, Pair> = {
  // Nav and shell
  "nav.home": ["Home", "হোম"],
  "nav.create": ["Create", "তৈরি"],
  "nav.films": ["My films", "আমার ফিল্ম"],
  "nav.library": ["Library", "লাইব্রেরি"],
  "nav.voice": ["Voice", "ভয়েস"],
  "voice.title": ["Script to voice", "লেখা থেকে ভয়েস"],
  "voice.sub": ["Paste your script, choose a narrator and get the voice as an MP3. Free during the private beta.", "আপনার লেখা পেস্ট করুন, ন্যারেটর বেছে নিন, ভয়েস MP3 হিসেবে পান। প্রাইভেট বিটায় বিনামূল্যে।"],
  "nav.account": ["Account", "অ্যাকাউন্ট"],
  "nav.guide": ["Guide", "গাইড"],
  "nav.menu": ["Main", "মূল মেনু"],
  "nav.sections": ["Sections", "বিভাগ"],
  "nav.footer": ["Footer", "ফুটার"],
  "skip": ["Skip to content", "মূল অংশে যান"],
  "brand.account": ["Account", "অ্যাকাউন্ট"],

  // Home
  "home.studio": ["Studio", "স্টুডিও"],
  "home.how": ["How it works", "যেভাবে কাজ করে"],
  "home.start": ["Start creating", "বানানো শুরু করুন"],
  "home.films": ["My films", "আমার ফিল্ম"],

  // Preview (the card beside the brief sheet)
  "preview.title": ["Your documentary preview", "আপনার ডকুমেন্টারির প্রিভিউ"],
  "preview.films": ["My films", "আমার ফিল্ম"],
  "preview.story": ["Story structure", "গল্পের গঠন"],
  "preview.chapters": ["chapters", "অধ্যায়"],
  "preview.updates": ["Updates as you shape your film.", "আপনি যেভাবে সাজাবেন, প্রিভিউ সেভাবেই বদলাবে।"],

  // Create
  "create.title": ["Create your film", "আপনার ফিল্ম বানান"],
  "create.sub": [
    "Three steps. Close the page any time — the film keeps being made.",
    "তিন ধাপ। পেজ বন্ধ করে দিতে পারেন — ফিল্ম বানানো চলতে থাকবে।",
  ],
  "create.step.idea.1": ["1 · Describe your idea", "১ · আপনার আইডিয়া লিখুন"],
  "create.step.idea.2": ["2 · Length", "২ · দৈর্ঘ্য"],
  "create.step.idea.3": ["Create film", "ফিল্ম বানান"],
  "create.step.voice.1": ["1 · Choose or record your voice", "১ · আপনার কণ্ঠ বেছে নিন বা রেকর্ড করুন"],
  "create.step.voice.2": ["2 · What is it about?", "২ · বিষয়টা কী?"],
  "create.step.voice.3": ["Create film", "ফিল্ম বানান"],
  "create.more": ["More options", "আরও অপশন"],
  "create.more.help": [
    "Idea system, age system, style and music change the finished film. Leave them as they are if unsure.",
    "আইডিয়া সিস্টেম, বয়স, স্টাইল আর মিউজিক শেষ ফিল্মটা বদলায়। নিশ্চিত না হলে এগুলো যেমন আছে তেমনই রাখুন।",
  ],
  "create.foot": [
    "Free during the private beta. Your settings save on this device.",
    "প্রাইভেট বেটায় ফ্রি। আপনার সেটিংস এই ডিভাইসে সেভ থাকে।",
  ],

  // My films
  "films.title": ["My films", "আমার ফিল্ম"],
  "films.sub": [
    "Every film you started, newest first. The one being made shows its progress here.",
    "আপনার শুরু করা সব ফিল্ম, নতুনটা আগে। যেটা তৈরি হচ্ছে তার অগ্রগতি এখানে দেখা যায়।",
  ],
  "films.empty": ["No films yet — make your first one", "এখনো কোনো ফিল্ম নেই — প্রথমটা বানান"],
  "films.emptycta": ["Create a film", "একটা ফিল্ম বানান"],
  "films.key": [
    "Your studio key is not on this device. Add it in Account to see your films.",
    "এই ডিভাইসে আপনার স্টুডিও কী নেই। ফিল্মগুলো দেখতে অ্যাকাউন্টে যোগ করুন।",
  ],
  "films.keycta": ["Open Account", "অ্যাকাউন্ট খুলুন"],
  "films.loading": ["Loading your films…", "আপনার ফিল্ম লোড হচ্ছে…"],
  "films.refresh": ["Refresh", "রিফ্রেশ"],
  "films.idea": ["Idea", "আইডিয়া"],
  "films.voice": ["Voiceover", "ভয়েসওভার"],
  "films.open": ["Open", "খুলুন"],
  "films.watch": ["Watch", "দেখুন"],
  "films.retry": ["Try again", "আবার চেষ্টা"],
  "films.notstarted": ["Not started yet", "এখনো শুরু হয়নি"],
  "films.seeall": ["See all films", "সব ফিল্ম দেখুন"],
  "films.stoppedgroup": ["Stopped ({n})", "থেমে গেছে ({n})"],
  "films.running": ["Making now", "এখন বানানো হচ্ছে"],
  "films.nothing": ["Nothing yet. Your films will wait for you here.", "এখনো কিছু নেই। আপনার ফিল্ম এখানে অপেক্ষা করবে।"],
  "common.details": ["Details", "বিস্তারিত"],
  "pack.title": ["Ready to upload", "আপলোডের জন্য তৈরি"],
  "pack.thumbs": ["Thumbnails (tap to download)", "থাম্বনেইল (ট্যাপ করে ডাউনলোড)"],
  "pack.titles": ["Titles, best first", "শিরোনাম, সেরাটা আগে"],
  "pack.description": ["Description", "বিবরণ"],
  "pack.chapters": ["Chapters", "চ্যাপ্টার"],
  "pack.tags": ["Tags", "ট্যাগ"],
  "pack.pinned": ["Pinned comment", "পিন করা কমেন্ট"],
  "pack.advice": ["Before you upload", "আপলোডের আগে"],
  "pack.captions": ["Subtitles (.srt)", "সাবটাইটেল (.srt)"],
  "pack.shorts": ["Shorts", "শর্টস"],
  "pack.short": ["Short {n}", "শর্ট {n}"],
  "pack.copy": ["Copy", "কপি"],
  "pack.copied": ["Copied", "কপি হয়েছে"],
  "pack.loading": ["Loading the upload kit…", "আপলোড কিট আনা হচ্ছে…"],
  "pack.nokit": ["The upload kit is not here for this film.", "এই ফিল্মের আপলোড কিট নেই।"],
  "pack.missing": ["Missing from this film", "এই ফিল্মে যা বাদ পড়েছে"],
  "pack.complete": ["Everything this film should come with is here.", "ফিল্মের সাথে যা থাকার কথা সব আছে।"],
  "pack.open": ["Upload kit", "আপলোড কিট"],
  "pack.files": ["More files", "আরও ফাইল"],
  "chip.ready": ["Ready", "তৈরি"],
  "chip.draft": ["Draft", "ড্রাফট"],
  "chip.stopped": ["Stopped", "থেমে গেছে"],
  "chip.paused": ["Paused", "থেমে আছে"],
  "chip.making": ["Making", "বানানো হচ্ছে"],
  "chip.waiting": ["Waiting", "অপেক্ষায়"],
  "chip.review": ["In review", "রিভিউয়ে"],
  "chip.surah": ["Needs surah", "সূরা লাগবে"],
  "film.draftdl": ["Download draft", "ড্রাফট ডাউনলোড"],
  "film.draft.line": ["It did not pass the quality check. It is yours to keep.", "কোয়ালিটি যাচাই পাস করেনি। এটা আপনার কাছে রাখতে পারেন।"],
  "why.quota": ["Paused: today's free AI limit is used up. It retries automatically in about {h} h.", "থেমে আছে: আজকের ফ্রি AI লিমিট শেষ। প্রায় {h} ঘণ্টা পর নিজে থেকেই আবার চেষ্টা করবে।"],
  "why.budget": ["Stopped at the budget limit.", "বাজেটের সীমায় থেমে গেছে।"],
  "why.time": ["The film machine took too long. Try again.", "ফিল্ম মেশিন অনেক সময় নিয়েছে। আবার চেষ্টা করুন।"],
  "why.check": ["One quality check did not pass. Try again.", "একটা কোয়ালিটি যাচাই পাস করেনি। আবার চেষ্টা করুন।"],
  "why.pictures": ["Some pictures could not be found. Try again.", "কিছু ছবি পাওয়া যায়নি। আবার চেষ্টা করুন।"],
  "why.net": ["The connection dropped. Try again.", "কানেকশন কেটে গেছে। আবার চেষ্টা করুন।"],
  "why.github": ["Your recording is safe. The studio's GitHub key has expired: the owner puts a new GITHUB_TOKEN in Cloudflare, then presses Try again.", "আপনার রেকর্ডিং নিরাপদ। স্টুডিওর GitHub কী-র মেয়াদ শেষ: মালিক Cloudflare-এ নতুন GITHUB_TOKEN বসাবেন, তারপর “আবার চেষ্টা করুন” চাপবেন।"],
  "why.generic": ["The film stopped. Try again.", "ফিল্মটা থেমে গেছে। আবার চেষ্টা করুন।"],
  "films.today": ["{n} made today", "আজ {n}টি তৈরি"],

  // Steps (the same six for both products)
  "stage.1": ["Uploaded", "আপলোড হয়েছে"],
  "stage.2": ["Listening", "শোনা হচ্ছে"],
  "stage.3": ["Finding pictures", "ছবি খোঁজা হচ্ছে"],
  "stage.4": ["Building the film", "ফিল্ম বানানো হচ্ছে"],
  "stage.5": ["Checking quality", "মান যাচাই হচ্ছে"],
  "stage.6": ["Ready", "তৈরি"],

  // Film page
  "film.title": ["Watch your film being born", "আপনার ফিল্ম জন্ম নিতে দেখুন"],
  "film.back": ["My films", "আমার ফিল্ম"],
  "film.left": ["about {min} min left (estimate)", "আরও প্রায় {min} মিনিট (আন্দাজ)"],
  "film.left.h": ["about {h} h left (estimate)", "আরও প্রায় {h} ঘণ্টা (আন্দাজ)"],
  "film.longer": ["taking longer than usual", "স্বাভাবিকের চেয়ে বেশি সময় লাগছে"],
  "film.wait": ["Waiting to start", "শুরুর অপেক্ষায়"],
  "film.estimating": ["time left not known yet", "কত সময় বাকি তা এখনো জানা যায়নি"],
  "film.almost": ["almost there", "প্রায় শেষ"],
  "film.waiting": ["Waiting for a film machine", "ফিল্ম মেশিনের অপেক্ষায়"],
  "film.play": ["Play", "চালান"],
  "film.pause": ["Pause", "থামান"],
  "film.download": ["Download MP4", "MP4 ডাউনলোড"],
  "film.details": ["details", "বিস্তারিত"],
  "film.stopped": ["This film stopped", "এই ফিল্মটা থেমে গেছে"],
  "film.stale": [
    "No progress for 20 minutes. The machine may be stuck; open the details to see the last message.",
    "২০ মিনিট ধরে কোনো অগ্রগতি নেই। মেশিনটা আটকে থাকতে পারে; শেষ বার্তাটা বিস্তারিততে দেখুন।",
  ],
  "film.tryagain": ["Try again with the same recording", "একই রেকর্ডিং দিয়ে আবার চেষ্টা"],
  "film.trying": ["Starting again…", "আবার শুরু হচ্ছে…"],
  "film.ready": ["Your film is ready", "আপনার ফিল্ম তৈরি"],
  "film.pictures": ["Pictures chosen so far", "এখন পর্যন্ত বাছা ছবি"],
  "film.words": ["Your words, written down", "আপনার কথাগুলো লিখে রাখা হয়েছে"],
  "film.checks": ["Checks", "যাচাই"],
  "film.quality": ["Quality", "মান"],
  "film.missing": ["We could not find this film. It may have been removed.", "এই ফিল্মটা পাওয়া গেল না। হয়তো মুছে ফেলা হয়েছে।"],
  "film.filmnotready": ["The film is not ready to play yet.", "ফিল্মটা এখনো চালানোর মতো তৈরি নয়।"],
  "film.product": ["Product", "প্রোডাক্ট"],
  "film.started": ["Started", "শুরু"],
  "film.edit": ["Edit this film", "এই ফিল্ম এডিট করুন"],
  "film.edithelp": [
    "Swap a shot or use your own picture in the advanced studio.",
    "অ্যাডভান্সড স্টুডিওতে একটা শট বদলান বা নিজের ছবি ব্যবহার করুন।",
  ],
  "film.openstudio": ["Open in the studio", "স্টুডিওতে খুলুন"],

  // Library
  "library.title": ["Library", "লাইব্রেরি"],
  "library.sub": [
    "One search reaches every open archive at once. Only pictures cleared for commercial films come back.",
    "একটা সার্চেই সব ওপেন আর্কাইভে খোঁজা হয়। শুধু বাণিজ্যিক ব্যবহারে অনুমোদিত ছবি আসে।",
  ],
  "library.archives": ["28 open archives", "২৮টি ওপেন আর্কাইভ"],
  "library.archives.help": ["Tap to see every archive and its licence", "সব আর্কাইভ আর লাইসেন্স দেখতে চাপুন"],

  // Account
  "account.title": ["Account", "অ্যাকাউন্ট"],
  "account.sub": ["Your key, your language, your theme — all kept on this device.", "আপনার কী, ভাষা আর থিম — সব এই ডিভাইসে থাকে।"],
  "account.key": ["Studio key", "স্টুডিও কী"],
  "account.key.what": [
    "Your private key that lets this phone start films.",
    "আপনার নিজের গোপন কী, যা দিয়ে এই ফোন থেকে ফিল্ম শুরু করা যায়।",
  ],
  "account.key.on": ["Connected", "যুক্ত আছে"],
  "account.key.off": ["Not set", "সেট করা নেই"],
  "account.key.paste": ["Paste your key", "আপনার কী পেস্ট করুন"],
  "account.key.save": ["Save key", "কী সেভ করুন"],
  "account.key.remove": ["Remove", "মুছে ফেলুন"],
  "account.key.saved": ["Key saved on this device.", "কী এই ডিভাইসে সেভ হয়েছে।"],
  "account.key.removed": ["Key removed from this device.", "কী এই ডিভাইস থেকে মুছে ফেলা হয়েছে।"],
  "account.key.never": ["The saved key is never shown in full.", "সেভ করা কী কখনো পুরোটা দেখানো হয় না।"],
  "account.key.empty": ["Paste the key first.", "আগে কী পেস্ট করুন।"],
  "account.key.wrong": ["That key was not accepted.", "কীটা গ্রহণ করা হলো না।"],
  "account.lang": ["Language", "ভাষা"],
  "account.lang.help": ["The whole site switches, and the choice is remembered.", "পুরো সাইট বদলে যায়, আর পছন্দটা মনে থাকে।"],
  "account.theme": ["Theme", "থিম"],
  "account.light": ["Light", "লাইট"],
  "account.dark": ["Dark", "ডার্ক"],
  "account.today": ["Today", "আজ"],
  "account.today.films": ["Films made today", "আজ তৈরি ফিল্ম"],
  "account.today.running": ["Films running", "চলছে এমন ফিল্ম"],
  "account.today.brain": ["Free brain", "ফ্রি ব্রেইন"],
  "account.today.on": ["Connected", "যুক্ত"],
  "account.today.off": ["Not connected", "যুক্ত নয়"],
  "account.help": ["Help", "সহায়তা"],
  "account.guide": ["Open the guide", "গাইড খুলুন"],
  "account.site": ["zupona.com", "zupona.com"],

  // Guide
  "guide.title": ["How it works", "যেভাবে কাজ করে"],
  "guide.sub": ["From one sentence to a finished film — and what to do when something stops.", "একটা বাক্য থেকে তৈরি ফিল্ম — আর কিছু থেমে গেলে কী করবেন।"],
  "guide.faq": ["Questions in plain words", "সহজ কথায় প্রশ্নোত্তর"],
  "faq.1.q": ["How long does a film take?", "একটা ফিল্ম বানাতে কত সময় লাগে?"],
  "faq.1.a": [
    "A short film takes about 20–40 minutes; a 40-minute voice can take two to three hours. The film page shows the real stage and an estimate from its own progress.",
    "ছোট ফিল্মে ২০–৪০ মিনিট; ৪০ মিনিটের কণ্ঠে দুই থেকে তিন ঘণ্টা লাগতে পারে। ফিল্ম পেজে আসল ধাপ আর নিজের অগ্রগতি থেকে হিসাব করা সময় দেখানো হয়।",
  ],
  "faq.2.q": ["What do I do when a film stops?", "ফিল্ম থেমে গেলে কী করব?"],
  "faq.2.a": [
    "Open the film: one plain sentence says why. Press “Try again” — the same recording is used, nothing is uploaded twice. Details opens the machine's own log.",
    "ফিল্মটা খুলুন: এক বাক্যে কারণ লেখা থাকে। “আবার চেষ্টা” চাপুন — একই রেকর্ডিং ব্যবহার হয়, আবার আপলোড করতে হয় না। বিস্তারিততে মেশিনের নিজের লগ দেখা যায়।",
  ],
  "faq.3.q": ["Where are my films?", "আমার ফিল্মগুলো কোথায়?"],
  "faq.3.a": [
    "In “My films”, newest first, on this device and in your studio. Add your studio key once in Account and the list comes back on any phone.",
    "“আমার ফিল্ম”-এ, নতুনটা আগে — এই ডিভাইসে আর আপনার স্টুডিওতে। অ্যাকাউন্টে একবার স্টুডিও কী দিলে যেকোনো ফোনে লিস্ট ফিরে আসে।",
  ],
  "faq.4.q": ["What does the quality score mean?", "কোয়ালিটি স্কোর মানে কী?"],
  "faq.4.a": [
    "A critic watches the finished film and scores it out of 10, with its three biggest notes. A film below the gate is kept as a draft you can still download.",
    "একটা ক্রিটিক তৈরি ফিল্ম দেখে ১০-এ স্কোর দেয়, সাথে তিনটি বড় মন্তব্য। গেটের নিচে থাকা ফিল্ম ড্রাফট হিসেবে রাখা হয়, ডাউনলোড করা যায়।",
  ],
  "faq.5.q": ["What is the studio key?", "স্টুডিও কী কী?"],
  "faq.5.a": [
    "Your private key. It lets this device start films and read your film list. Paste it once in Account; it is saved only on this device and never shown in full.",
    "আপনার গোপন কী। এটা দিয়ে এই ডিভাইস ফিল্ম শুরু করতে আর ফিল্মের লিস্ট পড়তে পারে। অ্যাকাউন্টে একবার পেস্ট করুন; শুধু এই ডিভাইসে থাকে, পুরোটা কখনো দেখানো হয় না।",
  ],
  "faq.6.q": ["What does each Create option do?", "Create-এর প্রতিটি অপশন কী করে?"],
  "faq.6.a": [
    "Idea system sets the subject area, age system the audience, style the look and pacing, music the score. All four are read by the film run; length sets how long the narration is.",
    "আইডিয়া সিস্টেম বিষয় ঠিক করে, বয়স দর্শক, স্টাইল দেখতে কেমন হবে, মিউজিক স্কোর। চারটাই ফিল্ম বানানোর সময় পড়া হয়; দৈর্ঘ্য ঠিক করে কতক্ষণ narration হবে।",
  ],
  "faq.7.q": ["Why is a film a “draft”?", "ফিল্ম “ড্রাফট” কেন হয়?"],
  "faq.7.a": [
    "It finished but did not pass the quality gate after the automatic fixes. It is downloadable and marked, never presented as finished.",
    "ফিল্ম তৈরি হয়েছে কিন্তু অটো ঠিক করার পরও কোয়ালিটি গেট পাস করেনি। এটা ডাউনলোড করা যায়, ড্রাফট হিসেবে চিহ্নিত থাকে — তৈরি বলে দেখানো হয় না।",
  ],

  // 404
  "404.title": ["This page does not exist", "এই পেজটা নেই"],
  "404.body": ["The link may be old. The five places are Home, Create, My films, Voice and Account.", "লিংকটা পুরোনো হতে পারে। পাঁচটি জায়গা: হোম, তৈরি, আমার ফিল্ম, ভয়েস আর অ্যাকাউন্ট।"],
  "404.home": ["Go home", "হোমে যান"],

  // Text → Voice (landing page, third mode)
  "tts.tab": ["Text → Voice", "লেখা → ভয়েস"],
  "tts.script": ["Your script", "আপনার লেখা"],
  "tts.placeholder": ["Paste or type the script you want to hear. Plain text, any length up to 6,000 words.", "যে লেখাটি শুনতে চান সেটি পেস্ট করুন বা টাইপ করুন। সাধারণ লেখা, সর্বোচ্চ ৬,০০০ শব্দ।"],
  "tts.words": ["words", "শব্দ"],
  "tts.about": ["about {m} min", "প্রায় {m} মিনিট"],
  "tts.lessThanMinute": ["under a minute", "এক মিনিটের কম"],
  "tts.voice": ["Choose a voice", "ভয়েস বেছে নিন"],
  "tts.female": ["Female", "মহিলা"],
  "tts.male": ["Male", "পুরুষ"],
  "tts.femaleHint": ["Warm, clear, calm", "উষ্ণ, স্পষ্ট, শান্ত"],
  "tts.maleHint": ["Low, steady, documentary", "গম্ভীর, স্থির, ডকুমেন্টারি"],
  "tts.top": ["Top {n}", "টপ {n}"],
  "tts.rankTip": ["Library position {n}; legacy measured ranking", "লাইব্রেরিতে অবস্থান {n}; পুরোনো পরীক্ষার র‍্যাঙ্ক"],
  "tts.recommendedTip": ["Recommended all-rounder; tested on a separate set of samples", "সুপারিশকৃত অলরাউন্ডার; আলাদা নমুনায় পরীক্ষা করা হয়েছে"],
  "tts.rankNote": ["Top 1 is the default Kokoro all-rounder. Other Kokoro voices retain their previous order. Phonon is a separate voice engine; its voices have no comparable rank or quality score.", "টপ ১ ডিফল্ট Kokoro অলরাউন্ডার। বাকি Kokoro কণ্ঠের আগের ক্রম অপরিবর্তিত। Phonon আলাদা ভয়েস ইঞ্জিন; এর কণ্ঠগুলোর তুলনাযোগ্য র‍্যাঙ্ক বা মানের স্কোর নেই।"],
  "tts.phononBadge": ["Phonon · documentary", "Phonon · ডকুমেন্টারি"],
  "tts.phononTip": ["Alternative voice engine for English Text → Voice; not a Kokoro ranking", "ইংরেজি টেক্সট থেকে ভয়েসের আলাদা ইঞ্জিন; Kokoro র‍্যাঙ্ক নয়"],
  "tts.phononHint": ["This Phonon voice uses a fixed documentary delivery and its own voice identity. Kokoro delivery styles do not apply.", "এই Phonon কণ্ঠের নিজস্ব স্বর এবং নির্দিষ্ট ডকুমেন্টারি বলার ধরন আছে। Kokoro বলার ধরন এখানে প্রযোজ্য নয়।"],
  "tts.style": ["Delivery style", "বলার ধরন"],
  "tts.style.conversation": ["Conversation", "কথোপকথন"],
  "tts.style.explain": ["Education and explanation", "শিক্ষা ও ব্যাখ্যা"],
  "tts.style.news": ["News", "সংবাদ"],
  "tts.style.story": ["Storytelling", "গল্প বলা"],
  "tts.style.promotion": ["Warm promotion", "আন্তরিক প্রচার"],
  "tts.styleHint": ["The voice stays the same; choose how it reads. The preview uses Conversation.", "কণ্ঠ একই থাকবে; বলার ধরন বেছে নিন। প্রিভিউতে কথোপকথন ধরনটি ব্যবহৃত হয়েছে।"],
  "tts.preview": ["Preview", "শুনে দেখুন"],
  "tts.previewStop": ["Stop preview", "প্রিভিউ থামান"],
  "tts.noText": ["Paste the text you want to hear first.", "আগে যে লেখাটি শুনতে চান সেটি পেস্ট করুন।"],
  "tts.tooLong": ["That text has {n} words; one voice takes up to {max}. Split it into parts.", "লেখাটিতে {n}টি শব্দ; একবারে সর্বোচ্চ {max}টি নেওয়া হয়। অংশে ভাগ করুন।"],
  "tts.make": ["Make voice", "ভয়েস বানাও"],
  "tts.free": ["Free during the private beta.", "প্রাইভেট বিটায় বিনামূল্যে।"],
  "tts.working": ["Making your voice", "আপনার ভয়েস বানানো হচ্ছে"],
  "tts.workingFor": ["Working for {t}.", "{t} ধরে কাজ চলছে।"],
  "tts.usually": ["Usually {range}. You can leave this page open; it picks up where it was.", "সাধারণত {range} লাগে। পেজটি খোলা রাখতে পারেন; ফিরে এলে আগের জায়গা থেকে চলবে।"],
  "tts.ready": ["Your voice is ready", "আপনার ভয়েস তৈরি"],
  "tts.download": ["Download MP3", "MP3 নামান"],
  "tts.film": ["Make the film from this voice", "এই ভয়েস থেকে ফিল্ম বানাও"],
  "tts.again": ["Make another", "আরেকটি বানাও"],
  "tts.tryAgain": ["Try again", "আবার চেষ্টা করুন"],
  "tts.stopped": ["The voice could not be made", "ভয়েস বানানো যায়নি"],
  "tts.offline": ["Could not reach the studio. Check your connection and try again.", "স্টুডিওতে পৌঁছানো যায়নি। কানেকশন দেখে আবার চেষ্টা করুন।"],
  "tts.player": ["Your generated voice", "আপনার তৈরি ভয়েস"],

  // Shared
  "common.copy": ["Copy", "কপি"],
  "common.copied": ["Copied", "কপি হয়েছে"],
  "common.close": ["Close", "বন্ধ"],
  "common.retry": ["Refresh", "রিফ্রেশ"],
  "common.offline": ["No connection. Check your internet and try again.", "ইন্টারনেট নেই। কানেকশন দেখে আবার চেষ্টা করুন।"],
};

let lang: Lang = "en";
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang) {
  lang = next;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    /* private mode: the choice lasts this visit */
  }
  if (typeof document !== "undefined") document.documentElement.lang = next === "bn" ? "bn" : "en";
  listeners.forEach((f) => f());
}

/** Read the saved choice once, after hydration. */
export function readLang() {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "bn" || saved === "en") setLang(saved);
  } catch {
    /* ignore */
  }
}

function subscribe(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => "en" as Lang);
}

export function t(key: string, l: Lang = lang): string {
  const pair = S[key];
  if (!pair) return key;
  return l === "bn" ? pair[1] : pair[0];
}

/** A string with {placeholders} filled in. */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all));
}

export function useT() {
  const l = useLang();
  // Stable between renders: screens use it in effect dependencies (a new function each render looped them).
  return useCallback((key: string) => t(key, l), [l]);
}
