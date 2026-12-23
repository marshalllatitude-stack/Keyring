// Turns a database refusal into words a person can act on.
export type DbError = { code?: string; message: string } | null;

export function explain(error: DbError): string {
  if (!error) return "";
  if (error.code === "P0001") return error.message; // raised by our own rules, already in plain words
  if (error.code === "23505") {
    if (error.message.includes("properties_name")) return "A property with that name already exists.";
    if (error.message.includes("vendors_name")) return "A vendor with that name already exists.";
    return "That's already on this property.";
  }
  if (error.code === "23514" && /url|website/.test(error.message)) return "That web address doesn't look right. It should start with https://";
  if (error.code === "23514" && error.message.includes("bathrooms")) return "Bathrooms go in halves, like 2 or 2.5.";
  if (["23514", "22P02", "22003", "22007", "22008"].includes(error.code ?? "")) return "One of the values isn't valid. Check the numbers and dates.";
  if (error.code === "42501") return "Your role doesn't allow that change.";
  console.error("Property save failed", error.code, error.message);
  return "That didn't save. Try again.";
}
