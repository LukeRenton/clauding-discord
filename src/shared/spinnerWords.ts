/**
 * Vendored copy of Claude Code's "tengu" processing/spinner words — the whimsical gerunds
 * the CLI cycles through while it works (e.g. "Pondering…", "Finagling…", "Spelunking…").
 *
 * Source: https://github.com/levindixon/tengu_spinner_words (known-processing-words.json).
 * Vendored intentionally so the daemon never needs a network call at runtime. Refresh manually
 * if the upstream list grows.
 */
export const SPINNER_WORDS: readonly string[] = [
  "Accomplishing", "Actioning", "Actualizing", "Baking", "Booping", "Brewing", "Calculating",
  "Cerebrating", "Channelling", "Churning", "Clauding", "Coalescing", "Cogitating", "Combobulating",
  "Computing", "Concocting", "Conjuring", "Considering", "Contemplating", "Cooking", "Crafting",
  "Creating", "Crunching", "Deciphering", "Deliberating", "Determining", "Discombobulating",
  "Divining", "Doing", "Effecting", "Elucidating", "Enchanting", "Envisioning", "Finagling",
  "Flibbertigibbeting", "Forging", "Forming", "Frolicking", "Generating", "Germinating", "Hatching",
  "Herding", "Honking", "Hustling", "Ideating", "Imagining", "Incubating", "Inferring", "Jiving",
  "Manifesting", "Marinating", "Meandering", "Moseying", "Mulling", "Mustering", "Musing",
  "Noodling", "Percolating", "Perusing", "Philosophising", "Pontificating", "Pondering",
  "Processing", "Puttering", "Puzzling", "Reticulating", "Ruminating", "Scheming", "Schlepping",
  "Shimmying", "Shucking", "Simmering", "Smooshing", "Spelunking", "Spinning", "Stewing", "Sussing",
  "Synthesizing", "Thinking", "Tinkering", "Transmuting", "Unfurling", "Unravelling", "Vibing",
  "Wandering", "Whirring", "Wibbling", "Wizarding", "Working", "Wrangling",
];

let lastWord: string | undefined;

/**
 * Pick a random spinner word, avoiding an immediate repeat so successive presence updates
 * actually look like they're cycling.
 */
export function pickSpinnerWord(): string {
  if (SPINNER_WORDS.length === 0) return "Working";
  let word: string;
  do {
    word = SPINNER_WORDS[Math.floor(Math.random() * SPINNER_WORDS.length)]!;
  } while (word === lastWord && SPINNER_WORDS.length > 1);
  lastWord = word;
  return word;
}
