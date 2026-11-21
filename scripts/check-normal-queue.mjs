// Exercises the migration in an isolated PostgreSQL engine. HTTP delivery and scheduling are fixtures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create table agent_runs(id uuid primary key, project_id uuid, user_id uuid, status text,
    progress jsonb, current_step text, updated_at timestamptz default now(), completed_at timestamptz, error text);
  alter table agent_runs enable row level security;
  create policy owner_fixture on agent_runs for all to authenticated using(true) with check(true);
  grant select, update on agent_runs to authenticated;
  create table refunds(owner_id uuid, run_id uuid);
  create function bw_refund_credits(uuid,uuid) returns void language sql as 'insert into public.refunds values ($1,$2)';
  create schema net; create table net.calls(id serial, url text, body jsonb, headers jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint
    language sql as 'insert into net.calls(url,body,headers) values($1,$3,$2) returning id::bigint';
  create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';`);
const sql = readFileSync("supabase/migrations/20261120000000_normal_agent_worker.sql", "utf8");
await db.exec(sql.replace(/^create extension if not exists pg_(net|cron);$/gm, ""));
const uuid = () => crypto.randomUUID();
const owner = uuid(),
  project = uuid(),
  run = uuid();
const row = async (s, p = []) => (await db.query(s, p)).rows[0];
const seed = (id) =>
  db.query(
    "insert into agent_runs(id,project_id,user_id,status,progress,current_step) values ($1,$2,$3,'running',$4,'Preparing job')",
    [id, project, owner, { executor: "server" }],
  );
const enqueue = (id, user = owner) =>
  row("select enqueue_normal_agent($1,$2,$3,$4)", [
    id,
    user,
    "https://test.invalid",
    { projectId: project, mode: "plan", messages: ["test"] },
  ]);
const lastTicket = async () =>
  (
    await row(
      "select headers->>'x-normal-job-ticket' as ticket from net.calls order by id desc limit 1",
    )
  ).ticket;
const take = async (id, ticket) =>
  (await row("select take_normal_agent($1,$2) as job", [id, ticket])).job;
const stale = async (id) => {
  await db.query(
    "update normal_agent_private.jobs set sent_at = now()-interval '2 minutes' where run_id=$1",
    [id],
  );
  await db.query("update agent_runs set updated_at = now()-interval '2 minutes' where id=$1", [id]);
  await db.query("select normal_agent_private.recover()");
};
await seed(run);
await assert.rejects(enqueue(run, uuid()));
await enqueue(run);
assert.equal(
  (await row("select current_step from agent_runs where id=$1", [run])).current_step,
  "Queued",
);
const first = await lastTicket();
assert.equal(await take(run, uuid()), null);
assert.equal((await take(run, first)).body.mode, "plan");
assert.equal(await take(run, first), null);
await db.exec("set role authenticated");
await assert.rejects(take(run, uuid()));
await assert.rejects(db.query("select * from normal_agent_private.jobs"));
assert.equal(
  (await db.query("update agent_runs set status='completed' returning id")).rows.length,
  0,
);
await db.exec("reset role");
await stale(run);
await stale(run);
await stale(run);
assert.equal((await row("select count(*)::int n from net.calls")).n, 3);
assert.equal((await row("select status from agent_runs where id=$1", [run])).status, "failed");
assert.equal((await row("select count(*)::int n from refunds")).n, 1);
assert.equal((await row("select count(*)::int n from normal_agent_private.jobs")).n, 0);
const stopped = uuid();
await seed(stopped);
await enqueue(stopped);
const ticket = await lastTicket();
await db.query("update agent_runs set status='stopped' where id=$1", [stopped]);
assert.equal(await take(stopped, ticket), null);
const orphan = uuid();
await seed(orphan);
await db.query("update agent_runs set updated_at=now()-interval '11 minutes' where id=$1", [
  orphan,
]);
await db.query("select normal_agent_private.recover()");
assert.equal((await row("select status from agent_runs where id=$1", [orphan])).status, "failed");
console.log(
  "PostgreSQL queue checks passed: owner binding, saved request, single-use ticket, client role isolation, retries/refund, cancellation, orphan recovery.",
);
await db.close();
