// Dates from the database are plain days (2026-12-21); format them in UTC so they never shift.
export function day(value: string | null | undefined) {
  if (!value) return null;
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}

export function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

// Moments (messages, notices) are shown in the company's time zone, the same on the server and in the browser.
const plain = (text: string) => text.replace(/\u202f/g, " ");

export function clock(moment: string, timeZone: string) {
  return plain(new Date(moment).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone }));
}

export function dayIn(moment: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(moment));
}

// "Today", "Thursday, Dec 17" or, in another year, "Dec 17, 2025". Both days look like 2026-12-17.
export function dayName(date: string, today: string) {
  if (date === today) return "Today";
  if (date.slice(0, 4) !== today.slice(0, 4)) return day(date)!;
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
}
