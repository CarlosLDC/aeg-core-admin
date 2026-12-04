/** Días que cubre el reporte semanal: del inicio al mismo día de la semana siguiente. */
export const WEEKLY_REPORT_SPAN_DAYS = 7;

export function addIsoDays(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function weeklyReportEnd(startIso: string): string {
  return addIsoDays(startIso, WEEKLY_REPORT_SPAN_DAYS);
}
