import type { Metadata } from "next";
import Landing from "./src/landing";

export const metadata: Metadata = {
  title: "Zupona AI — Create your own documentary",
  description:
    "Turn your ideas into stunning, cinematic documentaries, researched, sourced and ready to publish. Describe an idea or bring your own voiceover, then shape the length, audience, style and music.",
  alternates: { canonical: "https://ai-x-com.sayedmuntasim3.workers.dev" },
  openGraph: {
    title: "Zupona AI — Create your own documentary",
    description:
      "Turn your ideas into stunning, cinematic documentaries, researched, sourced and ready to publish.",
    images: [{ url: "/og.jpg", width: 1392, height: 752, alt: "Zupona AI" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
};

export default function ZuponaAiLandingPage() {
  return <Landing />;
}
