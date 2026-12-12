import type { HowKnown, NodeId, PeopleAffected, ReportDetails, Scenario, YesNoUnsure } from "@domino/engine";

/**
 * "Say what you see": turn one spoken (or typed) sentence into a draft report.
 * Pure and offline: plain word rules, no model, no network. The user always confirms the draft.
 */

export type Status3 = "working" | "struggling" | "failed";

export interface SpokenDraft {
  nodeId?: NodeId;
  status?: Status3;
  details: Partial<ReportDetails>;
  /** The transcript, trimmed to fit a report note. */
  note?: string;
  /** Why each part was picked: the words that matched. */
  matched: {
    service?: string;
    /** True when the service was matched loosely (a likely mis-hearing). */
    serviceGuess?: boolean;
    status?: string;
    hazards: Record<string, string>;
    people?: string;
    injuries?: string;
    access?: string;
    howKnown?: string;
  };
  /** 0..1, how much of a report we could read from the words. */
  confidence: number;
}

export const NOTE_MAX = 200;

/** Extra names people use for the demo town's services (ids missing from a scenario are ignored). */
const ALIASES: Record<string, string[]> = {
  "substation-north": ["north substation", "northern substation", "substation north", "north sub", "substation"],
  "substation-south": ["south substation", "southern substation", "substation south", "south sub"],
  "telecom-exchange": ["telephone exchange", "phone exchange", "telecom exchange", "telecoms exchange", "bt exchange", "exchange"],
  "mast-a": ["mast a", "mast one", "mast 1", "first mast", "mobile mast a", "phone mast a", "mast", "phone mast", "mobile mast", "phone tower"],
  "mast-b": ["mast b", "mast be", "mast bee", "mast two", "mast 2", "second mast", "mobile mast b", "phone mast b"],
  "water-pump": ["water pump", "water pumps", "pumping station", "pump station", "water pumping station", "pump", "pumps"],
  "water-tower": ["water tower", "tower"],
  hospital: ["hospital", "city hospital", "a and e", "accident and emergency"],
  "care-home": ["care home", "carehome", "nursing home", "old peoples home", "retirement home"],
  "road-bridge": ["bridge", "road bridge", "lifting bridge", "swing bridge"],
  "fuel-depot": ["fuel depot", "petrol depot", "diesel depot", "depot", "petrol station", "fuel station", "fuel store"],
  "traffic-control": ["traffic lights", "traffic light", "traffic control", "traffic signals"],
  "control-room": ["control room", "council control room", "council", "town hall", "council offices"],
};
/** Aliases that only name the kind of thing (e.g. "mast"): a weaker match than a specific name. */
const GENERIC = new Set(["substation", "mast", "phone mast", "mobile mast", "phone tower", "tower", "exchange", "depot", "pump", "pumps", "council"]);

// ---------- text helpers ----------

/** Lower case, apostrophes dropped ("can't" -> "cant"), everything else that isn't a letter or digit -> space. */
export function normalise(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/&/g, " and ")
    .replace(/\bsub station\b/g, "substation")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

function lev(a: string, b: string): number {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

/** How alike two words are, 0..1. Short words must match exactly. */
function wordSim(a: string, b: string): number {
  if (a === b) return 1;
  // short words (power/tower, care/car) must match exactly
  if (Math.min(a.length, b.length) < 6) return 0;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}

// ---------- service ----------

function matchService(scenario: Scenario, text: string): { nodeId: NodeId; words: string; sim: number } | undefined {
  const words = text.trim().split(" ").filter(Boolean);
  let best: { nodeId: NodeId; words: string; sim: number; score: number } | undefined;
  for (const n of scenario.nodes) {
    const names = new Set([n.name, n.id.replace(/-/g, " "), ...(ALIASES[n.id] ?? [])].map((s) => normalise(s).trim()));
    for (const alias of names) {
      const a = alias.split(" ");
      for (let i = 0; i + a.length <= words.length; i++) {
        let sum = 0;
        let ok = true;
        for (let k = 0; k < a.length; k++) {
          const s = wordSim(words[i + k], a[k]);
          if (s < 0.75) {
            ok = false;
            break;
          }
          sum += s;
        }
        if (!ok) continue;
        const sim = sum / a.length;
        if (sim < 0.75) continue;
        // longer, more specific names win over generic words
        const score = sim * (1 + 0.6 * (a.length - 1)) * (GENERIC.has(alias) ? 0.85 : 1);
        if (!best || score > best.score) best = { nodeId: n.id, words: words.slice(i, i + a.length).join(" "), sim, score };
      }
    }
  }
  return best && { nodeId: best.nodeId, words: best.words, sim: best.sim };
}

// ---------- phrase finder that "uses up" matched words ----------

class Text {
  constructor(public s: string) {}
  /** First match of any pattern; the matched words are blanked so later, vaguer rules can't reuse them. */
  take(patterns: RegExp[]): { words: string; at: number } | undefined {
    for (const p of patterns) {
      const m = p.exec(this.s);
      if (m) {
        this.s = this.s.slice(0, m.index) + " ".repeat(m[0].length) + this.s.slice(m.index + m[0].length);
        return { words: m[0].trim(), at: m.index };
      }
    }
    return undefined;
  }
  /** Every match of the patterns (all blanked). */
  takeAll(patterns: RegExp[]): { words: string; at: number }[] {
    const out: { words: string; at: number }[] = [];
    for (;;) {
      const m = this.take(patterns);
      if (!m) return out;
      out.push(m);
    }
  }
}

const w = (alts: string) => new RegExp(`\\b(?:${alts})\\b`);

// ---------- status ----------

const NOT = "not|isnt|arent|wasnt|werent|no longer|never|aint";
const RECOVERED = [w("back on|back up|back online|working again|running again|fixed|restored|sorted|been repaired|repaired")];
const FAILED_NEG = [
  w(`(?:${NOT}) (?:working|running|going|on|fixed|back on)`),
  w("(?:doesnt|dont|didnt|wont|cant|cannot|can not) (?:work|run|start)"),
];
const STRUGGLING_PHRASE = [
  w("on and off|running out|running low|not great|not good|not right"),
  w("on (?:the |its |a )?(?:generator|generators|backup|back up|battery|batteries|emergency power)"),
];
const WORKING = [w("no problems?|no issues|nothing wrong|all good|all fine|fine|ok|okay|alright|working|running|normal|operational|open")];
const FAILED = [
  w("no power|no electricity|no electric|power cut|blackout|no signal|no water|no service|no dial tone"),
  w("stopped|dead|failed|broken|broke down|broken down|shut|shut down|closed|gone|collapsed|offline|cut off|switched off|turned off|off"),
  /(?<!\b(?:wires?|cables?|lines?|trees?|poles?) )\bdown\b/,
  /\b(?:is|are|its|went|gone|all|completely|totally|power|lights|electricity|electrics) out\b(?! of)/,
];
const STRUGGLING = [
  w("problems?|struggling|struggle|partly|partially|part of it|flickering|flickers|low|generator|backup|intermittent|slow|weak|trouble|issues?|overwhelmed|patchy|barely|some of"),
];

const SEVERITY: Record<Status3, number> = { working: 0, struggling: 1, failed: 2 };

function findStatus(t: Text): { status: Status3; words: string } | undefined {
  const recovered = t.take(RECOVERED);
  const hits: { status: Status3; words: string; at: number }[] = [];
  for (const m of t.takeAll(FAILED_NEG)) hits.push({ status: "failed", ...m });
  for (const m of t.takeAll(STRUGGLING_PHRASE)) hits.push({ status: "struggling", ...m });
  for (const m of t.takeAll(WORKING)) hits.push({ status: "working", ...m });
  for (const m of t.takeAll(FAILED)) hits.push({ status: "failed", ...m });
  for (const m of t.takeAll(STRUGGLING)) hits.push({ status: "struggling", ...m });
  // "it was down but it's back on now": the recovery said last wins
  if (recovered && !hits.some((h) => h.status !== "working" && h.at > recovered.at)) return { status: "working", words: recovered.words };
  if (!hits.length) return undefined;
  // otherwise the worst thing said wins: under stress it's safer to over-report
  const worst = hits.reduce((a, b) => (SEVERITY[b.status] > SEVERITY[a.status] ? b : a));
  return { status: worst.status, words: worst.words };
}

// ---------- hazards (labels match the Add details form) ----------

/** [label, phrases, keep]: keep = leave the words for the status rules too ("collapsed" also means not working). */
const HAZARD_RULES: [string, RegExp[], boolean?][] = [
  ["Fallen power lines", [w("(?:power )?(?:wires?|cables?|lines?|pylons?|poles?) (?:are |is |have |has )?(?:down|fallen|come down|snapped)"), w("fallen (?:power )?(?:wires?|cables?|lines?)|live (?:wires?|cables?)|sparking|sparks")]],
  ["Flooding", [w("flood|floods|flooded|flooding|water everywhere|under water|underwater|water coming in|burst main|burst pipe")], true],
  ["Fire or smoke", [w("fire|fires|smoke|smoking|smoky|burning|flames|alight")]],
  ["Gas smell", [w("gas")]],
  ["No fuel", [w("no fuel|no diesel|no petrol|out of fuel|out of diesel|out of petrol|fuel (?:has )?run out|fuel ran out|run out of (?:fuel|diesel|petrol)|ran out of (?:fuel|diesel|petrol)|tanks? (?:are |is )?empty")], true],
  ["No staff", [w("no staff|nobody there|no one there|noone there|nobody here|no one here|nobody (?:is )?working there|staff (?:have |has )?(?:left|gone)|deserted|abandoned")]],
  ["Road blocked", [w("blocked|blockage|cant get through|can not get through|cannot get through|no way through|road closed|roads closed|tree across|trees across|debris")]],
  ["Building damage", [w("collapsed|collapse|collapsing|damaged|damage|cracked|cracks|caved in|crumbling|smashed|roof (?:has )?(?:gone|come off|fallen in)")], true],
];

// ---------- people, injuries, access, source ----------

const SMALL: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, dozen: 12,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "twenty five" -> "25", "a hundred" -> "100", "two hundred and fifty" -> "250". */
function wordsToNumbers(s: string): string {
  const toks = s.trim().split(" ");
  const out: string[] = [];
  for (let i = 0; i < toks.length; ) {
    let val = 0;
    let cur = 0;
    let j = i;
    let used = false;
    for (; j < toks.length; j++) {
      const t = toks[j];
      if (t === "one" && toks[j - 1] === "no") break; // "no one" is a person, not a number
      if (/^\d+$/.test(t)) cur += Number(t);
      else if (t in SMALL) cur += SMALL[t];
      else if (t in TENS) cur += TENS[t];
      else if (t === "hundred") cur = (cur || 1) * 100;
      else if (t === "thousand") {
        val += (cur || 1) * 1000;
        cur = 0;
      } else if (t === "and" && used && j + 1 < toks.length && (toks[j + 1] in SMALL || toks[j + 1] in TENS)) continue;
      else if (t === "a" && !used && (toks[j + 1] === "hundred" || toks[j + 1] === "thousand" || toks[j + 1] === "dozen")) continue;
      else break;
      used = true;
    }
    if (used) {
      out.push(String(val + cur));
      i = j;
    } else {
      out.push(toks[i]);
      i++;
    }
  }
  return ` ${out.join(" ")} `;
}

const PEOPLE_NOUN = "people|persons|person|residents|patients|kids|children|families|family|houses|homes|households|cars|of them|folk|staff|elderly|men|women|adults|customers|students|pupils";

function findPeople(t: Text): { value: PeopleAffected; words: string } | undefined {
  const num = new RegExp(`\\b(?:about |around |over |nearly |maybe |roughly |at least |more than )?(\\d+) (?:\\w+ )?(?:${PEOPLE_NOUN})\\b`);
  const m = num.exec(t.s);
  if (m) {
    const n = Number(m[1]);
    const value: PeopleAffected = n === 0 ? "none" : n < 10 ? "few" : n < 100 ? "many" : "lots";
    t.take([num]);
    return { value, words: m[0].trim() };
  }
  const rules: [PeopleAffected, RegExp][] = [
    ["lots", w("hundreds|thousands|whole (?:street|estate|town|area|neighbourhood|city)|everyone in the (?:street|area|town)")],
    ["many", w("dozens|lots of (?:people|them)|loads of (?:people|them)|many people|crowds?|a lot of (?:people|them)|full of people")],
    ["few", w("a few|few people|a couple|couple of|handful|some people|one or two|not many")],
    ["none", w("no one|noone|nobody|no people")],
  ];
  for (const [value, re] of rules) {
    const hit = t.take([re]);
    if (hit) return { value, words: hit.words };
  }
  return undefined;
}

const INJURY_NO = [w("(?:nobody|no one|noone|none) (?:is |was |has been |got |seems )?(?:hurt|injured|harmed)|no injuries|no injured|no casualties|not hurt|everyone (?:is |s )?(?:ok|okay|fine|safe|alright)")];
const INJURY_YES = [w("hurt|injured|injury|injuries|bleeding|casualty|casualties|wounded|unconscious|needs? an ambulance")];
const VEHICLE = "vehicles?|trucks?|lorry|lorries|ambulances?|fire engines?|cars?|vans?|tankers?|anything";
const ACCESS_NO = [
  new RegExp(`\\b(?:cant|cannot|can not|couldnt|unable to|no way to|wont be able to) (?:get|drive|bring|take|reach)(?: \\w+){0,3}? (?:${VEHICLE})\\b(?: (?:in|through|up|down|near|there|here|to it|close))?`),
  new RegExp(`\\b(?:no (?:vehicle )?access|no way in|(?:${VEHICLE}) (?:cant|cannot|can not|couldnt) (?:get|reach))\\b`),
];
const ACCESS_YES = [new RegExp(`\\b(?:can (?:get|drive) (?:a |an |the )?(?:${VEHICLE}) (?:in|through|up)|road is clear|roads are clear|access is (?:fine|ok|okay|clear))\\b`)];

const TOLD = [w("someone said|somebody said|someone told|somebody told|told me|i heard|ive heard|i have heard|heard that|apparently|they say|they said|people are saying|people say|word is|rumour|rumours|on the radio|my (?:neighbour|friend|mum|dad|wife|husband|son|daughter) (?:said|says)")];
const SEEN = [w("i can see|i see|i saw|ive just seen|i just saw|i have seen|im at|i am at|im here|i am here|im outside|i am outside|im standing|im looking at|i am looking at|in front of me|right here|right in front|looking at it now|im next to|i am next to|im by|i am by")];

// ---------- the parser ----------

export function parseSpokenReport(text: string, scenario: Scenario): SpokenDraft {
  const raw = text.trim().replace(/\s+/g, " ");
  const base = normalise(raw);
  const matched: SpokenDraft["matched"] = { hazards: {} };
  const details: Partial<ReportDetails> = {};
  if (!raw) return { details, matched, confidence: 0 };

  const service = matchService(scenario, base);
  if (service) {
    matched.service = service.words;
    if (service.sim < 1) matched.serviceGuess = true;
  }

  // Order matters: specific phrases are used up before vaguer ones see the same words.
  const t = new Text(wordsToNumbers(base));

  const told = t.take(TOLD);
  const seen = told ? undefined : t.take(SEEN);
  let howKnown: HowKnown | undefined;
  if (told) (howKnown = "told"), (matched.howKnown = told.words);
  else if (seen) (howKnown = "seen"), (matched.howKnown = seen.words);

  let injuries: YesNoUnsure | undefined;
  const injNo = t.take(INJURY_NO);
  if (injNo) (injuries = "no"), (matched.injuries = injNo.words);

  let access: YesNoUnsure | undefined;
  const accNo = t.take(ACCESS_NO);
  const accYes = accNo ? undefined : t.take(ACCESS_YES);
  if (accNo) (access = "no"), (matched.access = accNo.words);
  else if (accYes) (access = "yes"), (matched.access = accYes.words);

  const hazards: string[] = [];
  for (const [label, rules, keep] of HAZARD_RULES) {
    const before = t.s;
    const hit = t.take(rules);
    if (keep) t.s = before;
    if (hit) {
      hazards.push(label);
      matched.hazards[label] = hit.words;
    }
  }

  if (!injuries) {
    const injYes = t.take(INJURY_YES);
    if (injYes) (injuries = "yes"), (matched.injuries = injYes.words);
  }

  const people = findPeople(t);
  if (people) matched.people = people.words;

  // The service's own words aren't status words ("Traffic Control", "Council Control Room").
  if (service) t.s = t.s.replace(new RegExp(`\\b${service.words}\\b`), " ".repeat(service.words.length));
  const status = findStatus(t);
  if (status) matched.status = status.words;

  if (howKnown) details.howKnown = howKnown;
  if (hazards.length) details.hazards = hazards;
  if (people) details.peopleAffected = people.value;
  if (injuries) details.injuries = injuries;
  if (access) details.access = access;

  const confidence = Math.min(1, (service ? 0.5 * service.sim : 0) + (status ? 0.4 : 0) + (Object.keys(details).length ? 0.1 : 0));
  return {
    ...(service ? { nodeId: service.nodeId } : {}),
    ...(status ? { status: status.status } : {}),
    details,
    note: raw.length > NOTE_MAX ? raw.slice(0, NOTE_MAX - 1).trimEnd() + "…" : raw,
    matched,
    confidence: Math.round(confidence * 100) / 100,
  };
}
