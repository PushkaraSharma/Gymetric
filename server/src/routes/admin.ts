import crypto from "crypto";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, count, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import {
    biometricDevices,
    branchSettings,
    branches,
    members,
    messageLogs,
    organizations,
    staff,
    users,
} from "../db/schema.js";
import { validId } from "../db/queries.js";
import { gymPlanOf, invalidatePlan } from "../services/plan.js";
import { isPlan, PLANS } from "../utils/plans.js";

const BILLABLE_STATUSES = ["sent", "delivered", "read"] as const;
const REMINDER_DAYS = [1, 2, 3, 5, 7] as const;

function safeEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function requireAdmin(request: FastifyRequest, reply: FastifyReply): boolean {
    const secret = process.env.ADMIN_SECRET?.trim();
    if (!secret) {
        reply.status(503).send({ error: "ADMIN_SECRET is not configured on the server" });
        return false;
    }
    const header = request.headers["x-admin-secret"];
    const auth = request.headers.authorization;
    const provided =
        typeof header === "string"
            ? header.trim()
            : typeof auth === "string" && auth.startsWith("Bearer ")
              ? auth.slice(7).trim()
              : "";
    if (!provided || !safeEqual(provided, secret)) {
        reply.status(401).send({ error: "Unauthorized" });
        return false;
    }
    return true;
}

const maskToken = (token: string | null | undefined) => {
    if (!token) return null;
    if (token.length <= 10) return "••••••";
    return `${token.slice(0, 6)}••••${token.slice(-4)}`;
};

export async function adminRoutes(app: FastifyInstance) {
    app.get("/admin", async (_req, reply) => {
        reply.type("text/html; charset=utf-8").send(ADMIN_HTML);
    });

    app.register(async (api) => {
        api.addHook("preHandler", async (request, reply) => {
            if (!requireAdmin(request, reply)) return reply;
        });

        api.get("/gyms", async () => {
            const currentMonthIst = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "2-digit",
            }).format(new Date()).slice(0, 7);

            const monthExpr = sql<string>`to_char(date_trunc('month', ${messageLogs.sentAt} AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM')`;

            const [
                branchRows,
                settingsRows,
                ownerRows,
                memberCounts,
                staffCounts,
                deviceCounts,
                waMonthlyRows,
            ] = await Promise.all([
                db.select().from(branches).orderBy(desc(branches.createdAt)),
                db.select().from(branchSettings),
                db
                    .select({
                        branchId: users.branchId,
                        phoneNumber: users.phoneNumber,
                        name: users.name,
                    })
                    .from(users)
                    .where(inArray(users.role, ["admin", "owner"])),
                db.select({ branchId: members.branchId, total: count() }).from(members).groupBy(members.branchId),
                db.select({ branchId: staff.branchId, total: count() }).from(staff).groupBy(staff.branchId),
                db
                    .select({ branchId: biometricDevices.branchId, total: count() })
                    .from(biometricDevices)
                    .groupBy(biometricDevices.branchId),
                db
                    .select({
                        branchId: messageLogs.branchId,
                        month: monthExpr,
                        templates: sql<number>`count(*) filter (where ${messageLogs.template} is not null and ${messageLogs.status} in ('sent','delivered','read'))::int`,
                        replies: sql<number>`count(*) filter (where ${messageLogs.template} is null and ${messageLogs.status} in ('sent','delivered','read'))::int`,
                        failed: sql<number>`count(*) filter (where ${messageLogs.status} = 'failed')::int`,
                    })
                    .from(messageLogs)
                    .where(and(eq(messageLogs.direction, "out"), isNotNull(messageLogs.sentAt)))
                    .groupBy(messageLogs.branchId, monthExpr)
                    .orderBy(desc(monthExpr)),
            ]);

            const settingsByBranch = new Map(settingsRows.map((s) => [s.branchId, s]));
            const ownerByBranch = new Map(ownerRows.map((u) => [u.branchId, u]));
            const membersByBranch = new Map(memberCounts.map((r) => [r.branchId, Number(r.total)]));
            const staffByBranch = new Map(staffCounts.map((r) => [r.branchId, Number(r.total)]));
            const devicesByBranch = new Map(deviceCounts.map((r) => [r.branchId, Number(r.total)]));
            const waMonthsByBranch = new Map<string, Array<{ month: string; templates: number; replies: number; failed: number }>>();
            for (const row of waMonthlyRows) {
                const list = waMonthsByBranch.get(row.branchId) ?? [];
                list.push({
                    month: row.month,
                    templates: row.templates,
                    replies: row.replies,
                    failed: row.failed,
                });
                waMonthsByBranch.set(row.branchId, list);
            }

            const gyms = branchRows.map((b) => {
                const plan = gymPlanOf(b);
                const s = settingsByBranch.get(b.id);
                const owner = ownerByBranch.get(b.id);
                const months = waMonthsByBranch.get(b.id) ?? [];
                const cur = months.find((m) => m.month === currentMonthIst);
                const allTime = months.reduce(
                    (acc, m) => ({
                        templates: acc.templates + m.templates,
                        replies: acc.replies + m.replies,
                        failed: acc.failed + m.failed,
                    }),
                    { templates: 0, replies: 0, failed: 0 },
                );
                return {
                    id: b.id,
                    name: b.name,
                    ownerName: b.ownerName || owner?.name || null,
                    contactNumber: b.contactNumber,
                    ownerPhone: owner?.phoneNumber || b.contactNumber,
                    email: b.email,
                    attendanceEnabled: b.attendanceEnabled,
                    requireClientPhone: s?.requireClientPhone ?? true,
                    createdAt: b.createdAt,
                    plan: {
                        stored: b.plan,
                        effective: plan.plan,
                        expiresAt: b.planExpiresAt,
                        features: plan.features,
                    },
                    counts: {
                        members: membersByBranch.get(b.id) ?? 0,
                        staff: staffByBranch.get(b.id) ?? 0,
                        devices: devicesByBranch.get(b.id) ?? 0,
                    },
                    whatsapp: {
                        active: s?.whatsappActive ?? false,
                        phoneNumberId: s?.whatsappPhoneNumberId ?? "",
                        hasAccessToken: Boolean(s?.whatsappAccessToken),
                        accessTokenMasked: maskToken(s?.whatsappAccessToken),
                        headerImageUrl: s?.whatsappHeaderImageUrl ?? "",
                        headerImageId: s?.whatsappHeaderImageId ?? "",
                        reminderDays: s?.whatsappReminderDays ?? 1,
                        sendOnOnboarding: s?.whatsappSendOnOnboarding ?? true,
                        sendOnRenewal: s?.whatsappSendOnRenewal ?? true,
                        sendOnExpiry: s?.whatsappSendOnExpiry ?? true,
                        sendOnReminder: s?.whatsappSendOnReminder ?? true,
                    },
                    usage: {
                        currentMonth: currentMonthIst,
                        thisMonth: {
                            templates: cur?.templates ?? 0,
                            replies: cur?.replies ?? 0,
                            failed: cur?.failed ?? 0,
                        },
                        allTime,
                        months,
                    },
                };
            });

            const envRate = Number(process.env.WHATSAPP_COST_PER_TEMPLATE_INR);
            const defaultRateInr = Number.isFinite(envRate) && envRate >= 0 ? envRate : 0.15;

            return { gyms, defaultRateInr };
        });

        api.patch("/gyms/:id/plan", async (request: any, reply) => {
            const id = validId(request.params?.id);
            if (!id) return reply.status(400).send({ error: "Invalid gym id" });

            const { plan, days, expiresAt } = request.body || {};
            if (!isPlan(plan)) {
                return reply.status(400).send({ error: `plan must be one of: ${PLANS.join(", ")}` });
            }

            let planExpiresAt: Date | null = null;
            if (days !== undefined && days !== null && days !== "") {
                const n = Number(days);
                if (!Number.isInteger(n) || n <= 0) {
                    return reply.status(400).send({ error: "days must be a positive whole number" });
                }
                planExpiresAt = new Date(Date.now() + n * 86_400_000);
            } else if (expiresAt) {
                const d = new Date(expiresAt);
                if (Number.isNaN(d.getTime())) {
                    return reply.status(400).send({ error: "Invalid expiresAt date" });
                }
                planExpiresAt = d;
            }

            const [updated] = await db
                .update(branches)
                .set({ plan, planExpiresAt, updatedAt: new Date() })
                .where(eq(branches.id, id))
                .returning({ id: branches.id, plan: branches.plan, planExpiresAt: branches.planExpiresAt });

            if (!updated) return reply.status(404).send({ error: "Gym not found" });

            invalidatePlan(id);
            const effective = gymPlanOf(updated);
            return {
                id: updated.id,
                plan: {
                    stored: updated.plan,
                    effective: effective.plan,
                    expiresAt: updated.planExpiresAt,
                    features: effective.features,
                },
            };
        });

        api.patch("/gyms/:id/whatsapp", async (request: any, reply) => {
            const id = validId(request.params?.id);
            if (!id) return reply.status(400).send({ error: "Invalid gym id" });

            const [gym] = await db.select({ id: branches.id }).from(branches).where(eq(branches.id, id)).limit(1);
            if (!gym) return reply.status(404).send({ error: "Gym not found" });

            const body = request.body || {};
            const [existing] = await db
                .select()
                .from(branchSettings)
                .where(eq(branchSettings.branchId, id))
                .limit(1);

            const nextToken = body.clearAccessToken
                ? null
                : typeof body.accessToken === "string" && body.accessToken.trim()
                  ? body.accessToken.trim()
                  : existing?.whatsappAccessToken ?? null;

            const days = Number(body.reminderDays);
            const reminderDays = (REMINDER_DAYS as readonly number[]).includes(days)
                ? days
                : existing?.whatsappReminderDays ?? 1;

            const values = {
                whatsappPhoneNumberId:
                    body.phoneNumberId !== undefined
                        ? String(body.phoneNumberId).trim() || null
                        : existing?.whatsappPhoneNumberId ?? null,
                whatsappAccessToken: nextToken,
                whatsappActive:
                    body.active !== undefined ? Boolean(body.active) : existing?.whatsappActive ?? false,
                whatsappHeaderImageUrl:
                    body.headerImageUrl !== undefined
                        ? String(body.headerImageUrl).trim() || null
                        : existing?.whatsappHeaderImageUrl ?? null,
                whatsappHeaderImageId:
                    body.headerImageId !== undefined
                        ? String(body.headerImageId).trim() || null
                        : existing?.whatsappHeaderImageId ?? null,
                whatsappReminderDays: reminderDays,
                whatsappSendOnOnboarding:
                    body.sendOnOnboarding !== undefined
                        ? Boolean(body.sendOnOnboarding)
                        : existing?.whatsappSendOnOnboarding ?? true,
                whatsappSendOnRenewal:
                    body.sendOnRenewal !== undefined
                        ? Boolean(body.sendOnRenewal)
                        : existing?.whatsappSendOnRenewal ?? true,
                whatsappSendOnExpiry:
                    body.sendOnExpiry !== undefined
                        ? Boolean(body.sendOnExpiry)
                        : existing?.whatsappSendOnExpiry ?? true,
                whatsappSendOnReminder:
                    body.sendOnReminder !== undefined
                        ? Boolean(body.sendOnReminder)
                        : existing?.whatsappSendOnReminder ?? true,
                updatedAt: new Date(),
            };

            const [saved] = await db
                .insert(branchSettings)
                .values({ branchId: id, ...values })
                .onConflictDoUpdate({ target: branchSettings.branchId, set: values })
                .returning();

            return {
                whatsapp: {
                    active: saved.whatsappActive,
                    phoneNumberId: saved.whatsappPhoneNumberId ?? "",
                    hasAccessToken: Boolean(saved.whatsappAccessToken),
                    accessTokenMasked: maskToken(saved.whatsappAccessToken),
                    headerImageUrl: saved.whatsappHeaderImageUrl ?? "",
                    headerImageId: saved.whatsappHeaderImageId ?? "",
                    reminderDays: saved.whatsappReminderDays,
                    sendOnOnboarding: saved.whatsappSendOnOnboarding,
                    sendOnRenewal: saved.whatsappSendOnRenewal,
                    sendOnExpiry: saved.whatsappSendOnExpiry,
                    sendOnReminder: saved.whatsappSendOnReminder,
                },
            };
        });

        api.patch("/gyms/:id/flags", async (request: any, reply) => {
            const id = validId(request.params?.id);
            if (!id) return reply.status(400).send({ error: "Invalid gym id" });

            const { attendanceEnabled, requireClientPhone } = request.body || {};
            if (attendanceEnabled !== undefined && typeof attendanceEnabled !== "boolean") {
                return reply.status(400).send({ error: "attendanceEnabled must be a boolean" });
            }
            if (requireClientPhone !== undefined && typeof requireClientPhone !== "boolean") {
                return reply.status(400).send({ error: "requireClientPhone must be a boolean" });
            }
            if (attendanceEnabled === undefined && requireClientPhone === undefined) {
                return reply.status(400).send({ error: "Provide at least one flag" });
            }

            const [gym] = await db
                .select({ id: branches.id, attendanceEnabled: branches.attendanceEnabled })
                .from(branches)
                .where(eq(branches.id, id))
                .limit(1);
            if (!gym) return reply.status(404).send({ error: "Gym not found" });

            let nextAttendance = gym.attendanceEnabled;
            if (attendanceEnabled !== undefined) {
                const [updated] = await db
                    .update(branches)
                    .set({ attendanceEnabled, updatedAt: new Date() })
                    .where(eq(branches.id, id))
                    .returning({ attendanceEnabled: branches.attendanceEnabled });
                nextAttendance = updated.attendanceEnabled;
            }

            let nextRequirePhone: boolean;
            if (requireClientPhone !== undefined) {
                const [saved] = await db
                    .insert(branchSettings)
                    .values({ branchId: id, requireClientPhone, updatedAt: new Date() })
                    .onConflictDoUpdate({
                        target: branchSettings.branchId,
                        set: { requireClientPhone, updatedAt: new Date() },
                    })
                    .returning({ requireClientPhone: branchSettings.requireClientPhone });
                nextRequirePhone = saved.requireClientPhone;
            } else {
                const [existing] = await db
                    .select({ requireClientPhone: branchSettings.requireClientPhone })
                    .from(branchSettings)
                    .where(eq(branchSettings.branchId, id))
                    .limit(1);
                nextRequirePhone = existing?.requireClientPhone ?? true;
            }

            return { id, attendanceEnabled: nextAttendance, requireClientPhone: nextRequirePhone };
        });

        api.get("/gyms/:id/messages", async (request: any, reply) => {
            const id = validId(request.params?.id);
            if (!id) return reply.status(400).send({ error: "Invalid gym id" });

            const rows = await db
                .select({
                    id: messageLogs.id,
                    phone: messageLogs.phone,
                    template: messageLogs.template,
                    status: messageLogs.status,
                    errorCode: messageLogs.errorCode,
                    errorMessage: messageLogs.errorMessage,
                    sentAt: messageLogs.sentAt,
                })
                .from(messageLogs)
                .where(and(eq(messageLogs.branchId, id), eq(messageLogs.direction, "out")))
                .orderBy(desc(messageLogs.sentAt))
                .limit(30);

            return { messages: rows };
        });

        api.delete("/gyms/:id", async (request: any, reply) => {
            const id = validId(request.params?.id);
            if (!id) return reply.status(400).send({ error: "Invalid gym id" });

            const deleted = await db.transaction(async (tx) => {
                const [branch] = await tx
                    .select({ id: branches.id, name: branches.name, organizationId: branches.organizationId })
                    .from(branches)
                    .where(eq(branches.id, id))
                    .limit(1);
                if (!branch) return null;

                await tx.delete(branches).where(eq(branches.id, id));

                const [remaining] = await tx
                    .select({ total: count() })
                    .from(branches)
                    .where(eq(branches.organizationId, branch.organizationId));
                if (Number(remaining?.total ?? 0) === 0) {
                    await tx.delete(organizations).where(eq(organizations.id, branch.organizationId));
                }
                return branch;
            });

            if (!deleted) return reply.status(404).send({ error: "Gym not found" });

            invalidatePlan(id);
            return { deleted: true, id: deleted.id, name: deleted.name };
        });
    }, { prefix: "/api/admin" });
}

const ADMIN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>GymKarta Admin</title>
<style>
  :root { --bg:#0f1115; --card:#171a21; --muted:#8b95a5; --text:#eef2f7; --border:#262b36; --accent:#4f8cff; --green:#22c55e; --amber:#f59e0b; --red:#ef4444; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--bg); color:var(--text); font-size:14px; }
  header { display:flex; align-items:center; justify-content:space-between; padding:14px 20px; border-bottom:1px solid var(--border); background:var(--card); gap:12px; flex-wrap:wrap; }
  header h1 { margin:0; font-size:16px; font-weight:600; }
  main { max-width:1280px; margin:0 auto; padding:20px; }
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; margin-bottom:18px; }
  .stat { background:var(--card); border:1px solid var(--border); border-radius:10px; padding:12px 14px; }
  .stat .label { color:var(--muted); font-size:12px; }
  .stat .val { font-size:20px; font-weight:600; margin-top:4px; }
  .toolbar { display:flex; gap:10px; margin-bottom:14px; flex-wrap:wrap; align-items:center; }
  input, select, button { font:inherit; color:var(--text); background:var(--card); border:1px solid var(--border); border-radius:8px; padding:7px 10px; }
  input:focus, select:focus { outline:none; border-color:var(--accent); }
  button { cursor:pointer; }
  button.primary { background:var(--accent); border-color:var(--accent); color:#fff; font-weight:500; }
  button.danger { border-color:var(--red); color:var(--red); }
  button:disabled { opacity:.5; cursor:not-allowed; }
  .table-wrap { overflow-x:auto; background:var(--card); border:1px solid var(--border); border-radius:10px; }
  table { width:100%; border-collapse:collapse; }
  th, td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--border); vertical-align:top; }
  th { color:var(--muted); font-weight:500; font-size:12px; text-transform:uppercase; letter-spacing:.03em; }
  tr:last-child td { border-bottom:none; }
  .sub { color:var(--muted); font-size:12px; margin-top:2px; }
  .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; text-transform:uppercase; }
  .b-free { background:#262b36; color:#cbd5e1; }
  .b-pro { background:#1e3a5f; color:#60a5fa; }
  .b-max { background:#3b2659; color:#c084fc; }
  .b-on { background:#143624; color:var(--green); }
  .b-off { background:#2a2224; color:var(--muted); }
  .modal-bg { position:fixed; inset:0; background:rgba(0,0,0,.65); display:none; align-items:center; justify-content:center; padding:16px; z-index:50; }
  .modal-bg.open { display:flex; }
  .modal { background:var(--card); border:1px solid var(--border); border-radius:12px; width:100%; max-width:620px; max-height:90vh; overflow:auto; padding:18px 20px; }
  .modal h2 { margin:0 0 4px; font-size:16px; }
  .tabs { display:flex; gap:6px; margin:14px 0; border-bottom:1px solid var(--border); padding-bottom:10px; }
  .tabs button.active { background:var(--accent); border-color:var(--accent); color:#fff; }
  .field { margin-bottom:12px; }
  .field label { display:block; font-size:12px; color:var(--muted); margin-bottom:4px; }
  .field input[type="text"], .field input[type="password"], .field input[type="number"], .field input[type="date"], .field select { width:100%; }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  .check { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
  .toast { position:fixed; bottom:18px; right:18px; background:#1f2937; border:1px solid var(--border); padding:10px 14px; border-radius:8px; display:none; z-index:100; }
  .login { max-width:360px; margin:12vh auto; background:var(--card); border:1px solid var(--border); border-radius:12px; padding:20px; }
  .err { color:var(--red); font-size:12px; margin-top:6px; }
</style>
</head>
<body>
<div id="loginView" class="login" style="display:none">
  <h2 style="margin-top:0">GymKarta Admin</h2>
  <div class="field">
    <label>Admin Secret</label>
    <input id="secretInput" type="password" placeholder="Enter ADMIN_SECRET" />
  </div>
  <button class="primary" style="width:100%" onclick="doLogin()">Sign In</button>
  <div id="loginErr" class="err"></div>
</div>

<div id="appView" style="display:none">
  <header>
    <h1>GymKarta Client Dashboard</h1>
    <div class="row">
      <label class="sub" for="rateInput">₹ / template:</label>
      <input id="rateInput" type="number" step="0.01" min="0" style="width:82px" oninput="render()" />
      <button onclick="loadGyms()">Refresh</button>
      <button onclick="logout()">Sign Out</button>
    </div>
  </header>
  <main>
    <div class="stats" id="stats"></div>
    <div class="toolbar">
      <input id="searchInput" type="text" placeholder="Search gym, owner, phone..." style="min-width:240px;flex:1" oninput="render()" />
      <select id="planFilter" onchange="render()">
        <option value="all">All Plans</option>
        <option value="free">Free</option>
        <option value="pro">Pro</option>
        <option value="max">Max</option>
        <option value="wa">WhatsApp Active</option>
      </select>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Gym</th>
            <th>Plan</th>
            <th>Size</th>
            <th>WhatsApp</th>
            <th>WA This Month</th>
            <th></th>
          </tr>
        </thead>
        <tbody id="tbody"></tbody>
      </table>
    </div>
  </main>
</div>

<div class="modal-bg" id="modalBg" onclick="if(event.target===this)closeModal()">
  <div class="modal">
    <div class="row" style="justify-content:space-between">
      <div>
        <h2 id="mTitle"></h2>
        <div class="sub" id="mSub"></div>
      </div>
      <button onclick="closeModal()">Close</button>
    </div>
    <div class="tabs">
      <button id="tPlan" class="active" onclick="setTab('plan')">Plan</button>
      <button id="tWa" onclick="setTab('wa')">Meta / WhatsApp</button>
      <button id="tUsage" onclick="setTab('usage')">WA Billing</button>
      <button id="tOps" onclick="setTab('ops')">Flags &amp; Logs</button>
    </div>
    <div id="tabBody"></div>
  </div>
</div>

<div class="toast" id="toast"></div>

<script>
const SKEY = "gk_admin_secret";
let gyms = [];
let currentGym = null;
let currentTab = "plan";

const $ = (id) => document.getElementById(id);
const secret = () => sessionStorage.getItem(SKEY) || "";
const fmtInr = (n) => "₹" + Number(n || 0).toFixed(2);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(window._tt);
  window._tt = setTimeout(() => (el.style.display = "none"), 2800);
}

async function api(path, opts = {}) {
  const res = await fetch("/api/admin" + path, {
    ...opts,
    headers: { "Content-Type": "application/json", "x-admin-secret": secret(), ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
  return data;
}

async function doLogin() {
  const val = $("secretInput").value.trim();
  if (!val) return;
  sessionStorage.setItem(SKEY, val);
  $("loginErr").textContent = "";
  try {
    await loadGyms();
    $("loginView").style.display = "none";
    $("appView").style.display = "block";
  } catch (e) {
    sessionStorage.removeItem(SKEY);
    $("loginErr").textContent = e.message;
  }
}

function logout() {
  sessionStorage.removeItem(SKEY);
  $("appView").style.display = "none";
  $("loginView").style.display = "block";
  $("secretInput").value = "";
}

async function loadGyms() {
  const data = await api("/gyms");
  gyms = data.gyms || [];
  if (!$("rateInput").value) $("rateInput").value = String(data.defaultRateInr ?? 0.15);
  render();
}

function render() {
  const rate = Math.max(0, Number($("rateInput").value) || 0);
  const q = $("searchInput").value.trim().toLowerCase();
  const pf = $("planFilter").value;

  const filtered = gyms.filter((g) => {
    if (pf === "wa" && !g.whatsapp.active) return false;
    if (["free", "pro", "max"].includes(pf) && g.plan.effective !== pf) return false;
    if (!q) return true;
    return [g.name, g.ownerName, g.ownerPhone, g.contactNumber, g.email].some((v) =>
      String(v || "").toLowerCase().includes(q)
    );
  });

  const paid = gyms.filter((g) => g.plan.effective !== "free").length;
  const waOn = gyms.filter((g) => g.whatsapp.active).length;
  const monthTpl = gyms.reduce((s, g) => s + g.usage.thisMonth.templates, 0);
  const allTpl = gyms.reduce((s, g) => s + g.usage.allTime.templates, 0);

  $("stats").innerHTML = [
    ["Total Gyms", gyms.length],
    ["Paid (Pro / Max)", paid],
    ["WhatsApp Active", waOn],
    ["WA This Month", monthTpl + " (" + fmtInr(monthTpl * rate) + ")"],
    ["WA All-Time", allTpl + " (" + fmtInr(allTpl * rate) + ")"],
  ].map(([l, v]) => '<div class="stat"><div class="label">' + l + '</div><div class="val">' + v + '</div></div>').join("");

  $("tbody").innerHTML = filtered.map((g) => {
    const exp = g.plan.expiresAt ? "exp " + new Date(g.plan.expiresAt).toLocaleDateString() : "no expiry";
    const mCost = fmtInr(g.usage.thisMonth.templates * rate);
    return \`<tr>
      <td><strong>\${esc(g.name)}</strong><div class="sub">\${esc(g.ownerName || "-")} · \${esc(g.ownerPhone || "-")}</div></td>
      <td><span class="badge b-\${g.plan.effective}">\${g.plan.effective}</span><div class="sub">\${exp}</div></td>
      <td>\${g.counts.members} members<div class="sub">\${g.counts.staff} staff · \${g.counts.devices} bio</div></td>
      <td><span class="badge \${g.whatsapp.active ? "b-on" : "b-off"}">\${g.whatsapp.active ? "active" : "off"}</span><div class="sub">\${esc(g.whatsapp.phoneNumberId || "not set")}</div></td>
      <td style="cursor:pointer" onclick="openModal('\${g.id}','usage')" title="Click to view all past months"><strong>\${mCost}</strong> <span class="sub">(\${g.usage.thisMonth.templates} tpl)</span><div class="sub">fail: \${g.usage.thisMonth.failed} · <span style="color:var(--accent)">Past months</span></div></td>
      <td style="text-align:right"><button onclick="openModal('\${g.id}')">Manage</button></td>
    </tr>\`;
  }).join("") || '<tr><td colspan="6" class="sub" style="text-align:center;padding:24px">No gyms match</td></tr>';
}

function openModal(id, tab) {
  currentGym = gyms.find((g) => g.id === id);
  if (!currentGym) return;
  $("mTitle").textContent = currentGym.name;
  $("mSub").textContent = (currentGym.ownerName || "Owner") + " · " + (currentGym.ownerPhone || "") + " · " + currentGym.id;
  $("modalBg").classList.add("open");
  setTab(tab || "plan");
}

function closeModal() {
  $("modalBg").classList.remove("open");
  currentGym = null;
}

function setTab(tab) {
  currentTab = tab;
  ["Plan", "Wa", "Usage", "Ops"].forEach((t) => $("t" + t).classList.toggle("active", t.toLowerCase() === tab));
  const g = currentGym;
  if (tab === "plan") {
    const expVal = g.plan.expiresAt ? new Date(g.plan.expiresAt).toISOString().slice(0, 10) : "";
    $("tabBody").innerHTML = \`
      <div class="field">
        <label>Plan (upgrade or downgrade anytime)</label>
        <select id="pPlan">
          <option value="free" \${g.plan.stored==="free"?"selected":""}>Free</option>
          <option value="pro" \${g.plan.stored==="pro"?"selected":""}>Pro (WhatsApp, Staff, Reports)</option>
          <option value="max" \${g.plan.stored==="max"?"selected":""}>Max (All + Biometric)</option>
        </select>
      </div>
      <div class="field">
        <label>Expiry Date (leave blank for no expiry)</label>
        <input id="pExp" type="date" value="\${expVal}" />
      </div>
      <div class="row" style="margin-bottom:14px">
        <button onclick="$('pExp').value=''">No expiry</button>
        <button onclick="setTrialDays(7)">+7d</button>
        <button onclick="setTrialDays(14)">+14d</button>
        <button onclick="setTrialDays(30)">+30d</button>
      </div>
      <button class="primary" onclick="savePlan()">Save Plan</button>
    \`;
  } else if (tab === "wa") {
    const w = g.whatsapp;
    $("tabBody").innerHTML = \`
      <label class="check"><input id="wActive" type="checkbox" \${w.active?"checked":""} /> WhatsApp Active</label>
      <div class="field"><label>Meta Phone Number ID</label><input id="wPhoneId" type="text" value="\${esc(w.phoneNumberId)}" /></div>
      <div class="field"><label>Meta Access Token \${w.hasAccessToken ? "(saved: " + esc(w.accessTokenMasked) + " — leave blank to keep)" : "(not set)"}</label><input id="wToken" type="password" placeholder="Paste new token to update" /></div>
      <div class="field"><label>Header Image URL</label><input id="wImg" type="text" value="\${esc(w.headerImageUrl)}" /></div>
      <div class="field"><label>Reminder Days Before Expiry</label>
        <select id="wDays">\${[1,2,3,5,7].map((d) => '<option value="'+d+'" '+(w.reminderDays===d?'selected':'')+'>'+d+' day(s)</option>').join("")}</select>
      </div>
      <label class="check"><input id="wOnb" type="checkbox" \${w.sendOnOnboarding?"checked":""} /> Send on Onboarding</label>
      <label class="check"><input id="wRen" type="checkbox" \${w.sendOnRenewal?"checked":""} /> Send on Renewal</label>
      <label class="check"><input id="wExp" type="checkbox" \${w.sendOnExpiry?"checked":""} /> Send on Expiry</label>
      <label class="check"><input id="wRem" type="checkbox" \${w.sendOnReminder?"checked":""} /> Send Reminder</label>
      <button class="primary" onclick="saveWa()">Save Meta / WhatsApp</button>
    \`;
  } else if (tab === "usage") {
    const rate = Math.max(0, Number($("rateInput").value) || 0);
    const months = g.usage.months || [];
    const rowsHtml = months.length
      ? months.map((m) => \`<tr>
          <td><strong>\${esc(m.month)}</strong>\${m.month === g.usage.currentMonth ? ' <span class="badge b-on">this mo</span>' : ""}</td>
          <td>\${m.templates}</td>
          <td class="sub">\${m.failed}</td>
          <td><strong>\${fmtInr(m.templates * rate)}</strong></td>
        </tr>\`).join("")
      : '<tr><td colspan="4" class="sub" style="text-align:center;padding:16px">No outbound WhatsApp messages yet</td></tr>';
    $("tabBody").innerHTML = \`
      <div class="sub" style="margin-bottom:10px">Billable templates (sent / delivered / read) by month (IST) at ₹\${rate}/tpl. Failed messages are not billed.</div>
      <table>
        <thead><tr><th>Month</th><th>Templates</th><th>Failed</th><th>Est. Cost</th></tr></thead>
        <tbody>\${rowsHtml}</tbody>
        <tfoot><tr><td><strong>All-Time</strong></td><td><strong>\${g.usage.allTime.templates}</strong></td><td class="sub">\${g.usage.allTime.failed}</td><td><strong>\${fmtInr(g.usage.allTime.templates * rate)}</strong></td></tr></tfoot>
      </table>
    \`;
  } else {
    $("tabBody").innerHTML = \`
      <label class="check"><input id="fAtt" type="checkbox" \${g.attendanceEnabled?"checked":""} onchange="saveFlags()" /> Attendance Enabled</label>
      <label class="check"><input id="fReqPhone" type="checkbox" \${g.requireClientPhone!==false?"checked":""} onchange="saveFlags()" /> Require Client Phone Number</label>
      <h3 style="font-size:13px;margin:14px 0 8px;color:var(--muted)">Recent Outbound WhatsApp Logs (last 30)</h3>
      <div id="logsBox" class="sub">Loading...</div>
      <div style="margin-top:20px;padding-top:14px;border-top:1px solid var(--border)">
        <h3 style="font-size:13px;margin:0 0 6px;color:var(--red)">Danger Zone</h3>
        <div class="sub" style="margin-bottom:8px">Permanently delete <strong>\${esc(g.name)}</strong> and all its members, memberships, payments, staff, devices, and logs. Cannot be undone.</div>
        <div class="field"><label>Type gym name to confirm</label><input id="delConfirm" type="text" placeholder="\${esc(g.name)}" /></div>
        <button style="background:var(--red);border-color:var(--red);color:#fff" onclick="deleteGym()">Delete Gym &amp; All Data</button>
      </div>
    \`;
    loadLogs(g.id);
  }
}

function setTrialDays(d) {
  const dt = new Date(Date.now() + d * 86400000);
  $("pExp").value = dt.toISOString().slice(0, 10);
}

async function savePlan() {
  try {
    const plan = $("pPlan").value;
    const exp = $("pExp").value;
    const body = { plan, expiresAt: exp ? new Date(exp + "T23:59:59Z").toISOString() : null };
    const res = await api("/gyms/" + currentGym.id + "/plan", { method: "PATCH", body: JSON.stringify(body) });
    currentGym.plan = res.plan;
    render();
    toast("Plan updated to " + res.plan.effective.toUpperCase());
  } catch (e) { toast("Error: " + e.message); }
}

async function saveWa() {
  try {
    const body = {
      active: $("wActive").checked,
      phoneNumberId: $("wPhoneId").value,
      accessToken: $("wToken").value,
      headerImageUrl: $("wImg").value,
      reminderDays: Number($("wDays").value),
      sendOnOnboarding: $("wOnb").checked,
      sendOnRenewal: $("wRen").checked,
      sendOnExpiry: $("wExp").checked,
      sendOnReminder: $("wRem").checked,
    };
    const res = await api("/gyms/" + currentGym.id + "/whatsapp", { method: "PATCH", body: JSON.stringify(body) });
    currentGym.whatsapp = res.whatsapp;
    render();
    toast("WhatsApp settings saved");
    setTab("wa");
  } catch (e) { toast("Error: " + e.message); }
}

async function saveFlags() {
  try {
    const res = await api("/gyms/" + currentGym.id + "/flags", {
      method: "PATCH",
      body: JSON.stringify({
        attendanceEnabled: $("fAtt").checked,
        requireClientPhone: $("fReqPhone").checked,
      }),
    });
    currentGym.attendanceEnabled = res.attendanceEnabled;
    currentGym.requireClientPhone = res.requireClientPhone;
    toast("Settings saved");
  } catch (e) { toast("Error: " + e.message); }
}

async function deleteGym() {
  const g = currentGym;
  if (!g) return;
  const typed = ($("delConfirm")?.value || "").trim();
  if (typed !== g.name.trim()) {
    toast("Type the exact gym name to confirm deletion");
    return;
  }
  try {
    await api("/gyms/" + g.id, { method: "DELETE" });
    gyms = gyms.filter((x) => x.id !== g.id);
    closeModal();
    render();
    toast("Deleted " + g.name + " and all its data");
  } catch (e) { toast("Error: " + e.message); }
}

async function loadLogs(id) {
  try {
    const data = await api("/gyms/" + id + "/messages");
    const rows = data.messages || [];
    if (!rows.length) { $("logsBox").textContent = "No outbound WhatsApp messages yet."; return; }
    $("logsBox").innerHTML = '<table><thead><tr><th>Time</th><th>Phone</th><th>Template</th><th>Status</th></tr></thead><tbody>' +
      rows.map((m) => \`<tr>
        <td class="sub">\${new Date(m.sentAt).toLocaleString()}</td>
        <td>\${esc(m.phone || "-")}</td>
        <td>\${esc(m.template || "chat reply")}</td>
        <td>\${esc(m.status)}\${m.errorMessage ? '<div class="err">' + esc(m.errorCode || "") + " " + esc(m.errorMessage) + '</div>' : ""}</td>
      </tr>\`).join("") + '</tbody></table>';
  } catch (e) { $("logsBox").textContent = "Error: " + e.message; }
}

$("secretInput").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
if (secret()) {
  loadGyms().then(() => { $("appView").style.display = "block"; }).catch(() => { logout(); });
} else {
  $("loginView").style.display = "block";
}
</script>
</body>
</html>`;
