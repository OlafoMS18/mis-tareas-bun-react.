const MEXICO_DATE_FORMATTER = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * Convierte una fecha ISO 8601 UTC a la hora local de México.
 * Ejemplo: "2026-12-16T20:30:00.000Z" -> "16 dic 2026, 14:30".
 */
export function formatMexicoDateTime(isoDate: string): string {
  const date = new Date(isoDate);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  return MEXICO_DATE_FORMATTER.format(date);
}
