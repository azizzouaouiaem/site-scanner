import { requireUser, sameOrigin } from "@/lib/commerce/auth";
import { sql } from "@/lib/commerce/store";
import { brandSchema } from "@/lib/commerce/brand-store";
import { brandDomain, compactReports } from "@/lib/commerce/workspace";
import { failure, privateHeaders } from "@/lib/commerce/http";
import type { ScanReport } from "@/lib/types";
export async function GET() {
  try {
    const u = await requireUser();
    await brandSchema();
    const [orders, results] = await Promise.all([
      sql()`SELECT id,kind,url,status,created_at,(SELECT jsonb_agg(jsonb_build_object('scanType',r->'scanType','score',r->'score','methodologyVersion',r->'methodologyVersion','totalIssues',r->'totalIssues')) FROM jsonb_array_elements(COALESCE(reports,'[]'::jsonb)) r) AS reports FROM scanner_orders WHERE user_id=${u.id} ORDER BY created_at DESC LIMIT 501`,
      sql()`SELECT r.cycle_id,r.url,r.created_at,(SELECT jsonb_agg(jsonb_build_object('scanType',v->'scanType','score',v->'score','methodologyVersion',v->'methodologyVersion','totalIssues',v->'totalIssues')) FROM jsonb_array_elements(COALESCE(r.reports,'[]'::jsonb)) v) AS reports,r.error FROM scanner_results r JOIN scanner_cycles c ON c.id=r.cycle_id JOIN scanner_sites s ON s.id=c.site_id WHERE s.user_id=${u.id} ORDER BY r.created_at DESC LIMIT 2501`,
    ]);
    const [sites, names] = await Promise.all([
      sql()`SELECT id,url,next_run FROM scanner_sites WHERE user_id=${u.id}`,
      sql()`SELECT domain,name FROM scanner_brand_profiles WHERE user_id=${u.id}`,
    ]);
    const snapshots = [
      ...orders
        .slice(0, 500)
        .filter((o) => o.reports && o.status !== "refunded")
        .map((o) => ({
          id: o.id,
          url: o.url,
          date: o.created_at,
          scores: compactReports(o.reports as ScanReport[]),
          error: false,
        })),
      ...results.slice(0, 2500).map((r) => ({
        id: r.cycle_id + ":" + r.url,
        url: r.url,
        date: r.created_at,
        scores: compactReports(r.reports as ScanReport[] | null),
        error: !!r.error,
      })),
    ];
    return Response.json(
      {
        names: Object.fromEntries(names.map((n) => [n.domain, n.name])),
        orders: orders.slice(0, 500).map((o) => ({
          id: o.id,
          kind: o.kind,
          url: o.url,
          status: o.status,
          created_at: o.created_at,
        })),
        snapshots,
        sites,
        subscription: u.subscription_status,
        truncated: orders.length > 500 || results.length > 2500,
      },
      { headers: privateHeaders },
    );
  } catch (e) {
    console.error("workspace_request_failed", {
      code: (e as { code?: string })?.code ?? "unknown",
      name: e instanceof Error ? e.name : "unknown",
    });
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const u = await requireUser();
    const input = await request.json();
    if (
      typeof input.domain !== "string" ||
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.length > 80
    )
      throw new Error("invalid_input");
    const owned =
      await sql()`SELECT url FROM scanner_orders WHERE user_id=${u.id} UNION SELECT url FROM scanner_sites WHERE user_id=${u.id}`;
    if (!owned.some((r) => brandDomain(r.url) === input.domain))
      throw new Error("not_found");
    await brandSchema();
    await sql()`INSERT INTO scanner_brand_profiles(user_id,domain,name) VALUES(${u.id},${input.domain},${input.name.trim()}) ON CONFLICT(user_id,domain) DO UPDATE SET name=EXCLUDED.name`;
    return Response.json({ ok: true }, { headers: privateHeaders });
  } catch (e) {
    return failure(e);
  }
}
