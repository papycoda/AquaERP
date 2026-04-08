/**
 * Formatting Utilities
 */
import { addWeeks, endOfISOWeek, getISOWeek, getISOWeekYear, startOfISOWeek } from 'date-fns';

export type NumericLike = number | string | null | undefined;

export function coerceNumber(value: NumericLike): number | null | undefined {
  if (value === null || value === undefined || value === '') {
    return value as null | undefined;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatDecimal(value: NumericLike, fallback = '-'): string {
  const numericValue = coerceNumber(value);
  if (numericValue === null || numericValue === undefined) {
    return fallback;
  }

  return Number.isInteger(numericValue)
    ? String(numericValue)
    : numericValue.toFixed(2);
}

/**
 * Format minutes as "Xh Ym"
 */
export function formatMinutes(minutes: number): string {
  if (minutes < 0) return '0m';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins}m`;
}

/**
 * Format date as "Mon, Jan 1"
 */
export function formatDate(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}

/**
 * Format date as "Jan 1, 2024"
 */
export function formatFullDate(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

/**
 * Format time as "9:30 AM"
 */
export function formatTime(timeStr: string | Date): string {
  const date = typeof timeStr === 'string' ? new Date(timeStr) : timeStr;
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
}

/**
 * Format date as "YYYY-MM-DD" for API
 */
export function toApiDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Get week start (Monday) for a given date
 */
export function getWeekStart(date: Date = new Date()): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Get week end (Sunday) for a given date
 */
export function getWeekEnd(date: Date = new Date()): Date {
  const weekStart = getWeekStart(date);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);
  return weekEnd;
}

/**
 * Get dates in a week
 */
export function getWeekDates(weekStart: Date): Date[] {
  const dates: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    dates.push(d);
  }
  return dates;
}

/**
 * Check if date is today
 */
export function isToday(dateStr: string | Date): boolean {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  const today = new Date();
  return date.toDateString() === today.toDateString();
}

/**
 * Get relative time (e.g., "2 hours ago")
 */
export function getRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDate(dateStr);
}

/**
 * Get ISO week string from date (e.g., "2025-W08")
 */
export function getWeekParam(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = getISOWeekYear(d);
  const weekNum = getISOWeek(d);
  return `${year}-W${weekNum.toString().padStart(2, '0')}`;
}

/**
 * Parse ISO week string to week range
 * @param param - ISO week string like "2025-W08" or null for current week
 */
export function getWeekFromParam(param: string | null): { start: Date; end: Date } {
  if (!param) {
    return { start: getWeekStart(), end: getWeekEnd() };
  }

  const match = param.match(/(\d{4})-W(\d{2})/);
  if (!match) {
    return { start: getWeekStart(), end: getWeekEnd() };
  }

  const [, year, week] = match;
  const yearNum = parseInt(year, 10);
  const weekNum = parseInt(week, 10);

  const isoWeek1Start = startOfISOWeek(new Date(yearNum, 0, 4));
  const weekStart = addWeeks(isoWeek1Start, weekNum - 1);
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = endOfISOWeek(weekStart);
  weekEnd.setHours(23, 59, 59, 999);

  return { start: weekStart, end: weekEnd };
}

/**
 * Format week range as display string
 */
export function formatWeekRange(weekStart: Date, weekEnd: Date): string {
  const start = formatDate(weekStart);
  const end = formatDate(weekEnd);
  const startYear = weekStart.getFullYear();
  const endYear = weekEnd.getFullYear();

  if (startYear !== endYear) {
    return `${start}, ${startYear} - ${end}, ${endYear}`;
  }
  return `${start} - ${end}`;
}
