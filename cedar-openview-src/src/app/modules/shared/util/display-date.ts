/**
 * A stored date and time as a reader writes one, in their own time zone. A value that is not a date
 * is returned as it is stored.
 */
export function displayDate(value: unknown, language: string | null | undefined): string {
  const stored = String(value ?? '');
  const date = new Date(stored);
  if (stored === '' || Number.isNaN(date.getTime())) return stored;
  // English is written as Workspace writes it, with the day first.
  const locale = !language || language === 'en' ? 'en-GB' : language;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}
