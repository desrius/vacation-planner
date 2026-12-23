import {
  calendar,
  calendarAudit,
  calendarInvitation,
  calendarMember,
  calendarYear,
  personalYearSettings,
  schema,
  user as plannerUser,
  type CalendarRole,
  type VacationPlanState
} from "@vacation-planner/database";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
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

type CalendarDatabase = ReturnType<typeof drizzle<typeof schema>>;
type CalendarSummary = typeof calendar.$inferSelect & { role: CalendarRole };

const YEARS = [2027, 2028, 2029, 2030];
const INVITATION_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;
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

    const now = new Date();
    await db.insert(plannerUser).values({
      id: payload.sub,
      platformUserId: payload.sub,
      email: payload.email,
      name: payload.name,
      emailVerified: payload.emailVerified === true,
      createdAt: now,
      updatedAt: now
    });
    await ensurePersonalCalendar(db, { id: payload.sub, name: payload.name, email: payload.email });
    return { id: payload.sub, name: payload.name, email: payload.email };
  } catch {
    return null;
  }
}

async function ensurePersonalCalendar(db: CalendarDatabase, user: AuthenticatedUser) {
  const id = `personal:${user.id}`;
  const now = new Date();
  await db.insert(calendar).values({
    id,
    name: "Mein Kalender",
    ownerId: user.id,
    personal: true,
    createdAt: now,
    updatedAt: now
  }).onConflictDoNothing();
  await db.insert(calendarMember).values({
    calendarId: id,
    userId: user.id,
    role: "owner",
    createdAt: now
  }).onConflictDoNothing();
  return id;
}

function validPlan(value: unknown, year: number): value is VacationPlanState {
  if (!value || typeof value !== "object") return false;
  const plan = value as Record<string, unknown>;
  const regions = ["nrw", "nds", "both"];
  const views = ["year-list", "all-months", "single-month"];
  const modes = ["vacation", "overtime", "unpaid", "remove"];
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
        booking === "unpaid" ||
        (booking !== null &&
          typeof booking === "object" &&
          !Array.isArray(booking) &&
          ["vacation", "overtime", "unpaid"].includes(Reflect.get(booking, "type")) &&
          (Reflect.get(booking, "duration") === 0.5 || Reflect.get(booking, "duration") === 1));
      return validDate(date) && validBooking;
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

async function getCalendarAccess(
  db: CalendarDatabase,
  calendarId: string,
  userId: string
): Promise<CalendarSummary | null> {
  const [result] = await db
    .select({ calendar, role: calendarMember.role })
    .from(calendar)
    .innerJoin(calendarMember, and(
      eq(calendarMember.calendarId, calendar.id),
      eq(calendarMember.userId, userId)
    ))
    .where(eq(calendar.id, calendarId))
    .limit(1);
  return result ? { ...result.calendar, role: result.role } : null;
}

function changedDates(
  previous: VacationPlanState | null,
  next: VacationPlanState
) {
  const previousBookings = previous?.bookings ?? {};
  const previousNotes = previous?.notes ?? {};
  const dates = new Set([
    ...Object.keys(previousBookings),
    ...Object.keys(next.bookings),
    ...Object.keys(previousNotes),
    ...Object.keys(next.notes)
  ]);
  return [...dates].filter((date) =>
    JSON.stringify(previousBookings[date]) !== JSON.stringify(next.bookings[date]) ||
    JSON.stringify(previousNotes[date]) !== JSON.stringify(next.notes[date])
  ).sort();
}

async function loadYear(db: CalendarDatabase, calendarId: string, year: number) {
  const [saved] = await db
    .select({
      state: calendarYear.state,
      revision: calendarYear.revision,
      updatedAt: calendarYear.updatedAt,
      updatedBy: plannerUser.name,
      updatedById: plannerUser.id
    })
    .from(calendarYear)
    .innerJoin(plannerUser, eq(plannerUser.id, calendarYear.updatedByUserId))
    .where(and(eq(calendarYear.calendarId, calendarId), eq(calendarYear.year, year)))
    .limit(1);
  const audits = await db
    .select({
      id: calendarAudit.id,
      revision: calendarAudit.revision,
      changedDates: calendarAudit.changedDates,
      actorId: plannerUser.id,
      actorName: plannerUser.name,
      createdAt: calendarAudit.createdAt
    })
    .from(calendarAudit)
    .innerJoin(plannerUser, eq(plannerUser.id, calendarAudit.actorUserId))
    .where(and(eq(calendarAudit.calendarId, calendarId), eq(calendarAudit.year, year)))
    .orderBy(desc(calendarAudit.revision))
    .limit(20);
  return {
    plan: saved?.state ?? null,
    revision: saved?.revision ?? 0,
    updatedAt: saved?.updatedAt ?? null,
    updatedBy: saved?.updatedBy ?? null,
    updatedById: saved?.updatedById ?? null,
    changes: audits
  };
}

app.get("/api/calendars", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const db = drizzle(c.env.DB, { schema });
  await ensurePersonalCalendar(db, user);

  const rows = await db
    .select({ calendar, role: calendarMember.role })
    .from(calendarMember)
    .innerJoin(calendar, eq(calendar.id, calendarMember.calendarId))
    .where(eq(calendarMember.userId, user.id))
    .orderBy(desc(calendar.personal), calendar.name);
  const invitations = await db
    .select({
      id: calendarInvitation.id,
      role: calendarInvitation.role,
      calendarName: calendar.name,
      inviterName: plannerUser.name,
      expiresAt: calendarInvitation.expiresAt
    })
    .from(calendarInvitation)
    .innerJoin(calendar, eq(calendar.id, calendarInvitation.calendarId))
    .innerJoin(plannerUser, eq(plannerUser.id, calendarInvitation.invitedByUserId))
    .where(and(
      eq(calendarInvitation.email, user.email.toLowerCase()),
      isNull(calendarInvitation.acceptedAt),
      isNull(calendarInvitation.revokedAt),
      gt(calendarInvitation.expiresAt, new Date())
    ));
  return c.json({
    calendars: rows.map((row) => ({ ...row.calendar, role: row.role })),
    invitations
  });
});

app.post("/api/calendars", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const body = await c.req.json().catch(() => null) as { name?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 80) return c.json({ error: "Der Kalendername muss 1–80 Zeichen lang sein." }, 422);

  const db = drizzle(c.env.DB, { schema });
  const now = new Date();
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(calendar).values({ id, name, ownerId: user.id, personal: false, createdAt: now, updatedAt: now }),
    db.insert(calendarMember).values({ calendarId: id, userId: user.id, role: "owner", createdAt: now })
  ]);
  return c.json({ calendar: { id, name, ownerId: user.id, personal: false, role: "owner" } }, 201);
});

app.get("/api/calendars/:calendarId/members", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const db = drizzle(c.env.DB, { schema });
  const access = await getCalendarAccess(db, c.req.param("calendarId"), user.id);
  if (!access) return c.json({ error: "Kalender nicht gefunden" }, 404);
  const members = await db
    .select({
      id: plannerUser.id,
      name: plannerUser.name,
      email: plannerUser.email,
      role: calendarMember.role
    })
    .from(calendarMember)
    .innerJoin(plannerUser, eq(plannerUser.id, calendarMember.userId))
    .where(eq(calendarMember.calendarId, access.id))
    .orderBy(calendarMember.createdAt);
  const invitations = access.role === "owner"
    ? await db
        .select({
          id: calendarInvitation.id,
          email: calendarInvitation.email,
          role: calendarInvitation.role,
          expiresAt: calendarInvitation.expiresAt
        })
        .from(calendarInvitation)
        .where(and(
          eq(calendarInvitation.calendarId, access.id),
          isNull(calendarInvitation.acceptedAt),
          isNull(calendarInvitation.revokedAt),
          gt(calendarInvitation.expiresAt, new Date())
        ))
    : [];
  return c.json({ members, invitations });
});

app.post("/api/calendars/:calendarId/invitations", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const db = drizzle(c.env.DB, { schema });
  const access = await getCalendarAccess(db, c.req.param("calendarId"), user.id);
  if (!access || access.role !== "owner" || access.personal) {
    return c.json({ error: "Nur die Eigentümerperson kann diesen Kalender teilen." }, 403);
  }
  const body = await c.req.json().catch(() => null) as { email?: unknown; role?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body?.role === "viewer" ? "viewer" : body?.role === "editor" ? "editor" : null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !role) {
    return c.json({ error: "Gültige E-Mail-Adresse und Rolle erforderlich." }, 422);
  }
  if (email === user.email.toLowerCase()) return c.json({ error: "Du bist bereits Mitglied dieses Kalenders." }, 422);
  const [member] = await db
    .select({ id: plannerUser.id })
    .from(plannerUser)
    .innerJoin(calendarMember, eq(calendarMember.userId, plannerUser.id))
    .where(and(eq(plannerUser.email, email), eq(calendarMember.calendarId, access.id)))
    .limit(1);
  if (member) return c.json({ error: "Diese Person ist bereits Mitglied." }, 409);
  const [pending] = await db
    .select({ id: calendarInvitation.id })
    .from(calendarInvitation)
    .where(and(
      eq(calendarInvitation.calendarId, access.id),
      eq(calendarInvitation.email, email),
      isNull(calendarInvitation.acceptedAt),
      isNull(calendarInvitation.revokedAt),
      gt(calendarInvitation.expiresAt, new Date())
    ))
    .limit(1);
  if (pending) return c.json({ error: "Für diese Adresse besteht bereits eine offene Einladung." }, 409);

  const now = new Date();
  const id = crypto.randomUUID();
  await db.insert(calendarInvitation).values({
    id,
    calendarId: access.id,
    invitedByUserId: user.id,
    email,
    role,
    createdAt: now,
    expiresAt: new Date(now.getTime() + INVITATION_LIFETIME_MS)
  });
  return c.json({ invitation: { id, email, role, expiresAt: new Date(now.getTime() + INVITATION_LIFETIME_MS) } }, 201);
});

app.delete("/api/calendars/:calendarId/invitations/:invitationId", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const db = drizzle(c.env.DB, { schema });
  const access = await getCalendarAccess(db, c.req.param("calendarId"), user.id);
  if (!access || access.role !== "owner") return c.json({ error: "Keine Berechtigung" }, 403);
  const [updated] = await db
    .update(calendarInvitation)
    .set({ revokedAt: new Date() })
    .where(and(
      eq(calendarInvitation.id, c.req.param("invitationId")),
      eq(calendarInvitation.calendarId, access.id),
      isNull(calendarInvitation.acceptedAt),
      isNull(calendarInvitation.revokedAt)
    ))
    .returning({ id: calendarInvitation.id });
  if (!updated) return c.json({ error: "Einladung nicht gefunden" }, 404);
  return c.body(null, 204);
});

app.post("/api/invitations/:invitationId/accept", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const db = drizzle(c.env.DB, { schema });
  const [invitation] = await db
    .select()
    .from(calendarInvitation)
    .where(and(
      eq(calendarInvitation.id, c.req.param("invitationId")),
      eq(calendarInvitation.email, user.email.toLowerCase()),
      isNull(calendarInvitation.acceptedAt),
      isNull(calendarInvitation.revokedAt),
      gt(calendarInvitation.expiresAt, new Date())
    ))
    .limit(1);
  if (!invitation) return c.json({ error: "Einladung nicht verfügbar." }, 404);
  const now = new Date();
  await db.batch([
    db.insert(calendarMember).values({
      calendarId: invitation.calendarId,
      userId: user.id,
      role: invitation.role,
      createdAt: now
    }).onConflictDoUpdate({ target: [calendarMember.calendarId, calendarMember.userId], set: { role: invitation.role } }),
    db.update(calendarInvitation).set({ acceptedAt: now }).where(eq(calendarInvitation.id, invitation.id))
  ]);
  return c.json({ calendarId: invitation.calendarId });
});

app.get("/api/personal-settings/:year", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const year = Number(c.req.param("year"));
  if (!YEARS.includes(year)) return c.json({ error: "Ungültiges Kalenderjahr" }, 400);
  const db = drizzle(c.env.DB, { schema });
  const [settings] = await db.select().from(personalYearSettings)
    .where(and(eq(personalYearSettings.userId, user.id), eq(personalYearSettings.year, year)))
    .limit(1);
  return c.json({ unpaidDailyCostCents: settings?.unpaidDailyCostCents ?? null });
});

app.put("/api/personal-settings/:year", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const year = Number(c.req.param("year"));
  if (!YEARS.includes(year)) return c.json({ error: "Ungültiges Kalenderjahr" }, 400);
  const body = await c.req.json().catch(() => null) as { unpaidDailyCostCents?: unknown } | null;
  const cents = body?.unpaidDailyCostCents;
  if (typeof cents !== "number" || !Number.isSafeInteger(cents) || cents < 0 || cents > 100000000) {
    return c.json({ error: "Ungültige Kosten pro Tag" }, 422);
  }
  const db = drizzle(c.env.DB, { schema });
  await db.insert(personalYearSettings).values({ userId: user.id, year, unpaidDailyCostCents: cents })
    .onConflictDoUpdate({
      target: [personalYearSettings.userId, personalYearSettings.year],
      set: { unpaidDailyCostCents: cents }
    });
  return c.json({ unpaidDailyCostCents: cents });
});

app.get("/api/calendars/:calendarId/years/:year", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const year = Number(c.req.param("year"));
  if (!YEARS.includes(year)) return c.json({ error: "Ungültiges Kalenderjahr" }, 400);
  const db = drizzle(c.env.DB, { schema });
  const access = await getCalendarAccess(db, c.req.param("calendarId"), user.id);
  if (!access) return c.json({ error: "Kalender nicht gefunden" }, 404);
  return c.json({ calendar: access, ...(await loadYear(db, access.id, year)) });
});

app.put("/api/calendars/:calendarId/years/:year", async (c) => {
  const user = await requireUser(c);
  if (!user) return c.json({ error: "Nicht angemeldet" }, 401);
  const year = Number(c.req.param("year"));
  if (!YEARS.includes(year)) return c.json({ error: "Ungültiges Kalenderjahr" }, 400);
  const db = drizzle(c.env.DB, { schema });
  const access = await getCalendarAccess(db, c.req.param("calendarId"), user.id);
  if (!access) return c.json({ error: "Kalender nicht gefunden" }, 404);
  if (access.role === "viewer") return c.json({ error: "Dieser Kalender ist schreibgeschützt." }, 403);

  const body = await c.req.json().catch(() => null) as { plan?: unknown; revision?: unknown } | null;
  if (!validPlan(body?.plan, year) || !Number.isInteger(body?.revision) || Number(body?.revision) < 0) {
    return c.json({ error: "Ungültige Planungsdaten" }, 422);
  }
  const requestedRevision = Number(body.revision);
  const nextPlan = body.plan;
  const [current] = await db
    .select()
    .from(calendarYear)
    .where(and(eq(calendarYear.calendarId, access.id), eq(calendarYear.year, year)))
    .limit(1);
  const actualRevision = current?.revision ?? 0;
  if (actualRevision !== requestedRevision) {
    return c.json({
      error: "Der Kalender wurde inzwischen geändert.",
      current: await loadYear(db, access.id, year)
    }, 409);
  }

  const nextRevision = actualRevision + 1;
  const now = new Date();
  let updated: boolean;
  if (current) {
    const changed = await db
      .update(calendarYear)
      .set({
        state: nextPlan,
        revision: nextRevision,
        updatedByUserId: user.id,
        updatedAt: now
      })
      .where(and(
        eq(calendarYear.calendarId, access.id),
        eq(calendarYear.year, year),
        eq(calendarYear.revision, requestedRevision)
      ))
      .returning({ revision: calendarYear.revision });
    updated = changed.length > 0;
  } else {
    const inserted = await db
      .insert(calendarYear)
      .values({
        calendarId: access.id,
        year,
        state: nextPlan,
        revision: nextRevision,
        updatedByUserId: user.id,
        updatedAt: now
      })
      .onConflictDoNothing()
      .returning({ revision: calendarYear.revision });
    updated = inserted.length > 0;
  }
  if (!updated) {
    return c.json({
      error: "Der Kalender wurde inzwischen geändert.",
      current: await loadYear(db, access.id, year)
    }, 409);
  }

  await db.insert(calendarAudit).values({
    id: crypto.randomUUID(),
    calendarId: access.id,
    year,
    actorUserId: user.id,
    revision: nextRevision,
    changedDates: changedDates(current?.state ?? null, nextPlan),
    createdAt: now
  });
  await db.update(calendar).set({ updatedAt: now }).where(eq(calendar.id, access.id));
  return c.json({ plan: nextPlan, revision: nextRevision, updatedAt: now, updatedBy: user.name, updatedById: user.id });
});

app.get("/api/health", (c) => c.json({ ok: true }));
app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
