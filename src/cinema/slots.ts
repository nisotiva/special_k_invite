import { dateKey, meetingCalendarToday, resolveLondonAppointment } from '../story/dateUtils.ts';

export const cinemaTimes = ['17:00', '18:00', '19:00', '20:00'];

export function lastBookingDate(now = new Date()) {
  const date = meetingCalendarToday(now);
  date.setDate(date.getDate() + 13);
  return date;
}

export function cinemaSlot(day: string, time: string, now = new Date()) {
  if (!cinemaTimes.includes(time) || day < dateKey(meetingCalendarToday(now)) || day > dateKey(lastBookingDate(now))) return null;
  const date = resolveLondonAppointment(day, time);
  return date && date > now ? date : null;
}

export function describeSlot(when: Date, zone: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: zone, day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  }).format(when);
}
