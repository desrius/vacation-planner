import { useEffect, useMemo, useRef, useState } from "react";
import { authClient, useSession } from "./auth-client";
import { AppShell } from "@desrius/app-shell";
import {
  dateKey,
  dayLabel,
  defaultPlan,
  bookingDetails,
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
  type BookingType,
  type BookingDuration,
  type DayNote,
  type PlanState,
  type Region
} from "./calendar";

type SaveStatus = "loading" | "saved" | "saving" | "error";
type PlannerProps = {
  user: { name: string; email: string };
};

function Planner({ user }: PlannerProps) {
  const [year, setYear] = useState<number>(YEARS[0]);
  const [plan, setPlan] = useState<PlanState>(defaultPlan);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("loading");
  const [toast, setToast] = useState("");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
    authClient.authenticatedFetch(`/api/plans/${year}`)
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
                bookingDuration: savedPlan.bookingDuration === 0.5 ? 0.5 : 1,
                notes: savedPlan.notes ?? {}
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
      authClient.authenticatedFetch(`/api/plans/${year}`, {
        method: "PUT",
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

  function bookDay(key: string, type: BookingType | null) {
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
            : `Überstundenurlaub: ${hoursLabel(current.dailyHours * current.bookingDuration)} verbucht`
        );
      }
      return { ...current, bookings };
    });
    setSelectedDay(null);
  }

  function saveDayNote(key: string, note: DayNote) {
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
    if (!window.confirm(`Alle Eintragungen und Kontodaten für ${year} löschen?`)) return;
    setPlan(defaultPlan());
    showToast(`Urlaubsplaner ${year} zurückgesetzt`);
  }

  async function signOut() {
    await authClient.signOut();
    window.location.assign(authClient.loginUrl());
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
            <button className="button secondary" type="button" onClick={resetYear}>Jahr zurücksetzen</button>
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
            className={`save-status ${saveStatus === "error" ? "error" : ""}`}
            role="status"
            title={statusText}
          >
            <span aria-hidden="true" />
            <span className="save-status-text">{statusText}</span>
          </span>
        </div>
      </header>

      <main>
        <section className={`control-panel settings-panel ${settingsOpen ? "open" : ""}`} aria-label="Einstellungen">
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
            <strong>{dayLabel(summary.vacationUsed + summary.overtimeDays)}</strong>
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
            />
          ))}
        </section>
        <p className={`mobile-empty-bookings ${bookedMonths.size ? "" : "visible"}`}>
          Noch keine Urlaubstage, Überstunden oder Notizen für {year} eingetragen.
        </p>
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
      {selectedDay && (
        <DayActionSheet
          dayKey={selectedDay}
          plan={plan}
          onBook={(type) => bookDay(selectedDay, type)}
          onSaveNote={(note) => saveDayNote(selectedDay, note)}
          onClose={() => setSelectedDay(null)}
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
  onChangeMonth
}: {
  year: number;
  month: number;
  plan: PlanState;
  onToggle: (key: string) => void;
  onSelectDay: (key: string) => void;
  onChangeMonth: (month: number) => void;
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
                <span>{booking ? booking.type === "vacation" ? "Urlaub" : "Überstunden" : "Notiz"}</span>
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
  onSelect
}: {
  year: number;
  month: number;
  day: number;
  plan: PlanState;
  onToggle: (key: string) => void;
  onSelect: () => void;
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
      : `${booking.duration === 0.5 ? "½ " : ""}Ü.-Zeit`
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
        else if (!blocked) onToggle(key);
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
  onBook,
  onSaveNote,
  onClose
}: {
  dayKey: string;
  plan: PlanState;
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
      ? `${booking.type === "vacation" ? "Urlaub" : "Überstunden"} · ${dayLabel(booking.duration)}`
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
          <button className="day-action vacation" type="button" disabled={!bookable} onClick={() => onBook("vacation")}>
            Urlaub · {dayLabel(plan.bookingDuration)}
          </button>
          <button className="day-action overtime" type="button" disabled={!bookable} onClick={() => onBook("overtime")}>
            Überstunden · {hoursLabel(plan.dailyHours * plan.bookingDuration)}
          </button>
          <button className="day-action remove" type="button" disabled={!booking} onClick={() => onBook(null)}>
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
            <strong>Private Notiz</strong>
            <span>Nur für dich</span>
          </div>
          <label>
            <span>Titel</span>
            <input
              value={noteTitle}
              maxLength={80}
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
              placeholder="Details, Erinnerungen oder wichtige Hinweise"
              onChange={(event) => setNoteText(event.target.value)}
            />
          </label>
          <button className="button primary" type="submit">
            Notiz speichern
          </button>
          {(savedNote.title || savedNote.text) && (
            <button className="button ghost day-note-remove" type="button" onClick={() => onSaveNote({ title: "", text: "" })}>
              Notiz entfernen
            </button>
          )}
        </form>
        <p className="day-sheet-note">Die Dauer kannst du oben im Buchungsmenü auf 1 Tag oder ½ Tag ändern.</p>
      </section>
    </dialog>
  );
}

export function App() {
  const session = useSession();

  useEffect(() => {
    if (!session.isPending && !session.data?.user) {
      window.location.replace(authClient.loginUrl());
    }
  }, [session.data?.user, session.isPending]);

  if (session.isPending) {
    return <main className="loading-screen"><span className="loading-mark" />Urlaubsplaner wird geladen …</main>;
  }
  if (!session.data?.user) {
    return <main className="loading-screen">Weiterleitung zur Anmeldung …</main>;
  }
  return <Planner user={session.data.user} />;
}
