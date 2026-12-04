import { mkdir, writeFile } from "node:fs/promises";
import { renderScanReportHtml } from "../src/lib/report-html";
import type { ScanReport } from "../src/lib/types";
const report: ScanReport = {
  url:"https://example.com/en/promotions/save-home-car-insurance",
  finalUrl:"https://example.com/en/promotions/save-home-car-insurance",
  language:"en", scanType:"accessibility",score:94,scannedAt:"2026-12-04T16:18:31.816Z",
  passedRuleCount:45,counts:{critical:0,serious:1,moderate:0,minor:0},totalIssues:1,
  totals:{manualMinutes:15,automatedMinutes:5},businessImpacts:[],observations:{incompleteRuleCount:1},
  issues:[{ruleId:"list",impact:"serious",help:"<ul> and <ol> must only directly contain <li>, <script> or <template> elements",description:"Ensure that lists are structured correctly",helpUrl:"https://dequeuniversity.com/rules/axe/4.13/list",wcagCriteria:["1.3.1"],occurrences:1,sampleTargets:[".no-list-style"],manualFixMinutes:15,automatedFixMinutes:5}],
};
async function main() {
await mkdir("output/report-preview",{recursive:true});
for (const language of ["en","fr"] as const)
  await writeFile(`output/report-preview/${language}.html`,renderScanReportHtml({...report,language}));
const embedded = renderScanReportHtml({...report,language:"fr"}, {embedded:true});
await writeFile("output/report-preview/embedded.html", `<!doctype html><html lang="fr"><head><title>Embedded report test</title></head><body style="margin:0"><iframe title="Report" sandbox="" style="width:100%;height:100vh;border:0" srcdoc="${embedded.replace(/&/g,"&amp;").replace(/"/g,"&quot;")}"></iframe></body></html>`);
console.log("Wrote synthetic FR/EN report previews; no website or AI provider called.");

}
void main();
