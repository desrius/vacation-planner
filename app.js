const YEAR = 2027;
const STORAGE_KEY = "urlaubsplaner-2027";
const monthNames = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const weekdayNames = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const state = {
    view: "year-list",
    mode: "vacation",
    month: 0,
    vacationTotal: 30,
    overtimeTotal: 40,
    dailyHours: 8,
    holidayRegion: "nrw",
    bookings: {}
};

const holidays = [
    { month: 0, day: 1, name: "Neujahr", regions: ["nrw", "nds"] },
    { month: 2, day: 26, name: "Karfreitag", regions: ["nrw", "nds"] },
    { month: 2, day: 29, name: "Ostermontag", regions: ["nrw", "nds"] },
    { month: 4, day: 1, name: "Tag der Arbeit", regions: ["nrw", "nds"] },
    { month: 4, day: 6, name: "Christi Himmelfahrt", regions: ["nrw", "nds"] },
    { month: 4, day: 17, name: "Pfingstmontag", regions: ["nrw", "nds"] },
    { month: 4, day: 27, name: "Fronleichnam", regions: ["nrw"] },
    { month: 9, day: 3, name: "Tag der Deutschen Einheit", regions: ["nrw", "nds"] },
    { month: 9, day: 31, name: "Reformationstag", regions: ["nds"] },
    { month: 10, day: 1, name: "Allerheiligen", regions: ["nrw"] },
    { month: 11, day: 25, name: "1. Weihnachtstag", regions: ["nrw", "nds"] },
    { month: 11, day: 26, name: "2. Weihnachtstag", regions: ["nrw", "nds"] }
];

const schoolVacations = [
    { start: "2026-12-23", end: "2027-01-06", name: "Weihnachtsferien", region: "nrw" },
    { start: "2027-03-22", end: "2027-04-03", name: "Osterferien", region: "nrw" },
    { start: "2027-05-18", end: "2027-05-18", name: "Pfingstferien", region: "nrw" },
    { start: "2027-07-19", end: "2027-08-31", name: "Sommerferien", region: "nrw" },
    { start: "2027-10-23", end: "2027-11-06", name: "Herbstferien", region: "nrw" },
    { start: "2027-12-24", end: "2028-01-08", name: "Weihnachtsferien", region: "nrw" },
    { start: "2026-12-23", end: "2027-01-09", name: "Weihnachtsferien", region: "nds" },
    { start: "2027-02-01", end: "2027-02-02", name: "Halbjahresferien", region: "nds" },
    { start: "2027-03-22", end: "2027-04-03", name: "Osterferien", region: "nds" },
    { start: "2027-05-07", end: "2027-05-07", name: "Tag nach Himmelfahrt", region: "nds" },
    { start: "2027-05-18", end: "2027-05-18", name: "Pfingstferien", region: "nds" },
    { start: "2027-07-08", end: "2027-08-18", name: "Sommerferien", region: "nds" },
    { start: "2027-10-16", end: "2027-10-30", name: "Herbstferien", region: "nds" },
    { start: "2027-12-23", end: "2028-01-08", name: "Weihnachtsferien", region: "nds" }
];

const elements = {
    calendar: document.querySelector("#calendar"),
    regionLabel: document.querySelector("#region-label"),
    vacationTotal: document.querySelector("#vacation-total"),
    overtimeTotal: document.querySelector("#overtime-total"),
    dailyHours: document.querySelector("#daily-hours"),
    holidayRegion: document.querySelector("#holiday-region"),
    vacationRemaining: document.querySelector("#vacation-remaining"),
    vacationUsed: document.querySelector("#vacation-used"),
    overtimeRemaining: document.querySelector("#overtime-remaining"),
    overtimeUsed: document.querySelector("#overtime-used"),
    totalFree: document.querySelector("#total-free"),
    workdaysNote: document.querySelector("#workdays-note"),
    monthPickerWrap: document.querySelector("#month-picker-wrap"),
    monthPicker: document.querySelector("#month-picker"),
    saveStatus: document.querySelector("#save-status"),
    toast: document.querySelector("#toast")
};

function dateKey(month, day) {
    return `${YEAR}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
}

function visibleHoliday(month, day) {
    const matches = holidays.filter((holiday) => holiday.month === month && holiday.day === day);
    const selected = matches.filter((holiday) => state.holidayRegion === "both" || holiday.regions.includes(state.holidayRegion));
    if (!selected.length) return null;
    return {
        names: selected.map((holiday) => holiday.name),
        regions: [...new Set(selected.flatMap((holiday) => holiday.regions))]
    };
}

function visibleSchoolVacation(month, day) {
    const key = dateKey(month, day);
    const selected = schoolVacations.filter((vacation) => {
        const regionMatches = state.holidayRegion === "both" || vacation.region === state.holidayRegion;
        return regionMatches && vacation.start <= key && vacation.end >= key;
    });
    if (!selected.length) return null;

    return {
        names: [...new Set(selected.map((vacation) => vacation.name))],
        regions: [...new Set(selected.map((vacation) => vacation.region))]
    };
}

function isWeekend(month, day) {
    const weekday = new Date(YEAR, month, day).getDay();
    return weekday === 0 || weekday === 6;
}

function isBookable(month, day) {
    return !isWeekend(month, day) && !visibleHoliday(month, day);
}

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!saved || typeof saved !== "object") throw new Error("Ungültiger Speicherstand");

        state.view = ["year-list", "all-months", "single-month"].includes(saved.view) ? saved.view : state.view;
        state.mode = ["vacation", "overtime", "remove"].includes(saved.mode) ? saved.mode : state.mode;
        state.month = Number.isInteger(Number(saved.month)) ? Math.min(11, Math.max(0, Number(saved.month))) : state.month;
        state.vacationTotal = finiteNumber(saved.vacationTotal, 30);
        state.overtimeTotal = finiteNumber(saved.overtimeTotal, 40);
        state.dailyHours = Math.max(0.5, finiteNumber(saved.dailyHours, 8));
        state.holidayRegion = ["nrw", "nds", "both"].includes(saved.holidayRegion) ? saved.holidayRegion : state.holidayRegion;
        state.bookings = {};
        if (saved.bookings && typeof saved.bookings === "object") {
            Object.entries(saved.bookings).forEach(([key, type]) => {
                if (/^2027-\d{2}-\d{2}$/.test(key) && ["vacation", "overtime"].includes(type)) {
                    state.bookings[key] = type;
                }
            });
        }
    } catch {
        localStorage.removeItem(STORAGE_KEY);
    }
}

let lastSavedAt = "";
function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        lastSavedAt = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
        elements.saveStatus.classList.remove("error");
        elements.saveStatus.innerHTML = `<span aria-hidden="true"></span>Gespeichert um ${lastSavedAt}`;
        return true;
    } catch {
        elements.saveStatus.classList.add("error");
        elements.saveStatus.innerHTML = `<span aria-hidden="true"></span>Speichern nicht möglich`;
        return false;
    }
}

function finiteNumber(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function formatNumber(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}

function dayLabel(value) {
    return `${formatNumber(value)} ${value === 1 ? "Tag" : "Tage"}`;
}

function hoursLabel(value) {
    return `${formatNumber(value)} Std.`;
}

function populateInputs() {
    elements.vacationTotal.value = state.vacationTotal;
    elements.overtimeTotal.value = state.overtimeTotal;
    elements.dailyHours.value = state.dailyHours;
    elements.holidayRegion.value = state.holidayRegion;
    updateRegionLabel();
    elements.monthPicker.innerHTML = monthNames.map((name, index) => `<option value="${index}">${name}</option>`).join("");
    elements.monthPicker.value = state.month;
    setActiveButtons("data-view", state.view);
    setActiveButtons("data-mode", state.mode);
}

function setActiveButtons(attribute, value) {
    document.querySelectorAll(`[${attribute}]`).forEach((button) => {
        button.classList.toggle("active", button.getAttribute(attribute) === value);
    });
}

function updateRegionLabel() {
    const labels = { nrw: "Nordrhein-Westfalen", nds: "Niedersachsen", both: "NRW + Niedersachsen" };
    elements.regionLabel.textContent = `${labels[state.holidayRegion]} · ${YEAR}`;
}

function renderSummary() {
    const entries = Object.entries(state.bookings).filter(([key]) => {
        const date = parseKey(key);
        return date.getFullYear() === YEAR && isBookable(date.getMonth(), date.getDate());
    });
    const vacationUsed = entries.filter(([, type]) => type === "vacation").length;
    const overtimeDays = entries.filter(([, type]) => type === "overtime").length;
    const overtimeHours = overtimeDays * state.dailyHours;
    const vacationRemaining = state.vacationTotal - vacationUsed;
    const overtimeRemaining = state.overtimeTotal - overtimeHours;

    elements.vacationRemaining.textContent = dayLabel(vacationRemaining);
    elements.vacationRemaining.style.color = vacationRemaining < 0 ? "var(--red)" : "";
    elements.vacationUsed.textContent = `${dayLabel(vacationUsed)} verplant`;
    elements.overtimeRemaining.textContent = hoursLabel(overtimeRemaining);
    elements.overtimeRemaining.style.color = overtimeRemaining < 0 ? "var(--red)" : "";
    elements.overtimeUsed.textContent = `${hoursLabel(overtimeHours)} / ${dayLabel(overtimeDays)} verplant`;
    elements.totalFree.textContent = dayLabel(vacationUsed + overtimeDays);
    elements.workdaysNote.textContent = vacationRemaining < 0 || overtimeRemaining < 0 ? "Kontingent wird überschritten" : "Wochenenden & Feiertage ausgenommen";
}

function monthWorkdays(month) {
    let count = 0;
    const totalDays = new Date(YEAR, month + 1, 0).getDate();
    for (let day = 1; day <= totalDays; day += 1) {
        if (isBookable(month, day)) count += 1;
    }
    return count;
}

function regionLabel(regions) {
    const labels = [];
    if (regions.includes("nrw")) labels.push("NRW");
    if (regions.includes("nds")) labels.push("NDS");
    return labels.join(" + ");
}

function renderDay(month, day) {
    const key = dateKey(month, day);
    const holiday = visibleHoliday(month, day);
    const schoolVacation = visibleSchoolVacation(month, day);
    const weekend = isWeekend(month, day);
    const blocked = weekend || Boolean(holiday);
    const booking = blocked ? undefined : state.bookings[key];
    const classNames = ["day"];
    const statuses = [];
    if (weekend) classNames.push("weekend");
    if (holiday) {
        classNames.push("holiday");
        statuses.push(...holiday.names);
    }
    if (schoolVacation) {
        classNames.push("school-vacation");
        statuses.push(...schoolVacation.names.map((name) => `${name} · ${regionLabel(schoolVacation.regions)}`));
    }
    if (booking === "vacation") {
        classNames.push("booked-vacation");
        statuses.push("Urlaub");
    } else if (booking === "overtime") {
        classNames.push("booked-overtime");
        statuses.push(`Überstunden · ${hoursLabel(state.dailyHours)}`);
    }

    const fullDate = new Date(YEAR, month, day).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    const details = statuses.length ? `, ${statuses.join(", ")}` : "";
    const holidayRegionDetail = holiday ? ` (${regionLabel(holiday.regions)})` : "";
    return `<button type="button" class="${classNames.join(" ")}" data-date="${key}" ${blocked ? "disabled" : ""} aria-label="${fullDate}${details}" title="${fullDate}${details}${holidayRegionDetail}">
    <span class="day-number">${day}</span>
    ${holiday ? '<span class="day-marker" aria-hidden="true"></span>' : ""}
    <span class="day-status">${statuses.join(" · ")}</span>
  </button>`;
}

function renderMonth(month) {
    const firstDay = (new Date(YEAR, month, 1).getDay() + 6) % 7;
    const totalDays = new Date(YEAR, month + 1, 0).getDate();
    const cells = [];
    for (let index = 0; index < firstDay; index += 1) cells.push('<span class="day empty" aria-hidden="true"></span>');
    for (let day = 1; day <= totalDays; day += 1) cells.push(renderDay(month, day));
    while (cells.length % 7 !== 0) cells.push('<span class="day empty" aria-hidden="true"></span>');

    const planned = Object.keys(state.bookings).filter((key) => {
        const date = parseKey(key);
        return date.getMonth() === month && isBookable(month, date.getDate());
    }).length;

    return `<article class="month-card">
    <header class="month-header"><h2>${monthNames[month]}</h2><span>${planned} / ${monthWorkdays(month)} verplant</span></header>
    <div class="calendar-body">
      <div class="weekdays">${weekdayNames.map((day) => `<span>${day}</span>`).join("")}</div>
      <div class="days-grid">${cells.join("")}</div>
    </div>
  </article>`;
}

function renderCalendar() {
    elements.calendar.className = `calendar ${state.view}`;
    const months = state.view === "single-month" ? [state.month] : monthNames.map((_, index) => index);
    elements.calendar.innerHTML = months.map(renderMonth).join("");
    elements.monthPickerWrap.hidden = state.view !== "single-month";
}

function render() {
    renderCalendar();
    renderSummary();
    saveState();
}

let toastTimer;
function showToast(message) {
    clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("visible");
    toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 2200);
}

function toggleBooking(key) {
    const date = parseKey(key);
    if (!isBookable(date.getMonth(), date.getDate())) return;

    if (state.mode === "remove") {
        if (state.bookings[key]) {
            delete state.bookings[key];
            showToast("Markierung entfernt");
        } else {
            showToast("An diesem Tag ist nichts markiert");
        }
    } else {
        const nextValue = state.bookings[key] === state.mode ? undefined : state.mode;
        if (nextValue) {
            state.bookings[key] = nextValue;
            showToast(state.mode === "vacation" ? "Urlaub eingetragen" : `Überstundenurlaub: ${hoursLabel(state.dailyHours)} verbucht`);
        } else {
            delete state.bookings[key];
            showToast("Markierung entfernt");
        }
    }
    render();
}

function updateNumericSetting(key, input) {
    state[key] = finiteNumber(input.value, 0);
    if (state[key] === 0 && (key === "dailyHours")) state[key] = 0.5;
    render();
}

document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
        state.view = button.dataset.view;
        setActiveButtons("data-view", state.view);
        render();
    });
});

document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
        state.mode = button.dataset.mode;
        setActiveButtons("data-mode", state.mode);
        saveState();
    });
});

elements.calendar.addEventListener("click", (event) => {
    const day = event.target.closest("[data-date]");
    if (day) toggleBooking(day.dataset.date);
});

elements.vacationTotal.addEventListener("input", () => updateNumericSetting("vacationTotal", elements.vacationTotal));
elements.overtimeTotal.addEventListener("input", () => updateNumericSetting("overtimeTotal", elements.overtimeTotal));
elements.dailyHours.addEventListener("input", () => updateNumericSetting("dailyHours", elements.dailyHours));
elements.holidayRegion.addEventListener("change", () => {
    state.holidayRegion = elements.holidayRegion.value;
    updateRegionLabel();
    render();
});
elements.monthPicker.addEventListener("change", () => {
    state.month = Number(elements.monthPicker.value);
    render();
});
document.querySelector("#previous-month").addEventListener("click", () => {
    state.month = (state.month + 11) % 12;
    elements.monthPicker.value = state.month;
    render();
});
document.querySelector("#next-month").addEventListener("click", () => {
    state.month = (state.month + 1) % 12;
    elements.monthPicker.value = state.month;
    render();
});
document.querySelector("#reset-button").addEventListener("click", () => {
    if (!window.confirm("Alle Eintragungen und Kontodaten für 2027 löschen?")) return;
    localStorage.removeItem(STORAGE_KEY);
    Object.assign(state, {
        view: "year-list",
        mode: "vacation",
        month: 0,
        vacationTotal: 30,
        overtimeTotal: 40,
        dailyHours: 8,
        holidayRegion: "nrw",
        bookings: {}
    });
    populateInputs();
    render();
    showToast("Urlaubsplaner zurückgesetzt");
});

loadState();
populateInputs();
render();
