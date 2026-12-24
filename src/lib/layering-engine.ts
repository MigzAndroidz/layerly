import {
  CONCENTRATIONS,
  layeringComboInputSchema,
  type Fragrance,
  type LayeringComboInput,
  type Occasion,
  type Season,
  type Weather,
} from "./schemas";

type Context = { weather: Weather; occasion: Occasion };

// A saved map still matches a suggestion after a bottle is renamed.
export function recipeKey({ weather, occasion, score, warnings, sprayMap }: LayeringComboInput) {
  return JSON.stringify([weather, occasion, score, warnings, sprayMap]);
}

const seasons: Record<Weather, Season[]> = {
  hot_humid: ["summer"], hot_dry: ["summer"], warm: ["spring", "summer"],
  mild: ["spring", "fall"], cool: ["fall", "winter"], cold: ["winter"],
  rainy: ["spring", "fall"],
};

function restrained({ weather, occasion }: Context) {
  return weather === "hot_humid" || weather === "hot_dry" || occasion === "office" || occasion === "gym";
}

function profile(bottle: Fragrance, { weather, occasion }: Context) {
  const terms = new Set([
    ...bottle.accords, ...bottle.baseNotes, ...bottle.heartNotes, ...bottle.topNotes,
  ].map((term) => term.trim().toLowerCase()));
  const text = [...terms].join(" ");
  const fresh = /\b(fresh|green|aquatic|marine|citrus|lemon|lime|bergamot|grapefruit|orange|mint|neroli|aromatic|tea)\b/.test(text);
  const soft = /\b(musk|musky|floral|rose|jasmine|powdery|lavender|iris)\b/.test(text);
  const woody = /\b(wood|woods|woody|cedar|cedarwood|sandalwood|vetiver|patchouli)\b/.test(text);
  const dominant: string[] = [];
  if (/\b(sweet|gourmand|vanilla|tonka|honey|caramel|praline|sugar)\b/.test(text)) dominant.push("sweet");
  if (/\b(oud|oudh|agarwood)\b/.test(text)) dominant.push("oud");
  if (/\b(ambroxan|ambrox|ambroxide)\b/.test(text)) dominant.push("ambroxan");
  const rich = dominant.length > 0 || /\b(amber|ambery|tobacco|leather|smoky|incense|resinous)\b/.test(text);
  // The schema lists concentrations from mist through oil.
  const strength = CONCENTRATIONS.indexOf(bottle.concentration);
  const dense = rich || strength >= CONCENTRATIONS.indexOf("Parfum");
  const light = !dense && strength <= CONCENTRATIONS.indexOf("EDT");

  const weatherFit = {
    hot_humid: (fresh ? 10 : light ? 5 : 0) - (dense ? 10 : 0),
    hot_dry: (fresh ? 8 : light ? 4 : 0) - (dense ? 5 : 0),
    warm: fresh || soft ? 6 : 0,
    mild: soft || woody ? 6 : 0,
    cool: rich || woody ? 8 : 0,
    cold: dense ? 10 : fresh ? -3 : 0,
    rainy: woody || fresh ? 7 : 0,
  }[weather];
  const occasionFit = {
    casual: fresh || soft ? 5 : 0,
    office: dense ? -7 : soft || fresh ? 7 : 2,
    gym: dense ? -10 : fresh ? 9 : 0,
    date: rich || soft || woody ? 8 : 0,
    formal: woody || soft ? 8 : 0,
    night_out: dense ? 9 : light ? 0 : 4,
  }[occasion];
  const seasonFit = bottle.seasons.some((season) => seasons[weather].includes(season)) ? 4 : 0;
  const fit = weatherFit + occasionFit + seasonFit;
  return { bottle, strength, terms, fresh, soft, woody, rich, dense, dominant, fit };
}

type Profile = ReturnType<typeof profile>;

function applicationOrder(a: Profile, b: Profile) {
  return b.strength - a.strength || Number(b.rich) - Number(a.rich) ||
    Number(a.fresh) - Number(b.fresh) || a.bottle.id.localeCompare(b.bottle.id);
}

function connection(base: Profile, accent: Profile) {
  const shared = [...accent.terms].find((term) => base.terms.has(term));
  if (shared) return { points: 13, reason: `A shared ${shared} note ties these layers together.` };
  if ((base.woody || base.rich) && accent.fresh) {
    return { points: 12, reason: "Fresh notes lift the deeper base." };
  }
  if ((base.woody && accent.soft) || (base.soft && accent.woody)) {
    return { points: 10, reason: "Softer notes round out the woods." };
  }
  if (base.soft && accent.fresh) {
    return { points: 9, reason: "A bright finish keeps the softer notes airy." };
  }
  if (base.strength > accent.strength) {
    return { points: 0, reason: `The lighter ${accent.bottle.concentration} opens above the ${base.bottle.concentration}.` };
  }
  return { points: 0, reason: "Separate pulse points let both scents develop." };
}

function clashes(layers: Profile[], context: Context) {
  const heavy = layers.filter((layer) => layer.dense);
  if (heavy.length < 2) return [];
  const notes = [...new Set(heavy.flatMap((layer) => layer.dominant))];
  const bases = notes.length ? `heavy bases (${notes.join(", ")})` : "dense bases";
  if (context.weather === "hot_humid") {
    return [`Competing ${bases} can feel overpowering in hot, humid air. Swap one for a lighter scent.`];
  }
  if (restrained(context) || heavy.filter((layer) => layer.dominant.length).length >= 2) {
    return [`These ${bases} may compete. Try one base at a time or pair with a fresh accent.`];
  }
  return [];
}

function rank(layers: Profile[], context: Context) {
  const base = layers[0];
  const accent = layers[layers.length - 1];
  const warnings = clashes(layers, context);
  const contrast = Math.min(12, (base.strength - accent.strength) * 4);
  const synergy = layers.slice(1).reduce((sum, layer, i) => sum + connection(layers[i], layer).points, 0);
  const fit = layers.reduce((sum, layer) => sum + layer.fit, 0) / layers.length;
  const penalty = warnings.length ? (context.weather === "hot_humid" ? 38 : 20) : 0;
  const score = 52 + contrast + synergy / (layers.length - 1) + fit - penalty;
  return { layers, warnings, score: Math.max(0, Math.min(100, Math.round(score))) };
}

function recipe({ layers, warnings, score }: ReturnType<typeof rank>, context: Context) {
  const lightTouch = restrained(context) || warnings.length > 0;
  const baseAdvice = context.weather === "hot_humid" ? "Keep it light in humid air." :
    lightTouch ? "Keep the base close to the skin." : "It anchors the layers that follow.";
  const sprayMap = layers.map(({ bottle, strength }, index) => {
    const last = index === layers.length - 1;
    const sprays = last && !lightTouch && strength <= CONCENTRATIONS.indexOf("EDT") ? 2 : 1;
    const placement = index === 0 ? "Nape of neck" : !last ? "Left inner elbow" :
      sprays === 2 ? "Both wrists" : "Right inner wrist";
    const rationale = index === 0
      ? `Let this ${bottle.concentration} settle first. ${baseAdvice}`
      : connection(layers[index - 1], layers[index]).reason;
    return { fragranceId: bottle.id, order: index + 1, sprays, placement, rationale };
  });
  const name = layers.map(({ bottle }) => {
    // Leave room for every name in the schema's 120-character label.
    const chars = Array.from(bottle.name);
    return bottle.name.length <= 38 ? bottle.name : `${chars.slice(0, 18).join("")}…`;
  }).join(" + ");
  return layeringComboInputSchema.parse({ ...context, name, score, sprayMap, warnings });
}

/** Pure, deterministic local suggestions. No timestamps, stock changes or synthetic bottles. */
export function recommendLayers(wardrobe: readonly Fragrance[], context: Context): LayeringComboInput[] {
  const owned = new Map(wardrobe.map((bottle) => [bottle.id, bottle]));
  // Bound the cubic search on phones to 276 pairs and 2,024 trios.
  const candidates = [...owned.values()]
    .filter((bottle) => bottle.remainingPct > 0)
    .map((bottle) => profile(bottle, context))
    .sort((a, b) => b.fit - a.fit || applicationOrder(a, b))
    .slice(0, 24)
    .sort(applicationOrder);
  const pairs = [];
  const trios = [];
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const pair = [candidates[i], candidates[j]];
      pairs.push(rank(pair, context));
      for (let k = j + 1; k < candidates.length; k++) {
        trios.push(rank([...pair, candidates[k]], context));
      }
    }
  }
  const byScore = (a: { score: number }, b: { score: number }) => b.score - a.score;
  return [pairs, trios]
    .flatMap((group) => group.sort(byScore).slice(0, 4))
    .sort(byScore)
    .map((match) => recipe(match, context));
}
