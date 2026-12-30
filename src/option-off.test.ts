import { describe, expect, it } from "vitest";
import { compile } from "./compile.js";
import golden from "./fixtures/option-off-0.7.0.json" with { type: "json" };
import { answers } from "./fixtures/option-off.js";
import { classifyBySnippet } from "./internal/classify.js";
import { getProfiles } from "./profiles.js";

describe("curatedEvidence off", () => {
  it("answers exactly as langtell 0.7.0 did", () => {
    expect(answers({ classifyBySnippet, compile, getProfiles })).toEqual(golden);
  });

  it("is asked texts the option would change, so the comparison can fail", () => {
    const on = answers({
      classifyBySnippet: (text, candidates, rung3, options) =>
        classifyBySnippet(text, candidates, rung3, { ...options, curatedEvidence: true }),
      compile,
      getProfiles,
    });
    const changed = on.filter((line, i) => line !== golden[i]);
    expect(changed.some((line) => line.includes("rung=2c"))).toBe(true);
    expect(changed.some((line) => line.includes("pieces="))).toBe(true);
  });
});
