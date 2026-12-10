/** Written by local/youtube-watch.mjs (daily). Gemini watched n films; targets apply from 20 on (hook anatomy: from 10 hook records). Do not edit by hand. */
export const WATCH_MEASURED = Object.freeze({
  "n": 28,
  "updated": "2026-12-10",
  "targets": {
    "shotSeconds": [
      4.1,
      6.8
    ],
    "graphicsShare": [
      0.29,
      0.56
    ],
    "hookBySeconds": 14,
    "revealAt": [
      0.25,
      0.71
    ]
  },
  "summary": {
    "n": 28,
    "lengthMinutes": 31.4,
    "wpm": {
      "p25": 139.8,
      "median": 142,
      "p75": 142.5
    },
    "shotSeconds": {
      "p25": 4.1,
      "median": 4.5,
      "p75": 6.8
    },
    "firstNumberAtSec": 14,
    "firstStakeAtSec": 43.5,
    "graphicsShare": {
      "p25": 0.2875,
      "median": 0.45,
      "p75": 0.5575
    },
    "shares": {
      "archive": 0.08,
      "mapsDiagramsAnimation": 0.45,
      "onScreenText": 0.05,
      "talkingHeads": 0,
      "stock": 0.175
    },
    "chapterGapSeconds": 262,
    "revealGapSeconds": 391,
    "firstRevealAtFraction": 0.25432026143790853,
    "lastRevealAtFraction": 0.7136042697984832
  },
  "hook": {
    "n": 6,
    "targets": {},
    "summary": {
      "n": 6,
      "windows": [
        {
          "id": "w0",
          "from": 0,
          "to": 5,
          "visual": "real-footage",
          "share": 0.5,
          "mix": {
            "real-footage": 0.5,
            "climax-cold-open": 0.33,
            "title-card": 0.17
          }
        },
        {
          "id": "w1",
          "from": 5,
          "to": 15,
          "visual": "climax-cold-open",
          "share": 0.33,
          "mix": {
            "climax-cold-open": 0.33,
            "diagram-animation": 0.17,
            "real-footage": 0.17,
            "stock": 0.17,
            "talking-head": 0.17
          }
        },
        {
          "id": "w2",
          "from": 15,
          "to": 30,
          "visual": "real-footage",
          "share": 0.33,
          "mix": {
            "real-footage": 0.33,
            "stock": 0.33,
            "text-card": 0.33
          }
        },
        {
          "id": "w3",
          "from": 30,
          "to": 60,
          "visual": "stock",
          "share": 0.5,
          "mix": {
            "stock": 0.5,
            "diagram-animation": 0.17,
            "map": 0.17,
            "real-footage": 0.17
          }
        }
      ],
      "coldOpenClimaxShare": 0.5,
      "cutsFirst30": {
        "p25": 3,
        "median": 4.5,
        "p75": 6
      },
      "at": {
        "musicStartsAtSec": {
          "median": 0.5,
          "found": 1
        },
        "firstSfxAtSec": {
          "median": 2,
          "found": 0.33
        },
        "firstMapAtSec": {
          "median": 10,
          "found": 0.5
        },
        "firstRealFootageAtSec": {
          "median": 0,
          "found": 1
        },
        "titlePromisePaidAtSec": {
          "median": 5.5,
          "found": 0.67
        },
        "firstRehookAtSec": {
          "median": 11,
          "found": 0.83
        }
      }
    },
    "best": [
      {
        "videoId": "ZOGf4LTB118",
        "score": 3.58,
        "coldOpenIsClimax": true,
        "cutsFirst30": 3,
        "titlePromisePaidAtSec": 0,
        "firstRehookAtSec": 9,
        "musicStartsAtSec": 1,
        "opens": "The video opens with a shot of a collapsed apartment building.",
        "first60": "An aerial map of the city is shown with a highlighted blue line representing the river."
      },
      {
        "videoId": "SUdHzKRiBX8",
        "score": 3.23,
        "coldOpenIsClimax": true,
        "cutsFirst30": 11,
        "titlePromisePaidAtSec": null,
        "firstRehookAtSec": 11,
        "musicStartsAtSec": 0,
        "opens": "A close-up shot of a burnt and damaged military truck with smoke rising from it.",
        "first60": "Archive footage of tanks, artillery, and soldiers in combat during historical conflicts."
      },
      {
        "videoId": "EhhOin2p5Qs",
        "score": 2.52,
        "coldOpenIsClimax": false,
        "cutsFirst30": 6,
        "titlePromisePaidAtSec": 10,
        "firstRehookAtSec": 10,
        "musicStartsAtSec": 9,
        "opens": "The video starts with a title card displaying the Nebula logo and sponsor message.",
        "first60": "Footage and 3D animations show the capabilities and history of fighter jets like the F-16 and F-4 Phantom."
      },
      {
        "videoId": "1zjcnnx7igc",
        "score": 2.15,
        "coldOpenIsClimax": false,
        "cutsFirst30": 6,
        "titlePromisePaidAtSec": 1,
        "firstRehookAtSec": 50,
        "musicStartsAtSec": 0,
        "opens": "F-117 approaching target over Baghdad through night vision.",
        "first60": "Stealth aircraft maneuvering in the sky and releasing payload."
      },
      {
        "videoId": "7OpM_zKGE4o",
        "score": 1.9,
        "coldOpenIsClimax": false,
        "cutsFirst30": 3,
        "titlePromisePaidAtSec": 15,
        "firstRehookAtSec": 36,
        "musicStartsAtSec": 0,
        "opens": "The camera pans across the globe, revealing North Africa and the Sahara Desert.",
        "first60": "A zoom-in animation calculates the energy output of solar panels scaling up from one square meter to thousands."
      }
    ]
  }
});
