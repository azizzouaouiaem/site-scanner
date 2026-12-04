import { schema, sql } from "./store";
let ready: Promise<void> | undefined;
export function brandSchema() {
  return (ready ??= init().catch((e) => {
    ready = undefined;
    throw e;
  }));
}
async function init() {
  await schema();
  const db = sql();
  const exists =
    await db`SELECT to_regclass('public.scanner_brand_profiles') IS NOT NULL AS ready`;
  if (exists[0]?.ready) return;
  await db.begin(async (tx) => {
    await tx`SET LOCAL lock_timeout = '5s'`;
    await tx`SET LOCAL statement_timeout = '15s'`;
    await tx`SELECT pg_advisory_xact_lock(831941106)`;
    await tx`CREATE TABLE IF NOT EXISTS scanner_brand_profiles (user_id UUID NOT NULL REFERENCES scanner_users(id), domain TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(user_id,domain))`;
    await tx`ALTER TABLE scanner_brand_profiles ENABLE ROW LEVEL SECURITY`;
  });
}
