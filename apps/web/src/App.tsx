import { useEffect, useMemo, useRef, useState } from "react";
import { authClient, useSession } from "./auth-client";
import { AppShell } from "@desrius/app-shell";
import {
  dateKey,
  dayLabel,
  defaultPlan,
  bookingDetails,
  bookingLabel,
  euroLabel,
  hoursLabel,
  isBookable,
  MONTH_NAMES,
  parseKey,
  shortRegionLabel,
  summarizePlan,
  unpaidCostCents,
  visibleHoliday,
  visibleSchoolVacation,
  WEEKDAY_NAMES,
  YEARS,
  type CalendarChange,
  type CalendarInvitation,
  type CalendarMember,
  type CalendarSummary,
  type CalendarView,
  type BookingType,
  type BookingDuration,
  type DayNote,
  type PlanState,
  type Region
} from "./calendar";

type SaveStatus = "loading" | "saved" | "saving" | "error" | "conflict";
type PlannerProps = {
  user: { name: string; email: string };
};

function Planner({ user }: PlannerProps) {
  const [year, setYear] = useState<number>(YEARS[0]);
  const [plan, setPlan] = useState<PlanState>(defaultPlan);
  const [calendars, setCalendars] = useState<CalendarSummary[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<CalendarInvitation[]>([]);
  const [calendarManagerOpen, setCalendarManagerOpen] = useState(false);
  const [newCalendarName, setNewCalendarName] = useState("");
  const [changes, setChanges] = useState<CalendarChange[]>([]);
  const [updatedBy, setUpdatedBy] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("loading");
  const [toast, setToast] = useState("");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dailyCostCents, setDailyCostCents] = useState<number | null>(null);
  const [dailyCostYear, setDailyCostYear] = useState<number | null>(null);
  const [dailyCostInput, setDailyCostInput] = useState("");
  const [costStatus, setCostStatus] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [costError, setCostError] = useState("");
  const [costReload, setCostReload] = useState(0);
  const activeYear = useRef(year);
  activeYear.current = year;
  const loadedCalendarYear = useRef<string | null>(null);
  const activeCalendarYear = useRef<string | null>(null);
  const skipNextSave = useRef<string | null>(null);
  const revision = useRef(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  activeCalendarYear.current = selectedCalendarId ? `${selectedCalendarId}:${year}` : null;

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }

  async function loadCalendars(preferredId?: string) {
    setSaveStatus("loading");
    const response = await authClient.authenticatedFetch("/api/calendars");
    if (!response.ok) throw new Error("Kalender konnten nicht geladen werden.");
    const result = await response.json() as {
      calendars: CalendarSummary[];
      invitations: CalendarInvitation[];
    };
    setCalendars(result.calendars);
    setInvitations(result.invitations);
    setSelectedCalendarId((current) => {
      const next = preferredId ?? current;
      return result.calendars.some((calendar) => calendar.id === next)
        ? next
        : result.calendars[0]?.id ?? null;
    });
  }

  async function loadPlan() {
    if (!selectedCalendarId) return;
    const key = `${selectedCalendarId}:${year}`;
    loadedCalendarYear.current = null;
    setSaveStatus("loading");
    const response = await authClient.authenticatedFetch(`/api/calendars/${selectedCalendarId}/years/${year}`);
    if (!response.ok) throw new Error("Plan konnte nicht geladen werden.");
    const saved = await response.json() as {
      plan: PlanState | null;
      revision: number;
      updatedBy: string | null;
      changes: CalendarChange[];
    };
    if (activeCalendarYear.current !== key) return;
    setPlan(
      saved.plan
        ? {
            ...defaultPlan(),
            ...saved.plan,
            bookingDuration: saved.plan.bookingDuration === 0.5 ? 0.5 : 1,
            notes: saved.plan.notes ?? {}
          }
        : defaultPlan()
    );
    revision.current = saved.revision;
    setUpdatedBy(saved.updatedBy);
    setChanges(saved.changes);
    skipNextSave.current = key;
    loadedCalendarYear.current = key;
    setSaveStatus("saved");
  }

  useEffect(() => {
    let active = true;
    loadCalendars().catch(() => {
      if (active) setSaveStatus("error");
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setDailyCostCents(null);
    setDailyCostInput("");
    setCostStatus("loading");
    setCostError("");
    authClient.authenticatedFetch(`/api/personal-settings/${year}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Persönliche Kosten konnten nicht geladen werden.");
        const result = await response.json() as { unpaidDailyCostCents: number | null };
        if (!active) return;
        setDailyCostCents(result.unpaidDailyCostCents);
        setDailyCostYear(year);
        setDailyCostInput(result.unpaidDailyCostCents === null ? "" : (result.unpaidDailyCostCents / 100).toFixed(2));
        setCostStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setCostError("Persönliche Kosten konnten nicht geladen werden.");
        setCostStatus("error");
      });
    return () => { active = false; };
  }, [year, costReload]);

  useEffect(() => {
    let cancelled = false;
    if (selectedCalendarId) {
      void loadPlan().catch(() => {
        if (cancelled) return;
        setPlan(defaultPlan());
        setSaveStatus("error");
      });
    }
    return () => {
      cancelled = true;
    };
  }, [selectedCalendarId, year]);

  useEffect(() => {
    const key = selectedCalendarId ? `${selectedCalendarId}:${year}` : null;
    if (!key || loadedCalendarYear.current !== key) return;
    if (skipNextSave.current === key) {
      skipNextSave.current = null;
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveStatus("saving");
    saveTimer.current = setTimeout(() => {
      const baseRevision = revision.current;
      authClient.authenticatedFetch(`/api/calendars/${selectedCalendarId}/years/${year}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, revision: baseRevision })
      })
        .then(async (response) => {
          const result = await response.json() as { revision?: number; updatedBy?: string; error?: string };
          if (activeCalendarYear.current !== key) return;
          if (response.status === 409) {
            setSaveStatus("conflict");
            showToast("Jemand hat diesen Kalender geändert. Lade die aktuelle Version.");
            return;
          }
          if (!response.ok || typeof result.revision !== "number") throw new Error(result.error ?? "Speichern fehlgeschlagen.");
          revision.current = result.revision;
          setUpdatedBy(result.updatedBy ?? user.name);
          setSaveStatus("saved");
        })
        .catch(() => setSaveStatus("error"));
    }, 450);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [plan, selectedCalendarId, year, user.name]);

  const selectedCalendar = calendars.find((calendar) => calendar.id === selectedCalendarId) ?? null;
  const readOnly = selectedCalendar?.role === "viewer";

  const summary = useMemo(() => summarizePlan(plan, year), [plan, year]);

  async function saveDailyCost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = dailyCostInput.trim().replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
      setCostError("Bitte einen Betrag mit höchstens zwei Nachkommastellen eingeben.");
      return;
    }
    const [euros, decimals = ""] = value.split(".");
    const cents = Number(euros) * 100 + Number(decimals.padEnd(2, "0"));
    if (!Number.isSafeInteger(cents) || cents > 100000000) {
      setCostError("Der Betrag darf höchstens 1.000.000 € betragen.");
      return;
    }
    const savingYear = year;
    setCostStatus("saving");
    setCostError("");
    try {
      const response = await authClient.authenticatedFetch(`/api/personal-settings/${savingYear}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unpaidDailyCostCents: cents })
      });
      if (!response.ok) throw new Error("Persönliche Kosten konnten nicht gespeichert werden.");
      if (activeYear.current !== savingYear) return;
      setDailyCostCents(cents);
      setDailyCostInput((cents / 100).toFixed(2));
      setCostStatus("ready");
      showToast("Persönliche Kosten gespeichert");
    } catch {
      if (activeYear.current !== savingYear) return;
      setCostStatus("ready");
      setCostError("Persönliche Kosten konnten nicht gespeichert werden. Bitte erneut versuchen.");
    }
  }

  function update<K extends keyof PlanState>(key: K, value: PlanState[K]) {
    if (readOnly) return;
    setPlan((current) => ({ ...current, [key]: value }));
  }

  function toggleBooking(key: string) {
    if (readOnly) return;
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
            : current.mode === "overtime"
              ? `Überstundenurlaub: ${hoursLabel(current.dailyHours * current.bookingDuration)} verbucht`
              : `${dayLabel(current.bookingDuration)} unbezahlter Urlaub eingetragen`
        );
      }
      return { ...current, bookings };
    });
  }

  function bookDay(key: string, type: BookingType | null) {
    if (readOnly) return;
    const date = parseKey(key);
    if (!isBookable(year, date.getMonth(), date.getDate(), plan.holidayRegion)) return;
    setPlan((current) => {
      const bookings = { ...current.bookings };
      if (!type) {
        delete bookings[key];
        showToast("Markierung entfernt");
      } else {
        bookings[key] = { type, duration: current.bookingDuration };
        showToast(
          type === "vacation"
            ? `${dayLabel(current.bookingDuration)} Urlaub eingetragen`
            : type === "overtime"
              ? `Überstundenurlaub: ${hoursLabel(current.dailyHours * current.bookingDuration)} verbucht`
              : `${dayLabel(current.bookingDuration)} unbezahlter Urlaub eingetragen`
        );
      }
      return { ...current, bookings };
    });
    setSelectedDay(null);
  }

  function saveDayNote(key: string, note: DayNote) {
    if (readOnly) return;
    setPlan((current) => {
      const notes = { ...(current.notes ?? {}) };
      if (!note.title.trim() && !note.text.trim()) {
        delete notes[key];
        showToast("Notiz entfernt");
      } else {
        notes[key] = {
          title: note.title.trim(),
          text: note.text.trim()
        };
        showToast("Notiz gespeichert");
      }
      return { ...current, notes };
    });
    setSelectedDay(null);
  }

  function resetYear() {
    if (readOnly) return;
    if (!window.confirm(`Alle Eintragungen und Kontodaten für ${year} löschen?`)) return;
    setPlan(defaultPlan());
    showToast(`Urlaubsplaner ${year} zurückgesetzt`);
  }

  async function signOut() {
    await authClient.signOut();
    window.location.assign(authClient.loginUrl());
  }

  async function createCalendar() {
    const name = newCalendarName.trim();
    if (!name) return;
    const response = await authClient.authenticatedFetch("/api/calendars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name })
    });
    const result = await response.json() as { calendar?: CalendarSummary; error?: string };
    if (!response.ok || !result.calendar) {
      showToast(result.error ?? "Kalender konnte nicht erstellt werden.");
      return;
    }
    setNewCalendarName("");
    await loadCalendars(result.calendar.id);
    showToast("Kalender erstellt");
  }

  async function acceptInvitation(invitationId: string) {
    const response = await authClient.authenticatedFetch(`/api/invitations/${invitationId}/accept`, {
      method: "POST"
    });
    const result = await response.json() as { calendarId?: string; error?: string };
    if (!response.ok || !result.calendarId) {
      showToast(result.error ?? "Einladung konnte nicht angenommen werden.");
      return;
    }
    await loadCalendars(result.calendarId);
    showToast("Kalender hinzugefügt");
  }

  const regionNames = { nrw: "NRW", nds: "Niedersachsen", both: "NRW + Niedersachsen" };
  const statusText =
    saveStatus === "saved"
      ? "In Cloud gespeichert"
      : saveStatus === "saving"
        ? "Wird gespeichert …"
        : saveStatus === "loading"
          ? "Wird geladen …"
          : saveStatus === "conflict"
            ? "Kalender wurde parallel geändert"
            : "Speichern fehlgeschlagen";
  const bookedMonths = useMemo(
    () => new Set(
      [...new Set([...Object.keys(plan.bookings), ...Object.keys(plan.notes ?? {})])]
        .filter((key) => parseKey(key).getFullYear() === year)
        .map((key) => parseKey(key).getMonth())
    ),
    [plan.bookings, plan.notes, year]
  );

  return (
    <AppShell
      appId="vacation"
      appName="Urlaubsplaner"
      accountName={user.name}
      accountAction={
        <details className="account-menu">
          <summary aria-label="Konto und Aktionen">
            <span className="account-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
            <span aria-hidden="true">▾</span>
          </summary>
          <div className="account-popover">
            <div className="account-copy"><strong>{user.name}</strong><span>{user.email}</span></div>
            <button className="button secondary" type="button" disabled={readOnly} onClick={resetYear}>Jahr zurücksetzen</button>
            <button className="button ghost" type="button" onClick={() => void signOut()}>Abmelden</button>
          </div>
        </details>
      }
    >
      <header className="app-header">
        <div className="header-brand">
          <p className="eyebrow">{year} · {regionNames[plan.holidayRegion]}</p>
          <h1>Urlaubsplaner</h1>
          <p className="header-subtitle">Dein Jahr auf einen Blick. Jeder freie Arbeitstag zählt.</p>
        </div>
        <div className="account-area">
          <span
            className={`save-status ${saveStatus === "error" || saveStatus === "conflict" ? "error" : ""}`}
            role="status"
            title={statusText}
          >
            <span aria-hidden="true" />
            <span className="save-status-text">{statusText}</span>
          </span>
          {saveStatus === "conflict" && (
            <button
              className="button ghost reload-button"
              type="button"
              onClick={() => void loadPlan().catch(() => showToast("Aktueller Kalender konnte nicht geladen werden."))}
            >
              Neu laden
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="calendar-picker-panel" aria-label="Kalender auswählen">
          <label>
            <span>Aktiver Kalender</span>
            <select
              value={selectedCalendarId ?? ""}
              disabled={!calendars.length}
              onChange={(event) => setSelectedCalendarId(event.target.value)}
            >
              {calendars.map((calendar) => (
                <option key={calendar.id} value={calendar.id}>
                  {calendar.name}{calendar.role === "viewer" ? " · nur ansehen" : ""}
                </option>
              ))}
            </select>
          </label>
          <button className="button secondary" type="button" onClick={() => setCalendarManagerOpen(true)}>
            Kalender verwalten
            {invitations.length > 0 && <span className="invitation-count">{invitations.length}</span>}
          </button>
          <p className="calendar-access">
            {selectedCalendar?.personal
              ? "Privat · nur du kannst diesen Kalender sehen"
              : `${readOnly ? "Nur ansehen" : "Gemeinsamer Kalender"}${updatedBy ? ` · zuletzt geändert von ${updatedBy}` : ""}`}
          </p>
        </section>
        <section className={`control-panel settings-panel ${settingsOpen ? "open" : ""}${readOnly ? " readonly" : ""}`} aria-label="Einstellungen">
          <button
            className="settings-toggle"
            type="button"
            aria-expanded={settingsOpen}
            aria-controls="planner-settings"
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <span>
              <strong>Einstellungen</strong>
              <small>{regionNames[plan.holidayRegion]} · {plan.vacationTotal} Urlaubstage</small>
            </span>
            <span aria-hidden="true">{settingsOpen ? "−" : "+"}</span>
          </button>
          <div className="input-grid" id="planner-settings" hidden={!settingsOpen}>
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
          <form className="personal-cost-settings" hidden={!settingsOpen} onSubmit={(event) => void saveDailyCost(event)}>
            <label>
              <span>Unbezahlter Urlaub: Kosten pro Tag (€)</span>
              <input
                type="text" inputMode="decimal" value={dailyCostInput}
                disabled={costStatus !== "ready"}
                placeholder="z. B. 150,00"
                onChange={(event) => setDailyCostInput(event.target.value)}
              />
            </label>
            <button className="button secondary" type="submit" disabled={costStatus !== "ready"}>Kosten speichern</button>
            <p>Nur für dich sichtbar · gilt für {year} in allen deinen Kalendern.</p>
            {costError && <p className="cost-error" role="alert">{costError}</p>}
            {costStatus === "error" && (
              <button className="button ghost" type="button" onClick={() => setCostReload((value) => value + 1)}>Erneut laden</button>
            )}
          </form>
        </section>

        <div className="summary compact-summary" aria-live="polite">
          <div>
            <span className="summary-label">Urlaub übrig</span>
            <strong className={summary.vacationRemaining < 0 ? "overdrawn" : ""}>{dayLabel(summary.vacationRemaining)}</strong>
          </div>
          <div>
            <span className="summary-label">Überstunden übrig</span>
            <strong className={summary.overtimeRemaining < 0 ? "overdrawn" : ""}>{hoursLabel(summary.overtimeRemaining)}</strong>
          </div>
          <div>
            <span className="summary-label">Freie Tage geplant</span>
            <strong>{dayLabel(summary.vacationUsed + summary.overtimeDays + summary.unpaidDays)}</strong>
          </div>
          <div>
            <span className="summary-label">Unbezahlt · Kosten {year}</span>
            <strong>{costStatus === "error" ? "Nicht verfügbar" : costStatus === "loading" || dailyCostYear !== year ? "…" : dailyCostCents === null ? "Nicht festgelegt" : euroLabel(unpaidCostCents(summary.unpaidDays, dailyCostCents))}</strong>
            <small>{dayLabel(summary.unpaidDays)}</small>
          </div>
        </div>

        <div className="toolbar calendar-toolbar">
          <Segmented
            label="Kalenderansicht"
            className="view-switch"
            value={plan.view}
            options={[
              ["single-month", "Monat"],
              ["all-months", "Alle"],
              ["year-list", "Nur gebucht"]
            ]}
            onChange={(value) => update("view", value as CalendarView)}
          />
          {plan.view === "single-month" && (
            <div className="month-picker-wrap desktop-month-picker">
              <button className="icon-button" type="button" aria-label="Vorheriger Monat" onClick={() => update("month", (plan.month + 11) % 12)}>←</button>
              <select aria-label="Monat auswählen" value={plan.month} onChange={(event) => update("month", Number(event.target.value))}>
                {MONTH_NAMES.map((name, index) => <option key={name} value={index}>{name}</option>)}
              </select>
              <button className="icon-button" type="button" aria-label="Nächster Monat" onClick={() => update("month", (plan.month + 1) % 12)}>→</button>
            </div>
          )}
        </div>

        <section className={`booking-dock${readOnly ? " readonly" : ""}`} aria-label="Buchungsauswahl">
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
              ["unpaid", <><span className="swatch unpaid" /><span className="unpaid-long">Unbezahlter Urlaub</span><span className="unpaid-short">Unbezahlt</span></>],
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
          <span className="desktop-hint">Buchungsart und Dauer bleiben griffbereit. Gedrückt halten zeigt alle Tagesdetails.</span>
          <span className="mobile-hint">Tippen zum Buchen · Gedrückt halten für Details</span>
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
              onSelectDay={setSelectedDay}
              onChangeMonth={(nextMonth) => update("month", nextMonth)}
              readOnly={readOnly}
            />
          ))}
        </section>
        <p className={`mobile-empty-bookings ${bookedMonths.size ? "" : "visible"}`}>
          Noch keine Urlaubstage, Überstunden, unbezahlter Urlaub oder Notizen für {year} eingetragen.
        </p>
      </main>

      <footer>
        <span>Deine Planung wird automatisch in deinem Konto gespeichert.</span>
        <span className="legend">
          <span><i className="swatch vacation" />Urlaub</span>
          <span><i className="swatch overtime" />Überstunden</span>
          <span><i className="swatch unpaid" />Unbezahlt</span>
          <span><i className="swatch holiday" />Feiertag</span>
          <span><i className="swatch school" />Schulferien</span>
        </span>
      </footer>
      <div className={`toast ${toast ? "visible" : ""}`} role="status" aria-live="polite">{toast}</div>
      {selectedDay && (
        <DayActionSheet
          dayKey={selectedDay}
          plan={plan}
          shared={!selectedCalendar?.personal}
          readOnly={readOnly}
          changes={changes.filter((change) => change.changedDates.includes(selectedDay))}
          onBook={(type) => bookDay(selectedDay, type)}
          onSaveNote={(note) => saveDayNote(selectedDay, note)}
          onClose={() => setSelectedDay(null)}
        />
      )}
      {calendarManagerOpen && selectedCalendar && (
        <CalendarManager
          calendar={selectedCalendar}
          invitations={invitations}
          newCalendarName={newCalendarName}
          onNewCalendarNameChange={setNewCalendarName}
          onCreateCalendar={() => void createCalendar()}
          onAcceptInvitation={(id) => void acceptInvitation(id)}
          onClose={() => setCalendarManagerOpen(false)}
          onChanged={() => void loadCalendars(selectedCalendarId ?? undefined)}
        />
      )}
    </AppShell>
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
  onToggle,
  onSelectDay,
  onChangeMonth,
  readOnly
}: {
  year: number;
  month: number;
  plan: PlanState;
  onToggle: (key: string) => void;
  onSelectDay: (key: string) => void;
  onChangeMonth: (month: number) => void;
  readOnly: boolean;
}) {
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = Array(firstDay).fill(null);
  for (let day = 1; day <= totalDays; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  const dayEntries = [...new Set([...Object.keys(plan.bookings), ...Object.keys(plan.notes ?? {})])]
    .filter((key) => {
      const date = parseKey(key);
      return date.getFullYear() === year && date.getMonth() === month;
    })
    .sort();

  return (
    <article className={`month-card${month === plan.month ? " mobile-active" : ""}${dayEntries.length ? "" : " no-mobile-bookings"}`}>
      <header className="month-header">
        <button
          className="mobile-month-button"
          type="button"
          aria-label="Vorheriger Monat"
          onClick={() => onChangeMonth((plan.month + 11) % 12)}
        >
          ←
        </button>
        <h2>{MONTH_NAMES[month]} {year}</h2>
        <button
          className="mobile-month-button"
          type="button"
          aria-label="Nächster Monat"
          onClick={() => onChangeMonth((plan.month + 1) % 12)}
        >
          →
        </button>
      </header>
      <div className="calendar-body">
        <div className="weekdays">{WEEKDAY_NAMES.map((day) => <span key={day}>{day}</span>)}</div>
        <div className="days-grid">
          {cells.map((day, index) => day === null ? (
            <span className="day empty" aria-hidden="true" key={`empty-${index}`} />
          ) : (
            <Day
              key={day}
              year={year}
              month={month}
              day={day}
              plan={plan}
              onToggle={onToggle}
              onSelect={() => onSelectDay(dateKey(year, month, day))}
              readOnly={readOnly}
            />
          ))}
        </div>
      </div>
      <div className="mobile-bookings-only">
        {dayEntries.map((key) => {
          const booking = bookingDetails(plan.bookings[key]);
          const note = plan.notes?.[key];
          const bookedDate = parseKey(key);
          return (
            <button
              key={key}
              type="button"
              className={`minimal-booking ${booking?.type ?? "note"}`}
              onClick={() => onSelectDay(key)}
            >
              <span className="minimal-booking-date">
                <strong>{bookedDate.getDate()}</strong>
                <small>{bookedDate.toLocaleDateString("de-DE", { weekday: "short" })}</small>
              </span>
              <span className="minimal-booking-copy">
                <span>{booking ? bookingLabel(booking.type) : "Notiz"}</span>
                {note && <small>{note.title || note.text}</small>}
              </span>
              <small>{booking ? booking.duration === 0.5 ? "½ Tag" : "1 Tag" : "Privat"}</small>
            </button>
          );
        })}
      </div>
    </article>
  );
}

function Day({
  year,
  month,
  day,
  plan,
  onToggle,
  onSelect,
  readOnly
}: {
  year: number;
  month: number;
  day: number;
  plan: PlanState;
  onToggle: (key: string) => void;
  onSelect: () => void;
  readOnly: boolean;
}) {
  const key = dateKey(year, month, day);
  const holiday = visibleHoliday(year, month, day, plan.holidayRegion);
  const schoolVacation = visibleSchoolVacation(year, month, day, plan.schoolVacationRegion);
  const weekday = new Date(year, month, day).getDay();
  const weekend = weekday === 0 || weekday === 6;
  const blocked = weekend || Boolean(holiday);
  const booking = blocked ? undefined : bookingDetails(plan.bookings[key]);
  const note = plan.notes?.[key];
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
  } else if (booking?.type === "unpaid") {
    classNames.push("booked-unpaid");
    if (booking.duration === 0.5) classNames.push("booked-half");
    statuses.push(`Unbezahlter Urlaub · ${dayLabel(booking.duration)}`);
  }
  if (note) {
    classNames.push("has-note");
    statuses.push(`Notiz: ${note.title || note.text}`);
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
  if (note) compactStatuses.push("N");
  if (holiday) compactStatuses.push("F");
  if (schoolVacation) compactStatuses.push("S");
  const mobileLabel = booking
    ? booking.type === "vacation"
      ? `${booking.duration === 0.5 ? "½ " : ""}Urlaub`
      : booking.type === "overtime"
        ? `${booking.duration === 0.5 ? "½ " : ""}Ü.-Zeit`
        : `${booking.duration === 0.5 ? "½ " : ""}Unbezahlt`
    : holiday
      ? "Feiert."
      : schoolVacation
        ? "Ferien"
        : "";
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  function cancelLongPress() {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  }

  function startLongPress(event: React.PointerEvent<HTMLButtonElement>) {
    longPressFired.current = false;
    if (event.pointerType === "mouse") return;
    cancelLongPress();
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      onSelect();
      if ("vibrate" in navigator) navigator.vibrate(25);
    }, 550);
  }

  return (
    <button
      type="button"
      className={classNames.join(" ")}
      aria-disabled={blocked}
      onClick={() => {
        if (longPressFired.current) {
          longPressFired.current = false;
          return;
        }
        if (note) onSelect();
        else if (!blocked && !readOnly) onToggle(key);
      }}
      onPointerDown={startLongPress}
      onPointerUp={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onContextMenu={(event) => {
        event.preventDefault();
        cancelLongPress();
        onSelect();
      }}
      aria-label={`${fullDate}${details}`}
      title={`${fullDate}${details}`}
    >
      {mobileLabel && <span className="day-mobile-label" aria-hidden="true">{mobileLabel}</span>}
      {!mobileLabel && note && <span className="day-mobile-label" aria-hidden="true">{note.title || "Notiz"}</span>}
      <span className="day-number">{day}</span>
      {holiday && <span className="day-marker" aria-hidden="true" />}
      {note && <span className="day-note-marker" aria-hidden="true">•</span>}
      <span className="day-status day-full-status">{statuses.join(" · ")}</span>
      <span className="day-status day-compact-status" aria-hidden="true">{compactStatuses.join(" · ")}</span>
    </button>
  );
}

function DayActionSheet({
  dayKey,
  plan,
  shared,
  readOnly,
  changes,
  onBook,
  onSaveNote,
  onClose
}: {
  dayKey: string;
  plan: PlanState;
  shared: boolean;
  readOnly: boolean;
  changes: CalendarChange[];
  onBook: (type: BookingType | null) => void;
  onSaveNote: (note: DayNote) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const date = parseKey(dayKey);
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const holiday = visibleHoliday(year, month, day, plan.holidayRegion);
  const schoolVacation = visibleSchoolVacation(year, month, day, plan.schoolVacationRegion);
  const booking = bookingDetails(plan.bookings[dayKey]);
  const savedNote = plan.notes?.[dayKey] ?? { title: "", text: "" };
  const [noteTitle, setNoteTitle] = useState(savedNote.title);
  const [noteText, setNoteText] = useState(savedNote.text);
  const bookable = isBookable(year, month, day, plan.holidayRegion);
  const fullDate = date.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  const details = [
    holiday ? holiday.names.join(", ") : null,
    schoolVacation
      ? schoolVacation.names.map((name) => `${name} (${shortRegionLabel(schoolVacation.regions)})`).join(", ")
      : null,
    booking
      ? `${bookingLabel(booking.type)} · ${dayLabel(booking.duration)}`
      : null
  ].filter((detail): detail is string => Boolean(detail));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="day-sheet-dialog"
      aria-labelledby="day-sheet-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <section
        className="day-sheet"
      >
        <div className="day-sheet-handle" aria-hidden="true" />
        <button className="day-sheet-close" type="button" aria-label="Details schließen" onClick={onClose}>×</button>
        <p className="eyebrow">Tagesdetails</p>
        <h2 id="day-sheet-title">{fullDate}</h2>
        <div className="day-sheet-details">
          {details.length ? details.map((detail) => <p key={detail}>{detail}</p>) : <p>Kein besonderer Eintrag</p>}
          {!bookable && <p>Wochenenden und Feiertage können nicht gebucht werden.</p>}
        </div>
        <div className="day-sheet-actions">
          <button className="day-action vacation" type="button" disabled={!bookable || readOnly} onClick={() => onBook("vacation")}>
            Urlaub · {dayLabel(plan.bookingDuration)}
          </button>
          <button className="day-action overtime" type="button" disabled={!bookable || readOnly} onClick={() => onBook("overtime")}>
            Überstunden · {hoursLabel(plan.dailyHours * plan.bookingDuration)}
          </button>
          <button className="day-action unpaid" type="button" disabled={!bookable || readOnly} onClick={() => onBook("unpaid")}>
            Unbezahlter Urlaub · {dayLabel(plan.bookingDuration)}
          </button>
          <button className="day-action remove" type="button" disabled={!booking || readOnly} onClick={() => onBook(null)}>
            Eintrag entfernen
          </button>
        </div>
        <form
          className="day-note-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveNote({ title: noteTitle, text: noteText });
          }}
        >
          <div className="day-note-heading">
            <strong>{shared ? "Gemeinsame Notiz" : "Private Notiz"}</strong>
            <span>{shared ? "Kalender-Mitglieder" : "Nur für dich"}</span>
          </div>
          <label>
            <span>Titel</span>
            <input
              value={noteTitle}
              maxLength={80}
              readOnly={readOnly}
              placeholder="z. B. Flug nach Mallorca"
              onChange={(event) => setNoteTitle(event.target.value)}
            />
          </label>
          <label>
            <span>Notiz</span>
            <textarea
              value={noteText}
              maxLength={2000}
              rows={4}
              readOnly={readOnly}
              placeholder="Details, Erinnerungen oder wichtige Hinweise"
              onChange={(event) => setNoteText(event.target.value)}
            />
          </label>
          <button className="button primary" type="submit" disabled={readOnly}>
            Notiz speichern
          </button>
          {(savedNote.title || savedNote.text) && (
            <button className="button ghost day-note-remove" type="button" disabled={readOnly} onClick={() => onSaveNote({ title: "", text: "" })}>
              Notiz entfernen
            </button>
          )}
        </form>
        {shared && changes.length > 0 && (
          <section className="day-change-history" aria-label="Änderungsverlauf">
            <strong>Änderungsverlauf</strong>
            {changes.map((change) => (
              <p key={change.id}>
                {change.actorName} · {new Date(change.createdAt).toLocaleString("de-DE", {
                  dateStyle: "short",
                  timeStyle: "short"
                })}
              </p>
            ))}
          </section>
        )}
        <p className="day-sheet-note">Die Dauer kannst du oben im Buchungsmenü auf 1 Tag oder ½ Tag ändern.</p>
      </section>
    </dialog>
  );
}

function CalendarManager({
  calendar,
  invitations,
  newCalendarName,
  onNewCalendarNameChange,
  onCreateCalendar,
  onAcceptInvitation,
  onClose,
  onChanged
}: {
  calendar: CalendarSummary;
  invitations: CalendarInvitation[];
  newCalendarName: string;
  onNewCalendarNameChange: (name: string) => void;
  onCreateCalendar: () => void;
  onAcceptInvitation: (id: string) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [members, setMembers] = useState<CalendarMember[]>([]);
  const [pending, setPending] = useState<Array<{ id: string; email: string; role: string; expiresAt: string }>>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [error, setError] = useState("");

  async function loadMembers() {
    const response = await authClient.authenticatedFetch(`/api/calendars/${calendar.id}/members`);
    const result = await response.json() as {
      members?: CalendarMember[];
      invitations?: typeof pending;
      error?: string;
    };
    if (!response.ok || !result.members) {
      setError(result.error ?? "Mitglieder konnten nicht geladen werden.");
      return;
    }
    setMembers(result.members);
    setPending(result.invitations ?? []);
  }

  useEffect(() => {
    dialogRef.current?.showModal();
    void loadMembers();
  }, [calendar.id]);

  async function invite() {
    setError("");
    const response = await authClient.authenticatedFetch(`/api/calendars/${calendar.id}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role })
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Einladung konnte nicht erstellt werden.");
      return;
    }
    setEmail("");
    await loadMembers();
    onChanged();
  }

  async function revoke(invitationId: string) {
    setError("");
    const response = await authClient.authenticatedFetch(
      `/api/calendars/${calendar.id}/invitations/${invitationId}`,
      { method: "DELETE" }
    );
    if (!response.ok) {
      const result = await response.json() as { error?: string };
      setError(result.error ?? "Einladung konnte nicht widerrufen werden.");
      return;
    }
    await loadMembers();
  }

  return (
    <dialog ref={dialogRef} className="manager-dialog" onCancel={(event) => {
      event.preventDefault();
      onClose();
    }}>
      <section className="manager-panel">
        <button className="day-sheet-close" type="button" aria-label="Dialog schließen" onClick={onClose}>×</button>
        <p className="eyebrow">Kalender</p>
        <h2>Erstellen & teilen</h2>

        <section className="manager-section">
          <h3>Neuen Kalender erstellen</h3>
          <div className="manager-form-row">
            <input
              aria-label="Name des neuen Kalenders"
              maxLength={80}
              value={newCalendarName}
              placeholder="z. B. Familie"
              onChange={(event) => onNewCalendarNameChange(event.target.value)}
            />
            <button className="button primary" type="button" disabled={!newCalendarName.trim()} onClick={onCreateCalendar}>
              Erstellen
            </button>
          </div>
        </section>

        {invitations.length > 0 && (
          <section className="manager-section">
            <h3>Einladungen an dich</h3>
            <div className="member-list">
              {invitations.map((invitation) => (
                <div className="member-row" key={invitation.id}>
                  <span><strong>{invitation.calendarName}</strong><small>von {invitation.inviterName} · {invitation.role === "editor" ? "Bearbeiten" : "Ansehen"}</small></span>
                  <button className="button secondary" type="button" onClick={() => onAcceptInvitation(invitation.id)}>Annehmen</button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="manager-section">
          <h3>Aktiver Kalender: {calendar.name}</h3>
          <div className="member-list">
            {members.map((member) => (
              <div className="member-row" key={member.id}>
                <span><strong>{member.name}</strong><small>{member.email}</small></span>
                <span className="role-label">{member.role === "owner" ? "Eigentümer" : member.role === "editor" ? "Bearbeiten" : "Ansehen"}</span>
              </div>
            ))}
          </div>
          {calendar.role === "owner" && !calendar.personal && (
            <>
              <form className="invite-form" onSubmit={(event) => {
                event.preventDefault();
                void invite();
              }}>
                <label>
                  <span>Person per E-Mail einladen</span>
                  <input type="email" required value={email} placeholder="name@example.de" onChange={(event) => setEmail(event.target.value)} />
                </label>
                <label>
                  <span>Berechtigung</span>
                  <select value={role} onChange={(event) => setRole(event.target.value as "editor" | "viewer")}>
                    <option value="editor">Bearbeiten</option>
                    <option value="viewer">Nur ansehen</option>
                  </select>
                </label>
                <button className="button primary" type="submit">Einladen</button>
              </form>
              {pending.length > 0 && (
                <div className="pending-invitations">
                  <strong>Offene Einladungen</strong>
                  {pending.map((invitation) => (
                    <div className="member-row" key={invitation.id}>
                      <span><strong>{invitation.email}</strong><small>läuft am {new Date(invitation.expiresAt).toLocaleDateString("de-DE")} ab</small></span>
                      <button className="button ghost" type="button" onClick={() => void revoke(invitation.id)}>Widerrufen</button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {calendar.personal && <p className="manager-hint">Erstelle zuerst einen gemeinsamen Kalender. Dein privater Kalender kann nicht geteilt werden.</p>}
          {calendar.role !== "owner" && !calendar.personal && <p className="manager-hint">Nur die Eigentümerperson kann neue Mitglieder einladen.</p>}
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="manager-hint">Alle Buchungen, Kontostände und Notizen eines gemeinsamen Kalenders sind für dessen Mitglieder sichtbar. Dein persönlicher Kalender bleibt getrennt.</p>
      </section>
    </dialog>
  );
}

export function App() {
  const session = useSession();

  useEffect(() => {
    if (!session.isPending && !session.error && !session.data?.user) {
      window.location.replace(authClient.loginUrl());
    }
  }, [session.data?.user, session.isPending, session.error]);

  if (session.isPending || (!session.data?.user && !session.error)) {
    return <main className="loading-screen"><span className="loading-mark" />Urlaubsplaner wird geladen …</main>;
  }
  if (session.error) {
    return (
      <main className="loading-screen">
        <span>Das IMANTAS-Konto konnte nicht geprüft werden.</span>
        <button className="button secondary" onClick={() => window.location.reload()}>Erneut versuchen</button>
      </main>
    );
  }
  if (!session.data?.user) {
    return <main className="loading-screen">Weiterleitung zur Anmeldung …</main>;
  }
  return <Planner user={session.data.user} />;
}
