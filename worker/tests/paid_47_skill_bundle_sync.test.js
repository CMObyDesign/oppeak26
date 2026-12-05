// Bundle-sync test: the committed worker/src/generated/skill_bundle.js
// must match what scripts/build-skill-bundle.mjs would produce from
// today's skills/<id>/SKILL.md "## Diagnose" sections.
//
// This test fails when:
//   - a wired SKILL.md's "## Diagnose" section is edited without
//     running the generator;
//   - the generator script is edited (path map, labels, ordering)
//     without regenerating the bundle;
//   - the committed bundle is edited by hand (it is auto-generated).
//
// To fix: run `node scripts/build-skill-bundle.mjs` and commit the
// updated worker/src/generated/skill_bundle.js.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { generateBundleSource } from "../../scripts/build-skill-bundle.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const bundlePath = resolve(repoRoot, "worker/src/generated/skill_bundle.js");

describe("paid_47 skill bundle — generated file is in sync", () => {
  it("committed bundle matches the generator output byte-for-byte", () => {
    const current = readFileSync(bundlePath, "utf8");
    const expected = generateBundleSource();
    assert.equal(
      current,
      expected,
      "worker/src/generated/skill_bundle.js is out of date. " +
        "Run: node scripts/build-skill-bundle.mjs",
    );
  });
});
