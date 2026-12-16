import { schema, user as plannerUser, vacationPlan, type VacationPlanState } from "@vacation-planner/database";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono, type Context } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";

type Variables = {
  user: AuthenticatedUser;
};

type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  AUTH_URL: string;
};

type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
};

const YEARS = [2027, 2028, 2029, 2030];
type AppEnv = { Bindings: Bindings; Variables: Variables };
const app = new Hono<AppEnv>();
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

async function requireUser(c: Context<AppEnv>) {
  const authorization = c.req.header("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const issuer = c.env.AUTH_URL.replace(/\/+$/, "");
  const jwks = jwksCache.get(issuer) ?? createRemoteJWKSet(new URL(`${issuer}/api/auth/jwks`));
  jwksCache.set(issuer, jwks);

  try {
    const { payload } = await jwtVerify(authorization.slice("Bearer ".length), jwks, {
      issuer,
      audience: issuer,
      clockTolerance: 30
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.email !== "string"
    ) return null;

    const db = drizzle(c.env.DB, { schema });
    const [mappedUser] = await db
      .select()
      .from(plannerUser)
      .where(eq(plannerUser.platformUserId, payload.sub))
      .limit(1);
    if (mappedUser) return mappedUser;

    const [legacyUser] = await db
      .select()
      .from(plannerUser)
      .where(eq(plannerUser.id, payload.sub))
      .limit(1);
    if (legacyUser && legacyUser.email === payload.email) {
      await db
        .update(plannerUser)
        .set({ platformUserId: payload.sub })
        .where(eq(plannerUser.id, legacyUser.id));
      return { ...legacyUser, platformUserId: payload.sub };
    }

    await db.insert(plannerUser).values({
      id: payload.sub,
      platformUserId: payload.sub,
      email: payload.email,
      name: payload.name,
      emailVerified: payload.emailVerified === true,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    return { id: payload.sub, name: payload.name, email: payload.email };
  } catch {
    return null;
  }
}

function validPlan(value: unknown, year: number): value is VacationPlanState {
  if (!value || typeof value !== "object") return false;
  const plan = value as Record<string, unknown>;
  const regions = ["nrw", "nds", "both"];
  const views = ["year-list", "all-months", "single-month"];
  const modes = ["vacation", "overtime", "remove"];
  const bookingDurationValid = plan.bookingDuration === 0.5 || plan.bookingDuration === 1;

  if (
    typeof plan.vacationTotal !== "number" ||
    !Number.isFinite(plan.vacationTotal) ||
    plan.vacationTotal < 0 ||
    plan.vacationTotal > 366 ||
    typeof plan.overtimeTotal !== "number" ||
    !Number.isFinite(plan.overtimeTotal) ||
    plan.overtimeTotal < 0 ||
    plan.overtimeTotal > 10000 ||
    typeof plan.dailyHours !== "number" ||
    !Number.isFinite(plan.dailyHours) ||
    plan.dailyHours < 0.5 ||
    plan.dailyHours > 24 ||
    !regions.includes(String(plan.holidayRegion)) ||
    !regions.includes(String(plan.schoolVacationRegion)) ||
    !views.includes(String(plan.view)) ||
    !modes.includes(String(plan.mode)) ||
    !bookingDurationValid ||
    !Number.isInteger(plan.month) ||
    Number(plan.month) < 0 ||
    Number(plan.month) > 11 ||
    !plan.bookings ||
    typeof plan.bookings !== "object" ||
    Array.isArray(plan.bookings) ||
    (plan.notes !== undefined &&
      (!plan.notes || typeof plan.notes !== "object" || Array.isArray(plan.notes)))
  ) {
    return false;
  }

  const validDate = (date: string) =>
    date.startsWith(`${year}-`) && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const validBookings = Object.entries(plan.bookings as Record<string, unknown>).every(
    ([date, booking]) => {
      const validBooking =
        booking === "vacation" ||
        booking === "overtime" ||
        (booking !== null &&
          typeof booking === "object" &&
          !Array.isArray(booking) &&
          (Reflect.get(booking, "type") === "vacation" || Reflect.get(booking, "type") === "overtime") &&
          (Reflect.get(booking, "duration") === 0.5 || Reflect.get(booking, "duration") === 1));

      return (
        validDate(date) &&
        validBooking
      );
    }
  );
  const validNotes = Object.entries((plan.notes ?? {}) as Record<string, unknown>).every(
    ([date, note]) =>
      validDate(date) &&
      note !== null &&
      typeof note === "object" &&
      !Array.isArray(note) &&
      typeof Reflect.get(note, "title") === "string" &&
      String(Reflect.get(note, "title")).length <= 80 &&
      typeof Reflect.get(note, "text") === "string" &&
      String(Reflect.get(note, "text")).length <= 2000
  );

  return validBookings && validNotes;
}

app.get("/api/plans/:year", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);

  const year = Number(c.req.param("year"));
  if (!YEARS.includes(year)) return c.json({ error: "Ungültiges Kalenderjahr" }, 400);

  const db = drizzle(c.env.DB, { schema });
  const [plan] = await db
    .select({ state: vacationPlan.state })
    .from(vacationPlan)
    .where(and(eq(vacationPlan.userId, user.id), eq(vacationPlan.year, year)))
    .limit(1);

  return c.json({ plan: plan?.state ?? null });
});

app.put("/api/plans/:year", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);

  const year = Number(c.req.param("year"));
  if (!YEARS.includes(year)) return c.json({ error: "Ungültiges Kalenderjahr" }, 400);

  const body = await c.req.json().catch(() => null);
  if (!validPlan(body, year)) return c.json({ error: "Ungültige Planungsdaten" }, 422);

  const db = drizzle(c.env.DB, { schema });
  await db
    .insert(vacationPlan)
    .values({ userId: user.id, year, state: body, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [vacationPlan.userId, vacationPlan.year],
      set: { state: body, updatedAt: new Date() }
    });

  return c.json({ plan: body });
});

app.get("/api/health", (c) => c.json({ ok: true }));

app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
