import { parseDate } from '../story/dateUtils.ts';

export const cinemaZone = 'Europe/Moscow';
export const firstCinemaTime = '12:00';
export const lastCinemaTime = '22:00';
export const cinemaTimes = Array.from({ length: 11 }, (_, index) => `${index + 12}:00`);

const moscowDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: cinemaZone, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function cinemaCalendarToday(now = new Date()) {
  const parts = Object.fromEntries(moscowDay.formatToParts(now).map(part => [part.type, part.value]));
  return parseDate(`${parts.year}-${parts.month}-${parts.day}`)!;
}

export function cinemaSlot(day: string, time: string, now = new Date()) {
  if (!parseDate(day) || !/^\d{2}:[0-5]\d$/.test(time) || time < firstCinemaTime || time > lastCinemaTime) return null;
  const date = new Date(`${day}T${time}:00+03:00`);
  return date > now ? date : null;
}

const moscowSlot = new Intl.DateTimeFormat('ru-RU', {
  timeZone: cinemaZone, day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit',
});

export function describeSlot(when: Date) {
  return moscowSlot.format(when);
}
