/**
 * The site's own pages. One route per screen, in the URL hash so a link can be
 * shared and the phone's back button works:
 *
 *   #/            Home
 *   #/create      Create (Idea | Voiceover)
 *   #/films       My films
 *   #/film/:id    one film: watch it being born, or watch it
 *   #/library     Library (the open archives)
 *   #/account     Account (key, language, theme, today)
 *   #/guide       Guide (how it works + questions)
 *   #/tools       Tools (script check, topic radar, YouTube, daily report; once only in /studio/)
 */
import { useEffect, useState } from "react";

export type Screen = "home" | "create" | "films" | "film" | "library" | "account" | "guide" | "tools" | "notfound";
export type Route = { screen: Screen; id?: string };

export const href = {
  home: "#/",
  create: "#/create",
  films: "#/films",
  film: (id: string) => `#/film/${encodeURIComponent(id)}`,
  library: "#/library",
  account: "#/account",
  guide: "#/guide",
  tools: "#/tools",
};

export function parseRoute(hash?: string): Route {
  const raw = (hash ?? (typeof window === "undefined" ? "" : window.location.hash)).replace(/^#/, "");
  const path = raw.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!path) return { screen: "home" };
  const parts = path.split("/");
  const head = parts[0].toLowerCase();
  const rest = parts.slice(1);
  switch (head) {
    case "create":
      return { screen: "create" };
    case "films":
      return { screen: "films" };
    case "film":
      return rest[0] ? { screen: "film", id: decodeURIComponent(rest[0]) } : { screen: "films" };
    case "library":
      return { screen: "library" };
    case "account":
      return { screen: "account" };
    case "guide":
      return { screen: "guide" };
    case "tools":
      return { screen: "tools" };
    default:
      return { screen: "notfound" };
  }
}

/**
 * The current screen. It starts on Home so the first client render matches the
 * server-rendered page, then follows the hash (and the back button).
 */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>({ screen: "home" });
  useEffect(() => {
    const sync = () => setRoute(parseRoute());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [route.screen, route.id]);
  return route;
}

/** Where each screen sits in the five places (used by the two navs). */
export const NAV_SCREENS: Screen[] = ["home", "create", "films", "library", "account"];
