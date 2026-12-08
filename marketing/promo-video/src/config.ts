/**
 * EDIT ME: everything you'd normally want to change lives in this file.
 * Text, web address, music, voiceover and captions. Scene lengths are in `timing.ts`.
 */
export const config = {
  brand: "StalkMoney",
  tagline: "All your money. One clear view.",
  url: "stalkmoney.app",            // shown in the browser bar and the final call to action
  cta: "Join the free beta",
  ctaSub: "Free while in beta · No card needed",

  /** Background music: original track made by tools/make_sound.py. Use your own MP3, or null for none. */
  music: "audio/music.mp3" as string | null,
  musicVolume: 0.55,               // between voice lines
  duckTo: 0.3,                     // music level while the voice speaks (0.3 × musicVolume): voice ~11 dB clearer

  /** The 2-minute story (StalkMoneyStory). Each audio file plays only once it exists in public/. */
  story: {
    music: "audio/story-music.mp3" as string | null,         // python tools/make_sound.py --story
    voiceover: "audio/story-voiceover.wav" as string | null, // python tools/make_voiceover.py ~/kokoro --plan voiceover/story.json
    captions: "story-captions.json" as string | null,        // written by the same command
    captionsOn: true,                                        // word-by-word captions (great for muted autoplay on social)
    musicVolume: 0.5,                                        // the story track is loud and bright; it still ducks under the voice
    motionBlur: false,                                       // true = cinematic motion blur (about 6× slower render; use for the final export)
  },

  /** Whooshes, pops, typing, riser, final hit (src/sfx.ts). */
  soundEffects: true,
  sfxVolume: 1.3,

  /** Voiceover: record voiceover/script.md (or use free TTS), save as public/audio/voiceover.mp3. */
  voiceover: "audio/voiceover.wav" as string | null, // AI voice made by tools/make_voiceover.py; null = no voice
  voiceVolume: 1.35,

  /** Captions: made from the voiceover with WhisperX (see tools/README). e.g. "captions.json". */
  captions: "captions.json" as string | null,      // null = no captions
};

/** Words wrapped in *stars* are highlighted in the accent gradient. */
export const copy = {
  problem: {
    chips: ["Bank app", "Spreadsheet", "Receipts", "Subscriptions", "Split bills", "Investments", "Budgets", "Statements"],
    line1: "Your money lives in *too many places.*",
    line2: "StalkMoney brings it *together.*",
  },
  overview: {
    title: "Every balance. *One dashboard.*",
    callouts: ["Accounts, income and spending together", "Spending trend at a glance", "Insights from your own records"],
  },
  banking: {
    title: "Connect your bank. *It does the rest.*",
    pills: ["Transactions arrive automatically", "Refunds lower your spending", "Transfers never double-counted", "Pending charges wait until posted"],
  },
  planning: {
    title: "Budgets and goals that *keep you on track.*",
    labels: ["Analytics", "Budgets", "Goals"],
  },
  subscriptions: {
    title: "Find *every subscription* you pay for.",
    stat: 353.64,
    statLabel: "a year, spotted automatically",
  },
  gsuite: {
    title: "Receipts, reimbursements, investments. *All in one place.*",
    labels: ["Smart Receipts", "Reimbursements", "Investments", "Transactions"],
  },
  gai: {
    title: "Ask *G* about your money.",
    question: "How much did I spend on groceries this month?",
    answer: "You spent $228.85 on groceries in November, 62% of your spending. That's your top category.",
  },
  themes: {
    title: "Make it *yours.*",
    names: ["Midnight Blue", "Carbon Signal", "Cobalt Pop", "Midnight Light"],
  },
  phone: { title: "On your laptop. *And your phone.*" },
  security: {
    title: "Private *by design.*",
    points: ["Only you can see your data", "Export or delete it anytime", "Secure sign-in with two-step verification"],
  },
};
