import { test } from "node:test";
import assert from "node:assert/strict";
import {
  brandDomain,
  comparableHistory,
  compactReports,
  type Snapshot,
} from "../src/lib/commerce/workspace";
test("brand grouping normalizes www without merging unrelated hosted tenants", () => {
  assert.equal(brandDomain("https://www.beneva.ca/en/a"), "beneva.ca");
  assert.equal(brandDomain("https://beneva.ca/fr/b?x=1"), "beneva.ca");
  assert.notEqual(
    brandDomain("https://one.vercel.app"),
    brandDomain("https://two.vercel.app"),
  );
  assert.equal(brandDomain("bad"), "unknown");
});
test("charts compare one page and methodology, excluding failed results and out-of-range dates", () => {
  const base: Snapshot = {
    id: "a",
    url: "https://example.com/a",
    date: "2026-12-01T00:00:00.000Z",
    error: false,
    scores: [{ category: "seo", score: 80, version: "2", findings: 1 }],
  };
  const input = [
    { ...base, id: "b", date: "2026-12-02T00:00:00.000Z" },
    base,
    { ...base, id: "different-page", url: "https://example.com/b" },
    { ...base, id: "failed", error: true },
    {
      ...base,
      id: "legacy",
      scores: [
        {
          category: "seo" as const,
          score: 100,
          version: "legacy",
          findings: 0,
        },
      ],
    },
  ];
  assert.deepEqual(
    comparableHistory(input, base.url, "2", "").map((s) => s.id),
    ["a", "b"],
  );
  assert.deepEqual(
    comparableHistory(input, base.url, "2", "2026-12-02").map((s) => s.id),
    ["b"],
  );
  assert.deepEqual(compactReports(null), []);
});
