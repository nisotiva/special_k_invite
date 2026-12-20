import { useEffect, useRef, useState } from 'react';
import { Calendar } from '../story/Calendar';
import { cinemaCalendarToday, cinemaSlot, cinemaTimes, describeSlot, firstCinemaTime, lastCinemaTime } from './slots';

export function Booking({ back }: { back: () => void }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [selection, setSelection] = useState<Date | null>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'manual' | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const manualCopy = useRef<HTMLTextAreaElement>(null);
  const when = cinemaSlot(date, time, now);
  const dateAndTime = selection ? `${describeSlot(selection)} МСК` : '';

  useEffect(() => {
    if (selection) return;
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, [selection]);
  useEffect(() => { heading.current?.focus(); }, [selection]);
  useEffect(() => {
    if (copyStatus === 'manual') {
      manualCopy.current?.focus();
      manualCopy.current?.select();
    }
  }, [copyStatus]);

  async function copyDate() {
    try {
      await navigator.clipboard.writeText(dateAndTime);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('manual');
    }
  }

  function changeTime() {
    setCopyStatus(null);
    setNow(new Date());
    setSelection(null);
  }

  return <section className="booking-card">
    <p className="small-caps">Our Little Pictures</p>
    <h1 ref={heading} tabIndex={-1}>{selection ? 'Отправь мне её' : 'Выбери сеанс'}</h1>
    {selection ? <>
      <div className="booking-summary">
        <p>Дата и время <strong>{dateAndTime}</strong></p>
      </div>
      <div className="booking-actions">
        <button type="button" className="secondary" onClick={changeTime}>Изменить время</button>
        <button type="button" className="primary" onClick={() => void copyDate()}>Скопировать дату и время</button>
      </div>
      {copyStatus && <p className="feedback" role="status">
        {copyStatus === 'copied' ? 'Дата и время скопированы.' : 'Скопируй выделенную дату и время вручную.'}
      </p>}
      {copyStatus === 'manual' && <textarea ref={manualCopy} className="manual-copy" readOnly
        aria-label="Дата и время для копирования" rows={2} value={dateAndTime} />}
    </> : <>
      <div className="date-panel">
        <Calendar selected={date} onSelect={setDate} today={cinemaCalendarToday(now)} />
      </div>
      {date && <fieldset className="slot-panel">
        <legend>Время по Москве</legend>
        <div className="slot-list" role="group" aria-label="Выбрать время на час">
          {cinemaTimes.map(value => <button key={value} type="button" className="secondary"
            disabled={!cinemaSlot(date, value, now)} aria-pressed={time === value}
            onClick={() => setTime(value)}>{value}</button>)}
        </div>
        <label className="time-entry">
          <span>Точное время <small>12:00–22:00 МСК</small></span>
          <input type="time" value={time} min={firstCinemaTime} max={lastCinemaTime} step={60}
            aria-invalid={Boolean(time && !when)} onChange={event => setTime(event.target.value)} />
        </label>
        {time && !when && <p className="slot-error" role="status">Выбери будущее время с 12:00 до 22:00 по Москве.</p>}
      </fieldset>}
      <div className="booking-actions">
        <button type="button" className="secondary" onClick={back}>Вернуться к билету</button>
        <button type="button" className="primary" disabled={!when} onClick={() => {
          const current = cinemaSlot(date, time);
          if (current) setSelection(current);
          else setNow(new Date());
        }}>Продолжить</button>
      </div>
    </>}
  </section>;
}
