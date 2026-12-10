import { useTheme } from "../theme";

/**
 * Month calendar for the DatePicker. Dates are plain calendar days, kept as
 * "YYYY-MM-DD" strings in form state: no time zone can shift them, the model
 * reads them as is, and validation rules see a non-empty value.
 */

/** "YYYY-MM-DD" for a calendar day, or null when the input is not a date. */
export function toDay(value: unknown): string | null {
  const d = fromDay(value);
  if (!d) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A local Date at midnight. "YYYY-MM-DD" is read as a local day, not UTC midnight. */
export function fromDay(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value.getFullYear(), value.getMonth(), value.getDate());
  if (typeof value !== "string" || !value.trim()) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (m) {
    const [y, mo, da] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    const d = new Date(y, mo, da);
    // new Date() rolls 2024-02-30 over to March 1: refuse days that do not exist.
    return d.getFullYear() === y && d.getMonth() === mo && d.getDate() === da ? d : null;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Same day in another month, clamped to that month's last day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: Date, n: number): Date {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
}

/** Weeks of a month, Monday first; null pads the days outside the month. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

const sameDay = (a: Date | null, b: Date | null) => !!a && !!b && a.getTime() === b.getTime();

/** Month and weekday names in the user's language. */
function names(cursor: Date) {
  const title = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(cursor);
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
  // 2024-01-01 was a Monday.
  const heads = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, 1 + i)).replace(".", "").slice(0, 2));
  return { title: title.charAt(0).toUpperCase() + title.slice(1), heads };
}

export interface CalendarProps {
  /** The highlighted day (keyboard cursor); its month is shown. */
  cursor: Date;
  /** Selected day, or both ends of a range. */
  from: Date | null;
  to?: Date | null;
  onPick: (day: Date) => void;
  onMonth: (delta: number) => void;
}

/** A month grid: cursor on the highlighted day, selection marked, click a day to pick it. */
export function Calendar({ cursor, from, to = null, onPick, onMonth }: CalendarProps) {
  const t = useTheme();
  const today = fromDay(new Date());
  const { title, heads } = names(cursor);
  const inRange = (d: Date) => !!from && !!to && d > from && d < to;

  return (
    <box flexDirection="column" backgroundColor={t.sunk} paddingX={1} alignSelf="flex-start">
      <box flexDirection="row" justifyContent="space-between" width={20}>
        <box onMouseDown={() => onMonth(-1)}>
          <text fg={t.muted}>‹</text>
        </box>
        <text fg={t.text}>
          <strong>{title}</strong>
        </text>
        <box onMouseDown={() => onMonth(1)}>
          <text fg={t.muted}>›</text>
        </box>
      </box>
      <text fg={t.faint}>{heads.map((h) => h.padStart(2)).join(" ")}</text>
      {monthGrid(cursor.getFullYear(), cursor.getMonth()).map((week, w) => (
        <box key={w} flexDirection="row">
          {week.map((day, i) => {
            const sep = i ? " " : "";
            if (!day) return <text key={i}>{`${sep}  `}</text>;
            const label = String(day.getDate()).padStart(2);
            const isCursor = sameDay(day, cursor);
            const selected = sameDay(day, from) || sameDay(day, to);
            const fg = isCursor ? t.onAccent : selected ? t.accent : inRange(day) || sameDay(day, today) ? t.text : t.muted;
            const bg = isCursor ? t.accent : inRange(day) ? t.border : undefined;
            return (
              <box key={i} onMouseDown={() => onPick(day)}>
                <text>
                  {sep}
                  <span fg={fg} bg={bg}>
                    {/* Selected days are bold, today is underlined: never confused. */}
                    {selected ? <b>{label}</b> : sameDay(day, today) ? <u>{label}</u> : label}
                  </span>
                </text>
              </box>
            );
          })}
        </box>
      ))}
    </box>
  );
}
