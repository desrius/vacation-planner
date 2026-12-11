import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { authClient } from "./auth-client";
import {
  dateKey,
  dayLabel,
  defaultPlan,
  bookingDetails,
  formatNumber,
  hoursLabel,
  isBookable,
  MONTH_NAMES,
  parseKey,
  shortRegionLabel,
  visibleHoliday,
  visibleSchoolVacation,
  WEEKDAY_NAMES,
  YEARS,
  type CalendarView,
  type BookingDuration,
  type PlanState,
  type Region
} from "./calendar";

type SaveStatus = "loading" | "saved" | "saving" | "error";
type AuthMode = "login" | "register" | "forgot" | "reset" | "reset-complete";

async function authRequest(path: string, body: Record<string, string>) {
  const response = await fetch(`/api/auth/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) {
    throw new Error(payload.message || "Die Anfrage konnte nicht abgeschlossen werden.");
  }
  return payload;
}

function AuthScreen() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const resetToken = initialParams.get("token") || "";
  const [mode, setMode] = useState<AuthMode>(
    window.location.pathname === "/reset-password" || resetToken
      ? "reset"
      : "login"
  );
  const [error, setError] = useState(
    initialParams.get("error") ? "Der Link ist ungültig oder abgelaufen. Fordere bitte einen neuen an." : ""
  );
  const [requestSent, setRequestSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      if (mode === "forgot") {
        await authRequest("request-password-reset", {
          email: String(form.get("email"))
        });
        setRequestSent(true);
      } else if (mode === "reset") {
        const newPassword = String(form.get("password"));
        if (newPassword !== String(form.get("confirmPassword"))) {
          throw new Error("Die Passwörter stimmen nicht überein.");
        }
        if (!resetToken) throw new Error("Der Link zum Zurücksetzen ist ungültig.");
        await authRequest("reset-password", { token: resetToken, newPassword });
        window.history.replaceState(null, "", "/");
        setMode("reset-complete");
      } else {
        const email = String(form.get("email"));
        const password = String(form.get("password"));
        const result =
          mode === "login"
            ? await authClient.signIn.email({ email, password })
            : await authClient.signUp.email({ email, password, name: String(form.get("name")) });
        if (result.error) throw new Error(result.error.message || "Anmeldung fehlgeschlagen.");
      }
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Die Anfrage ist fehlgeschlagen.";
      setError(
        message.includes("could not be sent") || message.includes("not configured")
          ? "Der E-Mail-Dienst für die Passwortzurücksetzung ist derzeit nicht verfügbar."
          : message
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-intro" aria-label="Urlaubsplaner">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">U</span>
          <span>Urlaubsplaner</span>
        </div>
        <div className="auth-orb auth-orb-green" aria-hidden="true" />
        <div className="auth-orb auth-orb-orange" aria-hidden="true" />
        <div className="auth-hero-copy">
          <p className="eyebrow">Dein persönlicher Jahresplan</p>
          <h1>Mehr Freiheit.<br />Einfach geplant.</h1>
          <p>
            Urlaubstage, Überstunden und Feiertage an einem ruhigen Ort –
            für 2027 bis 2030.
          </p>
          <div className="auth-highlights">
            <span>✓ Automatisch gespeichert</span>
            <span>✓ Sicher nur für dich</span>
          </div>
        </div>
      </section>
      <section className="auth-card" aria-labelledby="auth-title">
        <p className="eyebrow">
          {mode === "forgot" ? "Passwort vergessen" : mode === "reset" ? "Sicher zurücksetzen" : mode === "reset-complete" ? "Alles erledigt" : mode === "login" ? "Willkommen zurück" : "Kostenloses Konto"}
        </p>
        <h2 id="auth-title">
          {mode === "forgot" ? "Link anfordern" : mode === "reset" ? "Neues Passwort" : mode === "reset-complete" ? "Passwort geändert" : mode === "login" ? "Anmelden" : "Konto erstellen"}
        </h2>
        {(mode === "login" || mode === "register") && (
          <div className="auth-tabs" role="group" aria-label="Anmeldeoption">
            <button className={mode === "login" ? "active" : ""} type="button" onClick={() => { setMode("login"); setError(""); }}>
              Anmelden
            </button>
            <button
              className={mode === "register" ? "active" : ""}
              type="button"
              onClick={() => { setMode("register"); setError(""); }}
            >
              Registrieren
            </button>
          </div>
        )}

        {mode === "reset-complete" ? (
          <div className="auth-success" role="status">
            <span aria-hidden="true">✓</span>
            <p>Dein neues Passwort wurde gespeichert. Du kannst dich jetzt anmelden.</p>
            <button className="button primary auth-submit" type="button" onClick={() => setMode("login")}>
              Zur Anmeldung
            </button>
          </div>
        ) : mode === "forgot" && requestSent ? (
          <div className="auth-success" role="status">
            <span aria-hidden="true">✓</span>
            <p>Falls ein Konto mit dieser E-Mail existiert, ist ein Link zum Zurücksetzen unterwegs.</p>
            <button className="button secondary auth-submit" type="button" onClick={() => { setRequestSent(false); setMode("login"); }}>
              Zurück zur Anmeldung
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
          {mode === "register" && (
            <label>
              <span>Name</span>
              <input name="name" autoComplete="name" required maxLength={100} placeholder="Dein Name" />
            </label>
          )}
          {mode !== "reset" && (
            <label>
              <span>E-Mail</span>
              <input name="email" type="email" autoComplete="email" required placeholder="du@example.de" />
            </label>
          )}
          {mode !== "forgot" && (
            <>
              <label>
                <span>{mode === "reset" ? "Neues Passwort" : "Passwort"}</span>
                <input
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={10}
                  placeholder="Mindestens 10 Zeichen"
                />
              </label>
              {mode === "reset" && (
                <label>
                  <span>Passwort bestätigen</span>
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                    placeholder="Passwort wiederholen"
                  />
                </label>
              )}
            </>
          )}
          {mode === "login" && (
            <button className="auth-link" type="button" onClick={() => { setMode("forgot"); setError(""); }}>
              Passwort vergessen?
            </button>
          )}
          {mode === "reset" && !resetToken && (
            <p className="form-error" role="alert">Dieser Link ist unvollständig. Fordere bitte einen neuen an.</p>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary auth-submit" disabled={pending || (mode === "reset" && !resetToken)}>
            {pending ? "Bitte warten …" : mode === "forgot" ? "Link senden" : mode === "reset" ? "Passwort speichern" : mode === "login" ? "Anmelden" : "Konto erstellen"}
          </button>
          {(mode === "forgot" || mode === "reset") && (
            <button className="auth-link auth-back" type="button" onClick={() => { setMode("login"); setError(""); window.history.replaceState(null, "", "/"); }}>
              Zurück zur Anmeldung
            </button>
          )}
          </form>
        )}
        <p className="auth-note">Deine Planung wird automatisch deinem Konto zugeordnet.</p>
      </section>
    </main>
  );
}

type PlannerProps = {
  user: { name: string; email: string };
};

function Planner({ user }: PlannerProps) {
  const [year, setYear] = useState<number>(YEARS[0]);
  const [plan, setPlan] = useState<PlanState>(defaultPlan);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("loading");
  const [toast, setToast] = useState("");
  const loadedYear = useRef<number | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }

  useEffect(() => {
    let cancelled = false;
    loadedYear.current = null;
    setSaveStatus("loading");
    fetch(`/api/plans/${year}`, { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Plan konnte nicht geladen werden.");
        return response.json() as Promise<{ plan: PlanState | null }>;
      })
      .then(({ plan: savedPlan }) => {
        if (cancelled) return;
        setPlan(
          savedPlan
            ? {
                ...defaultPlan(),
                ...savedPlan,
                bookingDuration: savedPlan.bookingDuration === 0.5 ? 0.5 : 1
              }
            : defaultPlan()
        );
        loadedYear.current = year;
        setSaveStatus("saved");
      })
      .catch(() => {
        if (cancelled) return;
        setPlan(defaultPlan());
        setSaveStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [year]);

  useEffect(() => {
    if (loadedYear.current !== year) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveStatus("saving");
    saveTimer.current = setTimeout(() => {
      fetch(`/api/plans/${year}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan)
      })
        .then((response) => {
          if (!response.ok) throw new Error("Speichern fehlgeschlagen.");
          setSaveStatus("saved");
        })
        .catch(() => setSaveStatus("error"));
    }, 450);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [plan, year]);

  const summary = useMemo(() => {
    const entries = Object.entries(plan.bookings).filter(([key]) => {
      const date = parseKey(key);
      return date.getFullYear() === year && isBookable(year, date.getMonth(), date.getDate(), plan.holidayRegion);
    });
    const vacationUsed = entries.reduce(
      (total, [, value]) => {
        const booking = bookingDetails(value);
        return total + (booking?.type === "vacation" ? booking.duration : 0);
      },
      0
    );
    const overtimeDays = entries.reduce(
      (total, [, value]) => {
        const booking = bookingDetails(value);
        return total + (booking?.type === "overtime" ? booking.duration : 0);
      },
      0
    );
    const overtimeHours = overtimeDays * plan.dailyHours;
    return {
      vacationUsed,
      overtimeDays,
      overtimeHours,
      vacationRemaining: plan.vacationTotal - vacationUsed,
      overtimeRemaining: plan.overtimeTotal - overtimeHours
    };
  }, [plan, year]);

  function update<K extends keyof PlanState>(key: K, value: PlanState[K]) {
    setPlan((current) => ({ ...current, [key]: value }));
  }

  function toggleBooking(key: string) {
    const date = parseKey(key);
    if (!isBookable(year, date.getMonth(), date.getDate(), plan.holidayRegion)) return;
    setPlan((current) => {
      const bookings = { ...current.bookings };
      const existing = bookingDetails(bookings[key]);
      if (
        current.mode === "remove" ||
        (existing?.type === current.mode && existing.duration === current.bookingDuration)
      ) {
        delete bookings[key];
        showToast("Markierung entfernt");
      } else {
        bookings[key] = {
          type: current.mode,
          duration: current.bookingDuration
        };
        showToast(
          current.mode === "vacation"
            ? `${dayLabel(current.bookingDuration)} Urlaub eingetragen`
            : `Überstundenurlaub: ${hoursLabel(current.dailyHours * current.bookingDuration)} verbucht`
        );
      }
      return { ...current, bookings };
    });
  }

  function resetYear() {
    if (!window.confirm(`Alle Eintragungen und Kontodaten für ${year} löschen?`)) return;
    setPlan(defaultPlan());
    showToast(`Urlaubsplaner ${year} zurückgesetzt`);
  }

  async function signOut() {
    await authClient.signOut();
  }

  const regionNames = { nrw: "NRW", nds: "Niedersachsen", both: "NRW + Niedersachsen" };
  const statusText =
    saveStatus === "saved"
      ? "In Cloud gespeichert"
      : saveStatus === "saving"
        ? "Wird gespeichert …"
        : saveStatus === "loading"
          ? "Wird geladen …"
          : "Speichern fehlgeschlagen";

  return (
    <>
      <header className="app-header">
        <div className="header-brand">
          <p className="eyebrow">{year} · {regionNames[plan.holidayRegion]}</p>
          <h1>Urlaubsplaner</h1>
          <p className="header-subtitle">Dein Jahr auf einen Blick. Jeder freie Arbeitstag zählt.</p>
        </div>
        <div className="account-area">
          <span
            className={`save-status ${saveStatus === "error" ? "error" : ""}`}
            role="status"
            title={statusText}
          >
            <span aria-hidden="true" />
            <span className="save-status-text">{statusText}</span>
          </span>
          <details className="account-menu">
            <summary aria-label="Konto und Aktionen">
              <span className="account-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
              <span className="account-summary">Konto</span>
              <span aria-hidden="true">▾</span>
            </summary>
            <div className="account-popover">
              <div className="account-copy"><strong>{user.name}</strong><span>{user.email}</span></div>
              <button className="button secondary" type="button" onClick={resetYear}>Jahr zurücksetzen</button>
              <button className="button ghost" type="button" onClick={signOut}>Abmelden</button>
            </div>
          </details>
        </div>
      </header>

      <main>
        <section className="control-panel" aria-label="Urlaubskonten und Ansichten">
          <div className="input-grid">
            <label>
              <span>Kalenderjahr</span>
              <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
                {YEARS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label>
              <span>Urlaubstage verfügbar</span>
              <input
                type="number" min="0" max="366" step="0.5" value={plan.vacationTotal}
                onChange={(event) => update("vacationTotal", Math.max(0, Number(event.target.value)))}
              />
            </label>
            <label>
              <span>Überstunden-Guthaben</span>
              <span className="input-unit">
                <input
                  type="number" min="0" max="10000" step="0.5" value={plan.overtimeTotal}
                  onChange={(event) => update("overtimeTotal", Math.max(0, Number(event.target.value)))}
                />
                <span>Std.</span>
              </span>
            </label>
            <label>
              <span>Arbeitszeit pro Tag</span>
              <span className="input-unit">
                <input
                  type="number" min="0.5" max="24" step="0.5" value={plan.dailyHours}
                  onChange={(event) => update("dailyHours", Math.max(0.5, Number(event.target.value)))}
                />
                <span>Std.</span>
              </span>
            </label>
            <label>
              <span>Feiertagsgebiet</span>
              <select value={plan.holidayRegion} onChange={(event) => update("holidayRegion", event.target.value as Region)}>
                <option value="nrw">Nordrhein-Westfalen</option>
                <option value="nds">Niedersachsen</option>
                <option value="both">NRW und Niedersachsen</option>
              </select>
            </label>
            <label>
              <span>Schulferiengebiet</span>
              <select value={plan.schoolVacationRegion} onChange={(event) => update("schoolVacationRegion", event.target.value as Region)}>
                <option value="nrw">Nordrhein-Westfalen</option>
                <option value="nds">Niedersachsen</option>
                <option value="both">NRW und Niedersachsen</option>
              </select>
            </label>
          </div>

          <div className="summary" aria-live="polite">
            <div>
              <span className="summary-label">Urlaub verbleibend</span>
              <strong className={summary.vacationRemaining < 0 ? "overdrawn" : ""}>{dayLabel(summary.vacationRemaining)}</strong>
              <small>{dayLabel(summary.vacationUsed)} verplant</small>
            </div>
            <div>
              <span className="summary-label">Überstunden verbleibend</span>
              <strong className={summary.overtimeRemaining < 0 ? "overdrawn" : ""}>{hoursLabel(summary.overtimeRemaining)}</strong>
              <small>{hoursLabel(summary.overtimeHours)} / {dayLabel(summary.overtimeDays)} verplant</small>
            </div>
            <div>
              <span className="summary-label">Insgesamt frei</span>
              <strong>{dayLabel(summary.vacationUsed + summary.overtimeDays)}</strong>
              <small>
                {summary.vacationRemaining < 0 || summary.overtimeRemaining < 0
                  ? "Kontingent wird überschritten"
                  : "Wochenenden & Feiertage ausgenommen"}
              </small>
            </div>
          </div>

          <div className="toolbar">
            <Segmented
              label="Kalenderansicht"
              value={plan.view}
              options={[
                ["year-list", "Ganzes Jahr"],
                ["all-months", "12 Monate"],
                ["single-month", "Monatsansicht"]
              ]}
              onChange={(value) => update("view", value as CalendarView)}
            />
            {plan.view === "single-month" && (
              <div className="month-picker-wrap">
                <button className="icon-button" type="button" aria-label="Vorheriger Monat" onClick={() => update("month", (plan.month + 11) % 12)}>←</button>
                <select aria-label="Monat auswählen" value={plan.month} onChange={(event) => update("month", Number(event.target.value))}>
                  {MONTH_NAMES.map((name, index) => <option key={name} value={index}>{name}</option>)}
                </select>
                <button className="icon-button" type="button" aria-label="Nächster Monat" onClick={() => update("month", (plan.month + 1) % 12)}>→</button>
              </div>
            )}
          </div>
        </section>

        <section className="booking-dock" aria-label="Buchungsauswahl">
          <div className="booking-dock-heading">
            <span>Buchung</span>
            <small>Tag auswählen</small>
          </div>
          <Segmented
            label="Klick markiert als"
            className="booking-mode"
            value={plan.mode}
            options={[
              ["vacation", <><span className="swatch vacation" />Urlaub</>],
              ["overtime", <><span className="swatch overtime" /><span className="overtime-long">Überstunden</span><span className="overtime-short">Ü.-Zeit</span></>],
              ["remove", "Entfernen"]
            ]}
            onChange={(value) => update("mode", value as PlanState["mode"])}
          />
          <Segmented
            label="Buchungsdauer"
            className="duration-mode"
            value={String(plan.bookingDuration)}
            options={[
              ["1", "1 Tag"],
              ["0.5", "½ Tag"]
            ]}
            onChange={(value) => update("bookingDuration", Number(value) as BookingDuration)}
          />
        </section>

        <p className="hint">
          Buchungsart und Dauer bleiben griffbereit. Kurzzeichen: F = Feiertag, S = Schulferien.
        </p>
        {year === 2030 && <p className="year-note">Für 2030 sind Schulferien bislang nur bis einschließlich Sommerferien veröffentlicht.</p>}
        <section className={`calendar ${plan.view}`} aria-label={`Jahreskalender ${year}`}>
          {(plan.view === "single-month" ? [plan.month] : MONTH_NAMES.map((_, index) => index)).map((month) => (
            <Month
              key={month}
              year={year}
              month={month}
              plan={plan}
              onToggle={toggleBooking}
            />
          ))}
        </section>
      </main>

      <footer>
        <span>Deine Planung wird automatisch in deinem Konto gespeichert.</span>
        <span className="legend">
          <span><i className="swatch vacation" />Urlaub</span>
          <span><i className="swatch overtime" />Überstunden</span>
          <span><i className="swatch holiday" />Feiertag</span>
          <span><i className="swatch school" />Schulferien</span>
        </span>
      </footer>
      <div className={`toast ${toast ? "visible" : ""}`} role="status" aria-live="polite">{toast}</div>
    </>
  );
}

function Segmented({
  label,
  value,
  options,
  onChange,
  className = ""
}: {
  label: string;
  value: string;
  options: Array<[string, React.ReactNode]>;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={`segmented-control ${className}`} role="group" aria-label={label}>
      {options.map(([option, content]) => (
        <button key={option} type="button" className={value === option ? "active" : ""} onClick={() => onChange(option)}>
          {content}
        </button>
      ))}
    </div>
  );
}

function Month({
  year,
  month,
  plan,
  onToggle
}: {
  year: number;
  month: number;
  plan: PlanState;
  onToggle: (key: string) => void;
}) {
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = Array(firstDay).fill(null);
  for (let day = 1; day <= totalDays; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);

  let workdays = 0;
  for (let day = 1; day <= totalDays; day += 1) {
    if (isBookable(year, month, day, plan.holidayRegion)) workdays += 1;
  }
  const planned = Object.entries(plan.bookings).filter(([key]) => {
    const date = parseKey(key);
    return date.getFullYear() === year && date.getMonth() === month;
  }).reduce((total, [, booking]) => total + (bookingDetails(booking)?.duration ?? 0), 0);

  return (
    <article className="month-card">
      <header className="month-header">
        <h2>{MONTH_NAMES[month]} {year}</h2>
        <span>{dayLabel(planned)} / {dayLabel(workdays)} verplant</span>
      </header>
      <div className="calendar-body">
        <div className="weekdays">{WEEKDAY_NAMES.map((day) => <span key={day}>{day}</span>)}</div>
        <div className="days-grid">
          {cells.map((day, index) => day === null ? (
            <span className="day empty" aria-hidden="true" key={`empty-${index}`} />
          ) : (
            <Day key={day} year={year} month={month} day={day} plan={plan} onToggle={onToggle} />
          ))}
        </div>
      </div>
    </article>
  );
}

function Day({
  year,
  month,
  day,
  plan,
  onToggle
}: {
  year: number;
  month: number;
  day: number;
  plan: PlanState;
  onToggle: (key: string) => void;
}) {
  const key = dateKey(year, month, day);
  const holiday = visibleHoliday(year, month, day, plan.holidayRegion);
  const schoolVacation = visibleSchoolVacation(year, month, day, plan.schoolVacationRegion);
  const weekday = new Date(year, month, day).getDay();
  const weekend = weekday === 0 || weekday === 6;
  const blocked = weekend || Boolean(holiday);
  const booking = blocked ? undefined : bookingDetails(plan.bookings[key]);
  const statuses: string[] = [];
  const classNames = ["day"];

  if (weekend) classNames.push("weekend");
  if (holiday) {
    classNames.push("holiday");
    statuses.push(...holiday.names);
  }
  if (schoolVacation) {
    classNames.push("school-vacation");
    statuses.push(...schoolVacation.names.map((name) => `${name} · ${shortRegionLabel(schoolVacation.regions)}`));
  }
  if (booking?.type === "vacation") {
    classNames.push("booked-vacation");
    if (booking.duration === 0.5) classNames.push("booked-half");
    statuses.push(booking.duration === 0.5 ? "Urlaub · 0,5 Tag" : "Urlaub");
  } else if (booking?.type === "overtime") {
    classNames.push("booked-overtime");
    if (booking.duration === 0.5) classNames.push("booked-half");
    statuses.push(`Überstunden · ${hoursLabel(plan.dailyHours * booking.duration)}`);
  }

  const fullDate = new Date(year, month, day).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  const details = statuses.length ? `, ${statuses.join(", ")}` : "";
  const compactStatuses: string[] = [];
  if (booking) compactStatuses.push(booking.duration === 0.5 ? "½" : "1");
  if (holiday) compactStatuses.push("F");
  if (schoolVacation) compactStatuses.push("S");
  return (
    <button
      type="button"
      className={classNames.join(" ")}
      disabled={blocked}
      onClick={() => onToggle(key)}
      aria-label={`${fullDate}${details}`}
      title={`${fullDate}${details}`}
    >
      <span className="day-number">{day}</span>
      {holiday && <span className="day-marker" aria-hidden="true" />}
      <span className="day-status day-full-status">{statuses.join(" · ")}</span>
      <span className="day-status day-compact-status" aria-hidden="true">{compactStatuses.join(" · ")}</span>
    </button>
  );
}

export function App() {
  const session = authClient.useSession();

  if (session.isPending) {
    return <main className="loading-screen"><span className="loading-mark" />Urlaubsplaner wird geladen …</main>;
  }
  if (!session.data?.user) return <AuthScreen />;
  return <Planner user={session.data.user} />;
}
