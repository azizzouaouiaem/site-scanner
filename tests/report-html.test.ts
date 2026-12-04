import { test } from "node:test";
import assert from "node:assert/strict";
import { renderScanReportHtml } from "../src/lib/report-html";
import type { ScanReport } from "../src/lib/types";
export const reportFixture = {
  url: "https://example.com/promotion", finalUrl: "https://example.com/promotion",
  language: "fr", scanType: "accessibility", score: 94,
  scannedAt: "2026-12-04T16:18:31.816Z", passedRuleCount: 45,
  counts: {critical:0,serious:1,moderate:0,minor:0}, totalIssues:1,
  totals: {manualMinutes:15,automatedMinutes:5}, businessImpacts: [],
  observations: {incompleteRuleCount:1},
  issues: [{ruleId:"list",impact:"serious",help:"<ul> and <ol> must only directly contain <li> elements",description:"Ensure lists are structured correctly",helpUrl:"https://example.com/rules/list",wcagCriteria:[],occurrences:1,sampleTargets:[".no-list-style"],manualFixMinutes:15,automatedFixMinutes:5}],
} satisfies ScanReport;
test("report preserves measured score and evidence while explaining a high-score priority in each language", () => {
  const before = JSON.stringify(reportFixture);
  const fr = renderScanReportHtml(reportFixture);
  const en = renderScanReportHtml({...reportFixture,language:"en"});
  assert.match(fr, /1 priorité à examiner/);
  assert.match(fr, /Rendre les listes plus faciles à parcourir/);
  assert.match(en, /1 priority to review/);
  assert.match(en, /Make lists easier to navigate/);
  assert.match(fr, /<strong>94<\/strong>/);
  assert.match(fr, /<strong>45<\/strong>/);
  assert.match(fr, /Vérification humaine à prévoir/);
  assert.match(fr, /Ils ne sont pas considérés comme réussis/);
  assert.match(fr, /<details class="evidence">/);
  assert.match(fr, /\.no-list-style/);
  assert.equal(JSON.stringify(reportFixture),before);
});
test("page-controlled findings and evidence cannot inject active markup or unsafe links into the preview", () => {
  const payload = '<img src=x onerror="alert(1)">';
  const html = renderScanReportHtml({...reportFixture, finalUrl:"https://example.com/"+payload,
    observations:{text:payload}, issues:[{...reportFixture.issues[0],help:payload,description:payload,sampleTargets:[payload],helpUrl:"javascript:alert(1)"}]});
  assert(!html.includes("<img"));
  assert(!html.includes("<script"));
  assert(!html.includes("javascript:"));
  assert.match(html,/&lt;img/);
});
test("zero evaluated checks are inconclusive, not a clean result", () => {
  const html = renderScanReportHtml({...reportFixture,score:0,passedRuleCount:0,issues:[],observations:{}});
  assert.match(html,/Cette analyse ne permet pas de conclure/);
  assert(!html.includes("Aucun problème détecté par ces contrôles"));
});

test("embedded report priorities stay inside srcdoc rather than navigating to the scanned app", () => {
  assert.match(renderScanReportHtml(reportFixture,{embedded:true}), /href="about:srcdoc#finding-1"/);
  assert.match(renderScanReportHtml(reportFixture), /href="#finding-1"/);
});
