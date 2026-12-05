/**
 * Extracts the parts of a UI string that must survive translation unchanged:
 * placeholders (ICU / i18next / printf), markup tags and ICU plural/select blocks.
 *
 * Pure functions, no dependencies — shared by the code checks and by the
 * verification of AI suggestions.
 */

export type PluralBlock = {
  arg: string;
  type: "plural" | "selectordinal" | "select";
  selectors: string[];
};

export type Extracted = {
  /** ICU / brace arguments, e.g. "{name}", "{count}". Compared as a set (plural branches repeat them). */
  icuArgs: string[];
  /** i18next interpolations, e.g. "{{name}}", and nestings like "$t(common.ok)". Compared as a set. */
  i18next: string[];
  /** printf specs in order of appearance, e.g. ["%s", "%1$d", "%(name)s"]. Compared as a multiset. */
  printf: string[];
  /** Normalised tags, e.g. ["<b>", "</b>", "<br/>", "<0>", "</0>"]. Compared as a set. */
  tags: string[];
  plurals: PluralBlock[];
  /** Set when braces cannot be parsed as an ICU message. */
  syntaxError: string | null;
};

const I18NEXT = /\{\{\s*([^{}]+?)\s*\}\}|\$t\(\s*([^()]+?)\s*\)/g;
// No space flag on purpose: "20% off" must not be read as "% o".
const PRINTF =
  /%(?:\d+\$)?(?:\([A-Za-z_]\w*\))?[-+0#]*(?:\d+|\*)?(?:\.(?:\d+|\*))?(?:hh|h|ll|l|L|z|j|t)?[diouxXeEfFgGaAcspn@]/g;
// No whitespace allowed right after "<", so "a < b > c" is not a tag.
const TAG = /<(\/?)([A-Za-z0-9][\w.-]*)(?:\s[^<>]*?)?\s*(\/?)\s*>/g;
const SELECT_TYPES = new Set(["plural", "selectordinal", "select"]);

export function extract(text: string): Extracted {
  const i18next: string[] = [];
  const withoutI18next = text.replace(I18NEXT, (_m, interp: string | undefined, nested: string | undefined) => {
    if (interp !== undefined) i18next.push(`{{${interp.split(",")[0].trim()}}}`);
    else i18next.push(`$t(${(nested ?? "").trim()})`);
    return " ";
  });

  const printf = (withoutI18next.replace(/%%/g, "").match(PRINTF) ?? []).slice();

  const tags: string[] = [];
  for (const m of withoutI18next.matchAll(TAG)) {
    const [, closing, name, selfClosing] = m;
    tags.push(closing ? `</${name}>` : selfClosing ? `<${name}/>` : `<${name}>`);
  }

  const args = new Set<string>();
  const plurals: PluralBlock[] = [];
  let syntaxError: string | null = null;
  try {
    parseIcu(withoutI18next, args, plurals);
  } catch (err) {
    syntaxError = err instanceof Error ? err.message : String(err);
  }

  return {
    icuArgs: [...args].map((a) => `{${a}}`),
    i18next: unique(i18next),
    printf,
    tags: unique(tags),
    plurals,
    syntaxError,
  };
}

/** Minimal ICU MessageFormat parser: collects argument names and plural/select blocks. */
function parseIcu(s: string, args: Set<string>, plurals: PluralBlock[]) {
  let i = 0;

  const fail = (msg: string): never => {
    throw new Error(`${msg} at position ${i + 1}`);
  };
  const skipWs = () => {
    while (i < s.length && /\s/.test(s[i])) i++;
  };

  function parseMessage(insideBranch: boolean) {
    while (i < s.length) {
      const c = s[i];
      // ICU quoting: '{' … ' is literal text; '' is an apostrophe.
      if (c === "'" && (s[i + 1] === "{" || s[i + 1] === "}" || s[i + 1] === "#" || s[i + 1] === "|")) {
        const end = s.indexOf("'", i + 1);
        i = end === -1 ? s.length : end + 1;
        continue;
      }
      if (c === "{") {
        parseArgument();
        continue;
      }
      if (c === "}") {
        if (insideBranch) return;
        fail("Unexpected '}'");
      }
      i++;
    }
    if (insideBranch) fail("Missing '}'");
  }

  function readUntil(stops: string) {
    const start = i;
    while (i < s.length && !stops.includes(s[i])) i++;
    return s.slice(start, i).trim();
  }

  function parseArgument() {
    i++; // '{'
    const name = readUntil(",{}");
    if (i >= s.length || s[i] === "{") fail("Missing '}'");
    if (name !== "" && !/^[\p{L}\p{N}_.-]+$/u.test(name)) fail(`Invalid argument name "${name}"`);
    args.add(name);
    if (s[i] === "}") {
      i++;
      return;
    }
    i++; // ','
    const type = readUntil(",{}").toLowerCase();
    if (i >= s.length || s[i] === "{") fail("Missing '}'");
    if (s[i] === "}") {
      i++;
      return;
    }
    i++; // ','
    if (SELECT_TYPES.has(type)) {
      const selectors: string[] = [];
      for (;;) {
        skipWs();
        if (i >= s.length) fail("Missing '}'");
        if (s[i] === "}") {
          i++;
          break;
        }
        let selector = readUntil(" \t\r\n{}");
        if (selector.startsWith("offset:")) {
          if (selector === "offset:") {
            skipWs();
            readUntil(" \t\r\n{}");
          }
          continue;
        }
        skipWs();
        if (s[i] !== "{") fail(`Expected '{' after selector "${selector}"`);
        i++;
        parseMessage(true);
        i++; // closing '}' of the branch
        if (selector === "") selector = "?";
        selectors.push(selector);
      }
      plurals.push({ arg: name, type: type as PluralBlock["type"], selectors });
    } else {
      // number/date/time styles such as {n, number, ::currency/EUR}: skip to the matching brace.
      let depth = 1;
      while (i < s.length && depth > 0) {
        if (s[i] === "{") depth++;
        else if (s[i] === "}") depth--;
        i++;
      }
      if (depth > 0) fail("Missing '}'");
    }
  }

  parseMessage(false);
}

function unique(xs: string[]) {
  return [...new Set(xs)];
}

/** Text with placeholders and tags removed — used for length and "untranslated" heuristics. */
export function visibleText(text: string) {
  return text
    .replace(I18NEXT, "")
    .replace(PRINTF, "")
    .replace(TAG, "")
    .replace(/\{[^{}]*\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Differences that would break the string at runtime when `candidate` replaces `reference`.
 * Returns human-readable problems; empty array means the structure is preserved.
 */
export function structuralDiff(reference: Extracted, candidate: Extracted): string[] {
  const problems: string[] = [];
  if (candidate.syntaxError && !reference.syntaxError) problems.push(`broken ICU syntax (${candidate.syntaxError})`);

  setDiff("placeholder", reference.icuArgs, candidate.icuArgs, problems);
  setDiff("placeholder", reference.i18next, candidate.i18next, problems);
  setDiff("tag", reference.tags, candidate.tags, problems);

  const refPrintf = countBy(reference.printf);
  const candPrintf = countBy(candidate.printf);
  for (const spec of new Set([...refPrintf.keys(), ...candPrintf.keys()])) {
    const a = refPrintf.get(spec) ?? 0;
    const b = candPrintf.get(spec) ?? 0;
    if (a > b) problems.push(`missing printf placeholder ${spec}${a - b > 1 ? ` (×${a - b})` : ""}`);
    if (b > a) problems.push(`unexpected printf placeholder ${spec}${b - a > 1 ? ` (×${b - a})` : ""}`);
  }
  return problems;
}

function setDiff(label: string, ref: string[], cand: string[], out: string[]) {
  const r = new Set(ref);
  const c = new Set(cand);
  for (const x of r) if (!c.has(x)) out.push(`missing ${label} ${x}`);
  for (const x of c) if (!r.has(x)) out.push(`unexpected ${label} ${x}`);
}

function countBy(xs: string[]) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}

/** printf conversion letters of non-positional specs, in order ("%s %d" → ["s", "d"]). */
export function sequentialPrintfTypes(specs: string[]) {
  return specs.filter((s) => !/^%\d+\$/.test(s)).map((s) => s[s.length - 1]);
}
