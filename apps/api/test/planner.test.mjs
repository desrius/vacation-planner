import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import app from "../src/index.ts";
import { defaultPlan } from "../../web/src/calendar.ts";

test("unpaid bookings are shared but personal rates remain isolated per user and year", async () => {
  const sqlite = new DatabaseSync(":memory:");
  for (const migration of [
    "0000_chief_weapon_omega.sql",
    "0001_platform_user_id.sql",
    "0002_shared_calendars.sql",
    "0003_personal_year_settings.sql"
  ]) {
    sqlite.exec(readFileSync(new URL(`../../../migrations/${migration}`, import.meta.url), "utf8"));
  }
  sqlite.exec(`
    INSERT INTO user (id, name, email, platform_user_id, created_at, updated_at) VALUES
      ('owner', 'Owner', 'owner@example.test', 'owner', 1, 1),
      ('viewer', 'Viewer', 'viewer@example.test', 'viewer', 1, 1);
    INSERT INTO calendar (id, name, owner_id, personal, created_at, updated_at)
      VALUES ('shared', 'Shared', 'owner', 0, 1, 1);
    INSERT INTO calendar_member (calendar_id, user_id, role, created_at) VALUES
      ('shared', 'owner', 'owner', 1), ('shared', 'viewer', 'viewer', 1);
  `);
  const DB = {
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async raw() {
              const statement = sqlite.prepare(sql);
              statement.setReturnArrays(true);
              return statement.all(...params);
            },
            async all() {
              return { results: sqlite.prepare(sql).all(...params) };
            },
            async run() {
              return sqlite.prepare(sql).run(...params);
            }
          };
        }
      };
    }
  };
  const issuer = "https://auth.example.test";
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(publicKey), kid: "test", alg: "RS256", use: "sig" };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (String(input) === `${issuer}/api/auth/jwks`) {
      return Response.json({ keys: [jwk] });
    }
    return originalFetch(input, init);
  };
  try {
    async function token(id) {
      return new SignJWT({ name: id, email: `${id}@example.test` })
        .setProtectedHeader({ alg: "RS256", kid: "test" })
        .setSubject(id).setIssuer(issuer).setAudience(issuer)
        .setIssuedAt().setExpirationTime("5m").sign(privateKey);
    }
    const owner = await token("owner");
    const viewer = await token("viewer");
    const env = { DB, AUTH_URL: issuer, ASSETS: { fetch: () => new Response(null, { status: 404 }) } };
    async function request(path, bearer, method = "GET", body) {
      return app.request(path, {
        method,
        headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      }, env);
    }
    assert.equal((await request("/api/personal-settings/2027", "invalid")).status, 401);
    assert.equal((await request("/api/personal-settings/2027", owner, "PUT", { unpaidDailyCostCents: -1 })).status, 422);
    assert.equal((await request("/api/personal-settings/2027", owner, "PUT", { unpaidDailyCostCents: 12345 })).status, 200);
    assert.equal((await request("/api/personal-settings/2027", viewer, "PUT", { unpaidDailyCostCents: 5000 })).status, 200);
    assert.deepEqual(await (await request("/api/personal-settings/2027", owner)).json(), { unpaidDailyCostCents: 12345 });
    assert.deepEqual(await (await request("/api/personal-settings/2027", viewer)).json(), { unpaidDailyCostCents: 5000 });
    assert.deepEqual(await (await request("/api/personal-settings/2028", owner)).json(), { unpaidDailyCostCents: null });

    const plan = defaultPlan();
    plan.mode = "unpaid";
    plan.bookings["2027-01-04"] = { type: "unpaid", duration: 0.5 };
    assert.equal((await request("/api/calendars/shared/years/2027", owner, "PUT", { plan, revision: 0 })).status, 200);
    const shared = await (await request("/api/calendars/shared/years/2027", viewer)).json();
    assert.deepEqual(shared.plan.bookings["2027-01-04"], { type: "unpaid", duration: 0.5 });
    assert.equal(JSON.stringify(shared).includes("unpaidDailyCostCents"), false);
    assert.equal((await request("/api/calendars/shared/years/2027", viewer, "PUT", { plan, revision: 1 })).status, 403);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});
