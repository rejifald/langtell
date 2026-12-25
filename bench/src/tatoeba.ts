/**
 * Source: Tatoeba per-language sentence exports.
 *
 * Chosen because it is the only openly-downloadable corpus at the length
 * langtell actually targets — titles and single clauses, not paragraphs. It is
 * user-contributed, so a small fraction of rows are mislabeled; that noise is
 * real and is reported rather than papered over (see bench/README.md).
 *
 * Downloads are bz2. Rather than take a dependency for it, this shells out to
 * the system `bunzip2` — the fetcher is a manual, developer-machine step and
 * never runs in CI. Scoring reads the frozen slice this writes (CC BY 2.0 FR,
 * see bench/README.md).
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import type { Lang } from "./roster.ts";
import type { Sample } from "./types.ts";

const EXPORT_URL = (iso3: string) =>
  `https://downloads.tatoeba.org/exports/per_language/${iso3}/${iso3}_sentences.tsv.bz2`;

export interface FetchedLang {
  readonly lang: Lang;
  readonly samples: readonly Sample[];
  /** Provenance for the manifest. `lastModified` is Tatoeba's export stamp — it
   *  is the closest thing this source has to a revision id. */
  readonly provenance: {
    readonly url: string;
    readonly lastModified: string;
    readonly bytes: number;
    readonly sha256: string;
    readonly totalRows: number;
    readonly eligibleRows: number;
  };
}

/** Deterministic PRNG — mulberry32. The corpus must be reproducible from the
 *  manifest alone, so nothing here may touch Math.random. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed derived from the language code, so each language samples independently
 *  and re-fetching one language cannot reshuffle the others. */
function seedFor(iso3: string): number {
  let h = 2166136261;
  for (const ch of iso3) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const next = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const a = out[i] as T;
    const b = out[j] as T;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

function bunzip2(input: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn("bunzip2", ["-c"]);
    const chunks: Buffer[] = [];
    const errs: Buffer[] = [];
    proc.stdout.on("data", (c: Buffer) => chunks.push(c));
    proc.stderr.on("data", (c: Buffer) => errs.push(c));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(chunks).toString("utf8"));
      else reject(new Error(`bunzip2 exited ${String(code)}: ${Buffer.concat(errs).toString()}`));
    });
    proc.stdin.on("error", reject);
    proc.stdin.end(input);
  });
}

const LETTER = /\p{L}/u;

export function countLetters(text: string): number {
  let n = 0;
  for (const ch of text) if (LETTER.test(ch)) n++;
  return n;
}

/**
 * Rows we refuse to score, because a miss on them says nothing about language
 * detection. Deliberately conservative — over-filtering would sand the corpus
 * down to easy cases and inflate every number.
 */
function isEligible(text: string): boolean {
  if (text.includes("http://") || text.includes("https://") || text.includes("www.")) return false;
  const letters = countLetters(text);
  // Below ~8 letters even a human cannot reliably tell uk from ru, so a miss
  // measures the corpus, not the detector.
  if (letters < 8 || letters > 400) return false;
  // Mostly non-letters (tables, numerals, symbol art) — not a language sample.
  return letters / [...text].length >= 0.5;
}

/** Bucket-stratified so the short end — the regime langtell is pitched at —
 *  cannot be swamped by whatever length the source happens to favour. */
function stratifiedSample(rows: readonly Sample[], want: number, seed: number): Sample[] {
  const buckets = new Map<string, Sample[]>();
  for (const row of rows) {
    const key = row.letters < 40 ? "title" : row.letters < 90 ? "short" : "long";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(row);
    else buckets.set(key, [row]);
  }
  const perBucket = Math.ceil(want / 3);
  const picked: Sample[] = [];
  for (const key of ["title", "short", "long"]) {
    const bucket = buckets.get(key) ?? [];
    picked.push(...shuffled(bucket, seed).slice(0, perBucket));
  }
  // Top up from whatever is left if a bucket was thin (Tatoeba has few long
  // sentences), so a language is not silently under-sampled.
  if (picked.length < want) {
    const taken = new Set(picked.map((s) => s.id));
    for (const row of shuffled(rows, seed ^ 0x9e3779b9)) {
      if (picked.length >= want) break;
      if (!taken.has(row.id)) picked.push(row);
    }
  }
  return picked.slice(0, want);
}

export async function fetchLanguage(lang: Lang, want: number): Promise<FetchedLang> {
  const url = EXPORT_URL(lang.iso3);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${lang.iso3}: HTTP ${String(res.status)} from ${url}`);
  const archive = Buffer.from(await res.arrayBuffer());
  const tsv = await bunzip2(archive);

  const seen = new Set<string>();
  const eligible: Sample[] = [];
  let totalRows = 0;
  for (const line of tsv.split("\n")) {
    if (!line) continue;
    totalRows++;
    // `id \t iso3 \t text`
    const first = line.indexOf("\t");
    const second = line.indexOf("\t", first + 1);
    if (first < 0 || second < 0) continue;
    const id = line.slice(0, first);
    const text = line.slice(second + 1).trim();
    if (!isEligible(text)) continue;
    // Tatoeba carries near-duplicates; keep one per exact text so a repeated
    // sentence cannot dominate a language's score.
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    eligible.push({
      id: `tatoeba:${lang.iso3}:${id}`,
      text,
      lang: lang.code,
      source: "tatoeba",
      letters: countLetters(text),
    });
  }

  return {
    lang,
    samples: stratifiedSample(eligible, want, seedFor(lang.iso3)),
    provenance: {
      url,
      lastModified: res.headers.get("last-modified") ?? "unknown",
      bytes: archive.byteLength,
      sha256: createHash("sha256").update(archive).digest("hex"),
      totalRows,
      eligibleRows: eligible.length,
    },
  };
}
