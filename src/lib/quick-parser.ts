import { wearLogEditSchema, type Fragrance, type WearLogEdit } from "./schemas";

type Bottle = Pick<Fragrance, "id" | "brand" | "name" | "concentration">;
type Draft = Partial<Omit<WearLogEdit, "wornAt" | "notes">>;

export type QuickLog = {
  draft: Draft;
  candidates: string[];
  errors: string[];
};

function words(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Check a complete bottle name before interpreting words such as "Cool" or
// "Rain" as weather. Only the text outside that name can supply these tags.
function readTags(text: string) {
  const tags: Draft = {};
  const rest = text
    .replace(/\b(hot (?:and )?dry|hot (?:and )?humid|humid|hot|dry|warm|mild|cool|cold|rainy?|raining)\b/g, (word) => {
      if (word.includes("dry")) tags.weather = "hot_dry";
      else if (word.startsWith("rain")) tags.weather = "rainy";
      else if (word === "warm" || word === "mild" || word === "cool" || word === "cold") tags.weather = word;
      else tags.weather = "hot_humid";
      return " ";
    })
    .replace(/\b(night out|casual|office|work|date|formal|gym)\b/g, (word) => {
      if (word === "night out") tags.occasion = "night_out";
      else if (word === "work") tags.occasion = "office";
      else if (word === "casual" || word === "date" || word === "formal" || word === "gym") tags.occasion = word;
      return word === "night out" ? "night" : " ";
    })
    .replace(/\b(sotd|sotn|morning|day|afternoon|tonight|night|evening)\b/g, (word) => {
      tags.period = ["sotd", "morning", "day", "afternoon"].includes(word) ? "SOTD" : "SOTN";
      return " ";
    })
    .replace(/\b(i|wore|wearing|wear|of|for|at|to|with|on|in|by|the|a|it|this|today|lasted|weather|and)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  return { tags, rest };
}

function matchBottles(text: string, bottles: readonly Bottle[]) {
  const input = ` ${text} `;
  const fallback = readTags(text);
  const partial: string[] = [];
  const exact: string[] = [];
  let longest = 0;
  let tags = fallback.tags;

  for (const bottle of bottles) {
    const name = words(bottle.name);
    const brand = words(bottle.brand);
    const concentration = words(bottle.concentration);
    const labels = [name, `${brand} ${name}`, `${name} ${brand}`, `${name} by ${brand}`];
    for (const label of [...labels, ...labels.map((value) => `${value} ${concentration}`)]) {
      if (!label || label.length < longest || !input.includes(` ${label} `)) continue;
      const context = readTags(input.replace(` ${label} `, " "));
      if (context.rest) continue;
      if (label.length > longest) exact.length = 0;
      longest = label.length;
      tags = context.tags;
      if (exact.at(-1) !== bottle.id) exact.push(bottle.id);
    }
    // A fragment must start at a word boundary. Never guess from "4 sprays"
    // alone, even if there's only one bottle in the wardrobe.
    if (fallback.rest.length >= 2 && ` ${brand} ${name}`.includes(` ${fallback.rest}`)) {
      partial.push(bottle.id);
    }
  }
  return { tags, candidates: exact.length ? exact : partial };
}

const counts = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** Parses an unsaved wear. Time and inventory changes always belong to the form. */
export function parseQuickLog(input: string, bottles: readonly Bottle[]): QuickLog {
  const draft: Draft = {};
  const errors: string[] = [];
  const text = input.toLowerCase()
    .replace(/(?:^|\s|,)([+-]?\d+(?:\.\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten)\s*(sprays?|spritz(?:es)?|x|hours?|hrs?|h|stars?|\/\s*5)\b/g,
      (_, amount: string, unit: string) => {
        const value = counts.includes(amount) ? counts.indexOf(amount) : Number(amount);
        if (unit.startsWith("h")) {
          if (wearLogEditSchema.shape.longevityHours.safeParse(value).success) draft.longevityHours = value;
          else errors.push("Enter 0–168 hours.");
        } else if (unit.startsWith("star") || unit.startsWith("/")) {
          if (wearLogEditSchema.shape.rating.safeParse(value).success) draft.rating = value;
          else errors.push("Rate from 1 to 5.");
        } else if (wearLogEditSchema.shape.sprays.safeParse(value).success) {
          draft.sprays = value;
        } else {
          errors.push("Enter 1–100 whole sprays.");
        }
        return " ";
      });
  const { tags, candidates } = matchBottles(words(text), bottles);
  if (candidates.length === 1) draft.fragranceId = candidates[0];
  return { draft: { ...draft, ...tags }, candidates, errors };
}
