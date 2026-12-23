export const YEARS = [2027, 2028, 2029, 2030] as const;
export const MONTH_NAMES = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember"
];
export const WEEKDAY_NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export type BookingType = "vacation" | "overtime" | "unpaid";
export type BookingDuration = 0.5 | 1;
export type Booking = {
  type: BookingType;
  duration: BookingDuration;
};
export type BookingValue = BookingType | Booking;
export type DayNote = {
  title: string;
  text: string;
};
export type Region = "nrw" | "nds" | "both";
export type CalendarView = "year-list" | "all-months" | "single-month";
export type CalendarRole = "owner" | "editor" | "viewer";
export type CalendarSummary = {
  id: string;
  name: string;
  ownerId: string;
  personal: boolean;
  role: CalendarRole;
};
export type CalendarInvitation = {
  id: string;
  role: "editor" | "viewer";
  calendarName: string;
  inviterName: string;
  expiresAt: string;
};
export type CalendarMember = {
  id: string;
  name: string;
  email: string;
  role: CalendarRole;
};
export type CalendarChange = {
  id: string;
  revision: number;
  changedDates: string[];
  actorId: string;
  actorName: string;
  createdAt: string;
};

export type PlanState = {
  vacationTotal: number;
  overtimeTotal: number;
  dailyHours: number;
  holidayRegion: Region;
  schoolVacationRegion: Region;
  view: CalendarView;
  mode: BookingType | "remove";
  bookingDuration: BookingDuration;
  month: number;
  bookings: Record<string, BookingValue>;
  notes: Record<string, DayNote>;
};

const schoolVacations = [
  ["2026-12-23", "2027-01-06", "Weihnachtsferien", "nrw"],
  ["2027-03-22", "2027-04-03", "Osterferien", "nrw"],
  ["2027-05-18", "2027-05-18", "Pfingstferien", "nrw"],
  ["2027-07-19", "2027-08-31", "Sommerferien", "nrw"],
  ["2027-10-23", "2027-11-06", "Herbstferien", "nrw"],
  ["2027-12-24", "2028-01-08", "Weihnachtsferien", "nrw"],
  ["2026-12-23", "2027-01-09", "Weihnachtsferien", "nds"],
  ["2027-02-01", "2027-02-02", "Halbjahresferien", "nds"],
  ["2027-03-22", "2027-04-03", "Osterferien", "nds"],
  ["2027-05-07", "2027-05-07", "Tag nach Himmelfahrt", "nds"],
  ["2027-05-18", "2027-05-18", "Pfingstferien", "nds"],
  ["2027-07-08", "2027-08-18", "Sommerferien", "nds"],
  ["2027-10-16", "2027-10-30", "Herbstferien", "nds"],
  ["2027-12-23", "2028-01-08", "Weihnachtsferien", "nds"],
  ["2028-04-10", "2028-04-22", "Osterferien", "nrw"],
  ["2028-07-10", "2028-08-22", "Sommerferien", "nrw"],
  ["2028-10-23", "2028-11-04", "Herbstferien", "nrw"],
  ["2028-12-21", "2029-01-05", "Weihnachtsferien", "nrw"],
  ["2028-01-31", "2028-02-01", "Halbjahresferien", "nds"],
  ["2028-04-10", "2028-04-22", "Osterferien", "nds"],
  ["2028-05-26", "2028-05-26", "Tag nach Himmelfahrt", "nds"],
  ["2028-06-06", "2028-06-06", "Pfingstferien", "nds"],
  ["2028-07-20", "2028-08-30", "Sommerferien", "nds"],
  ["2028-10-02", "2028-10-02", "Tag vor dem 3. Oktober", "nds"],
  ["2028-10-23", "2028-11-04", "Herbstferien", "nds"],
  ["2028-12-27", "2029-01-06", "Weihnachtsferien", "nds"],
  ["2029-03-26", "2029-04-07", "Osterferien", "nrw"],
  ["2029-05-22", "2029-05-22", "Pfingstferien", "nrw"],
  ["2029-07-02", "2029-08-14", "Sommerferien", "nrw"],
  ["2029-10-15", "2029-10-27", "Herbstferien", "nrw"],
  ["2029-12-20", "2030-01-04", "Weihnachtsferien", "nrw"],
  ["2029-02-01", "2029-02-02", "Halbjahresferien", "nds"],
  ["2029-03-19", "2029-04-03", "Osterferien", "nds"],
  ["2029-04-30", "2029-04-30", "Tag vor dem 1. Mai", "nds"],
  ["2029-05-11", "2029-05-11", "Tag nach Himmelfahrt", "nds"],
  ["2029-05-22", "2029-05-22", "Pfingstferien", "nds"],
  ["2029-07-19", "2029-08-29", "Sommerferien", "nds"],
  ["2029-10-04", "2029-10-05", "Tage nach dem 3. Oktober", "nds"],
  ["2029-10-22", "2029-11-02", "Herbstferien", "nds"],
  ["2029-12-21", "2030-01-05", "Weihnachtsferien", "nds"],
  ["2030-04-15", "2030-04-27", "Osterferien", "nrw"],
  ["2030-06-24", "2030-08-06", "Sommerferien", "nrw"],
  ["2030-01-31", "2030-02-01", "Halbjahresferien", "nds"],
  ["2030-04-08", "2030-04-23", "Osterferien", "nds"],
  ["2030-05-31", "2030-05-31", "Tag nach Himmelfahrt", "nds"],
  ["2030-06-11", "2030-06-11", "Pfingstferien", "nds"],
  ["2030-07-11", "2030-08-21", "Sommerferien", "nds"]
] as const;

export function defaultPlan(): PlanState {
  return {
    vacationTotal: 30,
    overtimeTotal: 40,
    dailyHours: 8,
    holidayRegion: "nrw",
    schoolVacationRegion: "nrw",
    view: "year-list",
    mode: "vacation",
    bookingDuration: 1,
    month: 0,
    bookings: {},
    notes: {}
  };
}

export function bookingDetails(booking: BookingValue | undefined): Booking | undefined {
  if (typeof booking === "string") return { type: booking, duration: 1 };
  return booking;
}

export function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function easterDate(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

export function visibleHoliday(year: number, month: number, day: number, region: Region) {
  const easter = easterDate(year);
  const holidays = [
    ...[
      [-2, "Karfreitag", ["nrw", "nds"]],
      [1, "Ostermontag", ["nrw", "nds"]],
      [39, "Christi Himmelfahrt", ["nrw", "nds"]],
      [50, "Pfingstmontag", ["nrw", "nds"]],
      [60, "Fronleichnam", ["nrw"]]
    ].map(([offset, name, regions]) => {
      const date = addDays(easter, Number(offset));
      return { month: date.getMonth(), day: date.getDate(), name: String(name), regions: regions as string[] };
    }),
    { month: 0, day: 1, name: "Neujahr", regions: ["nrw", "nds"] },
    { month: 4, day: 1, name: "Tag der Arbeit", regions: ["nrw", "nds"] },
    { month: 9, day: 3, name: "Tag der Deutschen Einheit", regions: ["nrw", "nds"] },
    { month: 9, day: 31, name: "Reformationstag", regions: ["nds"] },
    { month: 10, day: 1, name: "Allerheiligen", regions: ["nrw"] },
    { month: 11, day: 25, name: "1. Weihnachtstag", regions: ["nrw", "nds"] },
    { month: 11, day: 26, name: "2. Weihnachtstag", regions: ["nrw", "nds"] }
  ].filter(
    (holiday) =>
      holiday.month === month &&
      holiday.day === day &&
      (region === "both" || holiday.regions.includes(region))
  );

  return holidays.length
    ? { names: holidays.map((holiday) => holiday.name), regions: [...new Set(holidays.flatMap((holiday) => holiday.regions))] }
    : null;
}

export function visibleSchoolVacation(year: number, month: number, day: number, region: Region) {
  const key = dateKey(year, month, day);
  const matches = schoolVacations.filter(
    ([start, end, , vacationRegion]) =>
      (region === "both" || vacationRegion === region) && start <= key && end >= key
  );
  return matches.length
    ? {
        names: [...new Set(matches.map((vacation) => vacation[2]))],
        regions: [...new Set(matches.map((vacation) => vacation[3]))]
      }
    : null;
}

export function isBookable(year: number, month: number, day: number, region: Region) {
  const weekday = new Date(year, month, day).getDay();
  return weekday !== 0 && weekday !== 6 && !visibleHoliday(year, month, day, region);
}

export function summarizePlan(plan: PlanState, year: number) {
  const days = { vacation: 0, overtime: 0, unpaid: 0 };
  for (const [key, value] of Object.entries(plan.bookings)) {
    const date = parseKey(key);
    if (date.getFullYear() !== year || !isBookable(year, date.getMonth(), date.getDate(), plan.holidayRegion)) continue;
    const booking = bookingDetails(value);
    if (booking) days[booking.type] += booking.duration;
  }
  const overtimeHours = days.overtime * plan.dailyHours;
  return {
    vacationUsed: days.vacation,
    overtimeDays: days.overtime,
    unpaidDays: days.unpaid,
    overtimeHours,
    vacationRemaining: plan.vacationTotal - days.vacation,
    overtimeRemaining: plan.overtimeTotal - overtimeHours
  };
}

export function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}

export function dayLabel(value: number) {
  return `${formatNumber(value)} ${value === 1 ? "Tag" : "Tage"}`;
}

export function hoursLabel(value: number) {
  return `${formatNumber(value)} Std.`;
}

export function bookingLabel(type: BookingType) {
  return type === "vacation" ? "Urlaub" : type === "overtime" ? "Überstunden" : "Unbezahlter Urlaub";
}

export function unpaidCostCents(days: number, dailyCostCents: number) {
  return Math.round(days * dailyCostCents);
}

export function euroLabel(cents: number) {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function shortRegionLabel(regions: string[]) {
  return regions.map((region) => (region === "nrw" ? "NRW" : "NDS")).join(" + ");
}
