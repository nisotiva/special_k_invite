import { useEffect, useRef, useState } from 'react';
import { Calendar } from '../story/Calendar';
import { cinemaCalendarToday, cinemaSlot, cinemaTimes, describeSlot, firstCinemaTime, lastCinemaTime } from './slots';

const endpoint = import.meta.env.VITE_CINEMA_RSVP_URL?.trim();
const receiptKey = 'our-little-cinema:rsvp';
const accessKey = 'our-little-cinema:access';

function readAccess() {
  const key = new URLSearchParams(location.hash.slice(1)).get('invite');
  if (key) {
    history.replaceState(history.state, '', location.pathname + location.search);
    try { sessionStorage.setItem(accessKey, key); } catch { /* Optional. */ }
    return key;
  }
  try { return sessionStorage.getItem(accessKey) ?? ''; } catch { return ''; }
}

const token = readAccess();

function readReceipt() {
  try {
    const saved = localStorage.getItem(receiptKey);
    return saved && Number.isFinite(Date.parse(saved)) ? saved : '';
  } catch { return ''; }
}

export function Booking({ back }: { back: () => void }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [review, setReview] = useState(false);
  const [receipt, setReceipt] = useState(readReceipt);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const sending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const when = cinemaSlot(date, time, now);
  const canSend = Boolean(endpoint && token);
  const meeting = receipt ? new Date(receipt) : when;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { heading.current?.focus(); }, [review, receipt]);

  async function confirm() {
    if (sending.current || receipt || !canSend) return;
    if (!cinemaSlot(date, time)) {
      setReview(false);
      setNow(new Date());
      setMessage('Это время уже прошло. Выбери другой сеанс.');
      return;
    }
    sending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(endpoint!, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ date, time }),
        signal: AbortSignal.timeout(18000),
      });
      if (response.status === 409) {
        setMessage('Статус предыдущей отправки уточняется. Попробуй ещё раз чуть позже.');
        return;
      }
      if (response.status === 401) {
        setMessage('Открой личную ссылку из приглашения и попробуй снова.');
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (typeof result.when !== 'string' || !Number.isFinite(Date.parse(result.when))) throw new Error();
      setReceipt(result.when);
      try { localStorage.setItem(receiptKey, result.when); } catch { /* Server also records delivery. */ }
    } catch {
      setMessage('Не удалось подтвердить отправку. Выбранное время сохранено на этом экране. Попробуй ещё раз.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <section className="booking-card" aria-busy={busy}>
    <p className="small-caps">Our Little Pictures</p>
    <h1 ref={heading} tabIndex={-1}>{receipt ? 'До встречи, моя Луна!' : review ? 'Подтверди время' : 'Выбери сеанс'}</h1>
    {meeting && (review || receipt) ? <div className="booking-summary">
      <p>По Москве <strong>{describeSlot(meeting)} МСК</strong></p>
    </div> : <>
      <div className="date-panel">
        <Calendar selected={date} onSelect={value => { setDate(value); setMessage(''); }}
          today={cinemaCalendarToday(now)} />
      </div>
      {date && <fieldset className="slot-panel">
        <legend>Время по Москве</legend>
        <div className="slot-list" role="group" aria-label="Выбрать время на час">
          {cinemaTimes.map(value => <button key={value} type="button" className="secondary"
            disabled={!cinemaSlot(date, value, now)} aria-pressed={time === value}
            onClick={() => { setTime(value); setMessage(''); }}>{value}</button>)}
        </div>
        <label className="time-entry">
          <span>Точное время <small>12:00–22:00 МСК</small></span>
          <input type="time" value={time} min={firstCinemaTime} max={lastCinemaTime} step={60}
            aria-invalid={Boolean(time && !when)}
            onChange={event => { setTime(event.target.value); setMessage(''); }} />
        </label>
        {time && !when && <p className="slot-error" role="status">Выбери будущее время с 12:00 до 22:00 по Москве.</p>}
      </fieldset>}
    </>}
    {!receipt && <div className="booking-actions">
      <button className="secondary" disabled={busy} onClick={() => {
        if (review) { setReview(false); setMessage(''); } else back();
      }}>{review ? 'Изменить время' : 'Вернуться к билету'}</button>
      {review ? <button className="primary" disabled={busy || !canSend || !when} onClick={() => void confirm()}>{busy ? 'Отправляем…' : 'Подтвердить сеанс'}</button>
        : <button className="primary" disabled={!when} onClick={() => setReview(true)}>Продолжить</button>}
    </div>}
    {receipt && <p className="feedback">Время подтверждено. Увидимся на нашем киносвидании!</p>}
    {review && !receipt && !canSend && <p className="feedback">{!endpoint ? 'Отправка пока недоступна.' : 'Для отправки открой личную ссылку из приглашения.'}</p>}
    <p className="feedback" role="status">{message}</p>
  </section>;
}
