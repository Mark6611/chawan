// The brew time behind the "NOW · 14:32" line on both session forms. Tappable,
// so a bowl can be logged after the fact — and only after the fact.
//
// Both forms carried their own copy of this, and both let a time in the future
// through. A bowl dated next June sorted to the top of the log for months, was
// reported on Today as "LAST · JUST NOW", and counted toward "this week".

/** An ISO timestamp as the value a `datetime-local` field wants, in local time. */
export function isoToLocal(iso: string): string {
	const d = new Date(iso);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The latest moment the field may be set to: now. Used as its `max`. */
export function latestLocal(now: Date = new Date()): string {
	return isoToLocal(now.toISOString());
}

/** A `datetime-local` value read back as a brew time. A cleared or unreadable
 *  field gives `null` — keep the time the form already had. A time still to
 *  come is brought back to now: no bowl has been drunk tomorrow. */
export function brewTimeFromInput(value: string, now: Date = new Date()): string | null {
	if (!value) return null;
	const d = new Date(value);
	if (Number.isNaN(d.getTime())) return null;
	return (d.getTime() > now.getTime() ? now : d).toISOString();
}
