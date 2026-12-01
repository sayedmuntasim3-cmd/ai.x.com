# মালিকের জন্য ফ্রি কীগুলো (বাংলা)

এই পৃষ্ঠায় বলা হচ্ছে: কোন ফ্রি এআই কীগুলো যোগ করার মানে, কোথায় সাইন-আপ করতে হবে, আর কোথায় পেস্ট করতে হবে (Cloudflare Workers-এর সিক্রেট ও GitHub Actions-এর সিক্রেট)।

ফ্রি ব্রেন পুল (`worker/brain-pool.mjs`) তে এখন এই ফ্রি প্রোভাইডারগুলো আছে — প্রতিটি শুধু যখন এর কী/ env থাকে:

- **Groq** — `GROQ_API_KEY` (ওয়ার্কারে আগে থেকেই সেটআপ করা আছে)
- **Gemini** — `GEMINI_API_KEY` (Google AI Studio, ফ্রি টিয়ার)
- **Cloudflare Workers AI** — `ai` বাইন্ডিং (অথবা অ্যাকাউন্ট টোকেন + আইডি)
- **Cerebras** — `CEREBRAS_API_KEY` (৫ ডলারের এক-সময়ের ট্রায়াল, নিয়মিত ফ্রি নয়)
- **Mistral** — `MISTRAL_API_KEY` (মাঝে মাঝে ফ্রি এপিআই পাওয়া যায়, নিশ্চিত নয়)
- **OpenRouter :free** — `OPENROUTER_API_KEY`, শুধু :free মডেল আইডি ব্যবহার করতে হবে
- **SambaNova** — `SAMBANOVA_API_KEY` (ফ্রি টিয়ার: ২০ RPM, ২০ রিকোয়েস্ট/দিন, ২০০,০০০ টোকেন/দিন প্রতি মডেল)

প্রতিটি প্রোভাইডারের ফ্রি লিমিট আছে (পুলের `PROVIDERS`-এ দিন ও সীমা লেখা আছে)। গিটহাব মডেল্স ৩০ জুলাই ২০২৬-এ রিটায়ার হয়েছে, তাই পুলে নেই।

যেগুলো নতুন যোগ করার মানে তা নিচে আছে। যেগুলো আগে থেকেই আছে (Groq, Gemini) সেগুলো নিয়ে নতুন করে লেখা হচ্ছে না — শুধু কোথায় পাবেন তা এখানে:

## ০. যে দুটি কী এখন সত্যিই কাজ করে — Groq ও Gemini

এই দুটোই ফ্রি, আর এই রিপোজিটরিতে দুটোর কী আগে থেকেই আছে। ফিল্ম বানাতে গেলে আসলে এই দুটোই লাগে।

- **Groq** — `GROQ_API_KEY`
  - কোথায় পাবেন: https://console.groq.com/keys (সাইন আপ করার পর “Create API Key”)।
  - ফ্রি সীমা (২৮ নভেম্বর ২০২৬-এ আসল রিকোয়েস্টের হেডার থেকে যাচাই করা): দিনে ১,০০০ রিকোয়েস্ট, মিনিটে ৮,০০০ টোকেন, আর একটি রিকোয়েস্টে সর্বোচ্চ ৭,২০০ টোকেন। দিনের টোকেন বাজেট শেষ হলে পুল নিজেই বলে “the free day of every model is used up”।
- **Gemini** — `GEMINI_API_KEY`
  - কোথায় পাবেন: https://aistudio.google.com/apikey (“Create API key”)।
  - ফ্রি সীমা: প্রতিদিনের রিকোয়েস্ট সংখ্যা (মডেল ধরে)। শেষ হলে উত্তর আসে “GenerateRequestsPerDayPerProjectPerModel-FreeTier” — তখন পরদিন প্যাসিফিক মধ্যরাত পর্যন্ত অপেক্ষা করতে হয়।
- **Cloudflare Workers AI** — কী নয়, বাইন্ডিং (`ai`: `{ "binding": "AI" }`)। আলাদা কী লাগে না; Workers AI চালু থাকা অ্যাকাউন্টে ডিপ্লয় করলেই হয়।

---

## ১. Cerebras (`CEREBRAS_API_KEY`) — যোগ করার মানে নয় (৫ ডলারের ট্রায়াল)

Cerebras আসলে স্থায়ী ফ্রি টিয়ার নয় — ৫ ডলারের এক-সময়ের ট্রায়াল। ৩০ দিন পরে শেষ। তাই এটি যোগ করার মানে হলো ৫ ডলার খরচ করা, আর তারপর ৩০ দিন পর শেষ। দীর্ঘমেয়াদী ফ্রি সমাধান নয়।

যদি তাই করতে চান:

1. সাইন আপ: https://inference-docs.cerebras.ai/support/rate-limits (অথবা Cerebras-এর ওয়েবসাইট)
2. কী পেলেই `npx wrangler secret put CEREBRAS_API_KEY` চালান (Cloudflare Dashboard > Workers > ai-x-com > Settings > Variables and Secrets > Add > Secret).
3. ট্রায়াল শেষ হলে কী মুছে ফেলুন: `npx wrangler secret delete CEREBRAS_API_KEY`।

মুল বার্তা: এটি নিয়মিত ফ্রি নয়, তাই স্বাভাবিক অবস্থায় যোগ করার প্রয়োজন নেই। পুলে থাকলেই প্রয়োজন হলে ব্যবহার হয় (কী থাকলে)।

---

## ২. Mistral (`MISTRAL_API_KEY`) — অনিশ্চিত, যোগ করার আগে পরীক্ষা করুন

মানগুলো বলে: Mistral-এর ফ্রি মোডে এপিআই অ্যাক্সেস না থাকলেও বিলিং অ্যাক্টিভেট করতে হয়। বর্তমান ডকুমেন্ট অনুযায়ী ফ্রি এপিআই অ্যাক্সেস নিশ্চিত নয়। তাই যোগ করার আগে প্রথমে দেখুন কী প্রকৃতপরে কাজ করে।

যদি করতে চান:

1. সাইন আপ/বিলিং দেখুন: https://docs.mistral.ai/admin/billing-usage/usage-limits এবং https://help.mistral.ai
2. কী পেলে `npx wrangler secret put MISTRAL_API_KEY` চালান।
3. প্রথম ব্যবহারে দেখুন প্রকৃতপরে কাজ করে কিনা। না হলে মুছে ফেলুন: `npx wrangler secret delete MISTRAL_API_KEY`।

মুল বার্তা: এটি এখনো নিশ্চিত নয়, তাই যোগ করলে প্রথম ব্যবহার পর্যবেক্ষণ করুন।

---

## ৩. OpenRouter `:free` (`OPENROUTER_API_KEY`) — যোগ করার মানে আছে

OpenRouter-এ `:free` ওয়ার্ড দিয়ে শেষ হওয়া মডেল আইডি ব্যবহার করলে এটি $0/টোকেন। সীমা: ২০ রিকোয়েস্ট/মিনিট, ৫০ রিকোয়েস্ট/দিন (:free শেষ), আর যদি ১০ ডলারের বেশি ক্রেডিট যোগ করেন তবে ১,০০০/দিন। তাই এটি একটি সহজ ফ্রি অপশন।

যেভাবে যোগ করবেন:

1. সাইন আপ: https://openrouter.ai (অথবা OpenRouter-এর ডক: https://openrouter.ai/docs/api_reference/limits ও https://openrouter.ai/pricing)
2. কী পেলে `npx wrangler secret put OPENROUTER_API_KEY` চালান (Cloudflare Workers সিক্রেট)।
3. **গুরুত্বপূর্ণ:** পুল শুধু `:free` মডেল আইডিগুলো ব্যবহার করবে (যেগুলোর শেষে `:free` আছে)। `:free` না হলে সাধারণ মডেল ব্যবহার হবে, যা ফ্রি নয়। তাই কী যোগ করার সময় মনে রাখবেন যে `:free` মডেল আইডি ব্যবহার করতে হবে।

মুল বার্তা: OpenRouter `:free` একটি ভালো ফ্রি অপশন, কিন্তু শুধু `:free` মডেল আইডি ব্যবহার করলেই ফ্রি হবে।

---

## ৪. মিডিয়া কীগুলো (DVIDS, Pexels) — ইতিমধ্যে আছে, ডক আপডেট করা হয়েছে

এগুলো এআই লেখার কী নয়, মিডিয়া/ফুটেজের কী। এগুলো ইতিমধ্যে� `CONNECT.md`-এ আলোচনা করা আছে। তাই এখানে শুধু রেফারেন্স হিসেবে রাখা হলো:

- **DVIDS** (`DVIDS_API_KEY`): মিলিটারি/সরকারি ফুটেজের জন্য। যোগ করতে চাইলে DVIDS-এ সাইন আপ করুন, কী পেলে `npx wrangler secret put DVIDS_API_KEY` চালান।
- **Pexels** (`PEXELS_API_KEY`): ফ্রি স্টক ফুটেজের জন্য। https://www.pexels.com/api/ থেকে কী নিন, তারপর `npx wrangler secret put PEXELS_API_KEY` চালান (সীমা: প্রতি ঘণ্টায় ২০০ সার্চ)। Pixabay-এর (`PIXABAY_API_KEY`) সাথে একসাথে ব্যবহার করা যায়; দুটোই ফ্রি।

মুল বার্তা: এগুলো ইতিমধ্যে `CONNECT.md`-তে আছে, তাই এখানে শুধু রেফারেন্স হিসেবে রাখা হয়েছে।

---

## ৫. কোথায় পেস্ট করতে হবে — দ্রুত রেফারেন্স

কীগুলো যোগ করার জন্য এই দুটি জায়গায় পেস্ট করতে হয়:

1. **Cloudflare Workers সিক্রেট** (প্রধানত এই প্রজেক্টের জন্য):
   - কমান্ড: `npx wrangler secret put KEY_NAME`
   - যেখানে: Cloudflare Dashboard > Workers and Pages > ai-x-com > Settings > Variables and Secrets > Add > Secret (Type: Secret, Value: আপনার কী)
   - বা কমান্ডলাইন থেকে `npx wrangler secret put KEY_NAME` চালিয়ে ইন্টারেক্টিভভাবে পেস্ট করুন।

2. **GitHub Actions সিক্রেট** (যদি রিন্ডার গিটহাবে চালান):
   - GitHub > Settings > Secrets and variables > Actions > New repository secret
   - নাম: KEY_NAME (যেমন `CEREBRAS_API_KEY`), Value: আপনার কী।

একটি কী যদি শুধুমাত্র Cloudflare Workers-এর জন্য হয়, তবে Cloudflare-তে পেস্ট করুন। যদি গিটহাব রিন্ডারের জন্যও দরকার হয়, তবে উভয়েতেই পেস্ট করুন।

---

## ৬. পরীক্ষা করার পদ্ধতি

কী যোগ করার পর:

1. `npm test` চালান — সব টেস্ট পাস করতে হবে (ffmpeg না থাকায় `release-gate` টেস্টটি ফেল হতে পারে, এটি সাধারণ)।
2. `npx wrangler deploy` বা `npm run deploy` দিয়ে ডিপ্লয় করুন।
3. `GET /api/health` দিয়ে দেখুন কোন প্রোভাইডারগুলো অন আছে (যেমন: `"providers": ["groq", "gemini", "openrouter"]` — যদি OpenRouter কী থাকে)।
4. প্রথম ব্যবহারে প্রকৃতপরে কাজ করে কিনা দেখুন — কোনো কী যদি কাজ না করে, তবে বাদ দিন।

---

## ৭. সামারি

| কী | ফ্রি কিনা | যোগ করার মানে | কোথায় সাইন-আপ |
|---|---|---|---|
| Cerebras | না (৫ ডলার ট্রায়াল) | না (দীর্ঘমেয়াদী নয়) | Cerebras ওয়েবসাইট |
| Mistral | অনিশ্চিত | প্রথমে পরীক্ষা করুন | Mistral ডক/বিলিং |
| OpenRouter :free | হ্যাঁ | হ্যাঁ (শুধু :free মডেল আইডি ব্যবহার করুন) | OpenRouter |
| DVIDS, Pexels | হ্যাঁ (মিডিয়া) | ইতিমধ্যে `CONNECT.md`-তে আছে | DVIDS / Pexels |

সবচেয়ে ভালো নতুন ফ্রি অপশন: **OpenRouter `:free`** (শুধু `:free` মডেল আইডি ব্যবহার করলে)। Cerebras ও Mistral বর্তমানে নিয়মিত ফ্রি নয়/অনিশ্চিত, তাই যোগ করার আগে সাবধান।
