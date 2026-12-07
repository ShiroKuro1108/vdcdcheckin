import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../../../../supabase/migrations");

function readAllMigrations() {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  return files.map((file) => ({
    file,
    sql: fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"),
  }));
}

describe("Phase 1 SQL migrations security & integrity", () => {
  it("contains ordered SQL migration files 0001..0008", () => {
    const migrations = readAllMigrations();
    expect(migrations.map((m) => m.file)).toEqual([
      "0001_core_schema.sql",
      "0002_attendance_leave_payroll.sql",
      "0003_rls_and_triggers.sql",
      "0004_storage_buckets.sql",
      "0005_superadmin_and_branch_scopes.sql",
      "0006_branch_payroll_and_work_rules.sql",
      "0007_ot_requests_and_hourly_daily_modes.sql",
      "0008_performance_indexes.sql",
    ]);
  });

  it("enables RLS on every table created in public schema", () => {
    const migrations = readAllMigrations();
    const combinedSql = migrations.map((m) => m.sql).join("\n");

    const tableMatches = Array.from(
      combinedSql.matchAll(/create table if not exists public\.([a-z0-9_]+)/gi),
    ).map((m) => m[1]);

    expect(tableMatches.length).toBe(26);

    for (const tableName of tableMatches) {
      const rlsPattern = new RegExp(
        `alter table public\\.${tableName} enable row level security;`,
        "i",
      );
      expect(combinedSql).toMatch(rlsPattern);
    }
  });

  it("avoids deprecated or unsafe Supabase SQL patterns", () => {
    const migrations = readAllMigrations();
    const combinedSql = migrations
      .map((m) => m.sql.replace(/--.*$/gm, ""))
      .join("\n");

    expect(combinedSql).not.toMatch(/auth\.role\(\)/i);
    expect(combinedSql).not.toMatch(/user_metadata/i);
    expect(combinedSql).not.toMatch(/add constraint if not exists/i);
    expect(combinedSql).toMatch(/prevent_audit_log_mutation/i);
    expect(combinedSql).toMatch(/prevent_last_admin_removal/i);
    expect(combinedSql).toMatch(/lock_leave_after_decision/i);
    expect(combinedSql).toMatch(/lock_paid_payroll_period/i);
    expect(combinedSql).toMatch(/attendance-photos/);
    expect(combinedSql).toMatch(/employee-documents/);
  });
});
