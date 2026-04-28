/**
 * time-formatter.mjs
 * UTC / local time formatting utilities
 */

function toDate(dateInput) {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatUtcTime(dateInput) {
  const d = toDate(dateInput);
  if (!d) return null;
  return d.toISOString().replace('T', ' ').slice(0, -5) + ' UTC';
}

export function formatLocalXTime(dateInput) {
  const d = toDate(dateInput);
  if (!d) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).formatToParts(d);

  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  const month = get('month');
  const day = get('day');
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');
  const dayPeriod = get('dayPeriod');
  const timeZoneName = get('timeZoneName');

  return `${month} ${day}, ${year} · ${hour}:${minute} ${dayPeriod} ${timeZoneName}`;
}

export function toLocalIso(dateInput) {
  const d = toDate(dateInput);
  if (!d) return null;
  const offset = d.getTimezoneOffset();
  const offsetAbs = Math.abs(offset);
  const offsetHours = String(Math.floor(offsetAbs / 60)).padStart(2, '0');
  const offsetMinutes = String(offsetAbs % 60).padStart(2, '0');
  const offsetSign = offset <= 0 ? '+' : '-';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${ms}${offsetSign}${offsetHours}:${offsetMinutes}`;
}
