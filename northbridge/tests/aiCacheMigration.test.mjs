import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const sqlPath = path.resolve('supabase/migrations/20261203_ai_explanation_cache.sql');

test('ai explanation cache migration defines table, indexes, RPC, RLS, and service_role grants', () => {
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /create table if not exists public\.nb_ai_explanation_cache/i);
  for (const col of [
    'cache_key text primary key',
    'module text not null',
    "prompt_version text not null default 'v1'",
    'response jsonb not null',
    "metadata jsonb not null default '{}'::jsonb",
    'hit_count int not null default 0',
    'created_at timestamptz not null default now()',
    'updated_at timestamptz not null default now()',
    'expires_at timestamptz not null',
  ]) {
    assert.ok(sql.toLowerCase().includes(col.toLowerCase()), `missing column definition: ${col}`);
  }
  assert.match(sql, /nb_ai_explanation_cache_expires_at_idx/i);
  assert.match(sql, /nb_ai_explanation_cache_module_updated_idx/i);
  assert.match(sql, /alter table public\.nb_ai_explanation_cache enable row level security/i);
  assert.match(sql, /for select using \(public\.is_admin\(\)\)/i);
  assert.doesNotMatch(sql, /for (insert|update|delete|all)\b/i);
  assert.match(sql, /create or replace function public\.increment_ai_cache_hit\(p_cache_key text\)/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = public/i);
  assert.match(sql, /grant select, insert, update, delete on\s+public\.nb_ai_explanation_cache\s+to service_role/i);
  assert.match(sql, /revoke all on function public\.increment_ai_cache_hit\(text\) from public/i);
  assert.match(sql, /revoke all on function public\.increment_ai_cache_hit\(text\) from anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.increment_ai_cache_hit\(text\) to service_role/i);
});
