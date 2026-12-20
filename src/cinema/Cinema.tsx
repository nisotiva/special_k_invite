import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Booking } from './Booking';
import { tracks, checkAnswer } from './tracks';
import { asset, useRecord } from './useRecord';

type Stage = 'intro' | 'quest' | 'projection' | 'ticket' | 'booking';
type Progress = { stage: Stage; index: number; solved: boolean; hints: number };
const first: Progress = { stage: 'intro', index: 0, solved: false, hints: 0 };
const progressKey = 'our-little-cinema:progress:v1';

function readProgress(): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(progressKey) ?? 'null');
    if (data && Number.isInteger(data.index) && data.index >= 0 && data.index < tracks.length
      && typeof data.solved === 'boolean' && Number.isInteger(data.hints) && data.hints >= 0 && data.hints <= 3
      && ['intro', 'quest', 'projection', 'ticket', 'booking'].includes(data.stage)) {
      return { ...data, stage: data.stage === 'projection' ? 'ticket' : data.stage };
    }
  } catch { /* Storage may be disabled. */ }
  return first;
}

function Moon({ count }: { count: number }) {
  return <div className="cinema-progress" role="img" aria-label={`Открыто пластинок: ${count} из 7`}>
    <div className="moon" aria-hidden="true">☾</div>
    {tracks.map(({ id }, i) => <span key={id} className={i < count ? 'star lit' : 'star'}
      aria-hidden="true" style={{ '--angle': `${i * 43 - 129}deg` } as CSSProperties}>✦</span>)}
  </div>;
}

function RecordDeck({ track, solved, playing }: { track: typeof tracks[number]; solved: boolean; playing: boolean }) {
  const [coverError, setCoverError] = useState(false);
  return <div className={`deck ${solved ? 'deck-solved' : ''}`} aria-hidden="true">
    <div className="hardware-shadow" />
    <div className={`vinyl ${solved ? (playing ? 'vinyl-active' : 'vinyl-active vinyl-paused') : ''}`}>
      <div className="vinyl-label"><span>☉<br />☾</span>
        {solved && !coverError && <img src={asset(track.cover)} alt="" onError={() => setCoverError(true)} />}
      </div>
    </div>
    <div className="tonearm"><i /></div>
    <div className="deck-knob" />
    <div className="deck-led" />
    <div className="deck-brand">OUR LITTLE CINEMA</div>
  </div>;
}

function Projection({ complete }: { complete: () => void }) {
  const [count, setCount] = useState(3);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      complete();
      return;
    }
    const tick = window.setInterval(() => setCount(previous => Math.max(0, previous - 1)), 850);
    const finish = window.setTimeout(complete, 4100);
    return () => { window.clearInterval(tick); window.clearTimeout(finish); };
  }, [complete]);
  return <div className={`projection ${count === 0 ? 'curtains-open' : ''}`}>
    <div className="projector" aria-hidden="true"><i /><i /><b /></div>
    <div className="projection-screen" aria-hidden="true"><span key={count}>{count || '✦'}</span></div>
    <div className="curtain curtain-left" /><div className="curtain curtain-right" />
    <button className="secondary projection-skip" onClick={complete}>Открыть приглашение</button>
  </div>;
}

function Ticket({ accept }: { accept: () => void }) {
  return <section className="ticket">
    <div className="ticket-stub"><span>OUR LITTLE PICTURES</span><span aria-hidden="true">☉ &nbsp; ☾</span></div>
    <div className="ticket-body">
      <p className="small-caps">Кинобилет для Даши</p>
      <h1>Два голоса,<br />одна история</h1>
      <p className="signature ticket-greeting">Моя дорогая Луна!</p>
      <p>У каждой прекрасной истории есть свой саундтрек, и наш ты уже прекрасно знаешь.</p>
      <p>Однажды ты упомянула, что хотела бы попробовать себя в озвучке фильмов. И хоть, возможно, ты уже забыла об этом маленьком разговоре, я запомнил)</p>
      <p>Поэтому приглашаю тебя на наше маленькое киносвидание, где на этот раз мы будем не зрителями, а актерами. Будем озвучивать героев фильмов, импровизировать, смеяться и создавать свои собственные версии их историй.</p>
      <p>Мне хочется, чтобы мы вместе исполняли даже самые маленькие твои желания.</p>
      <p className="signature"><strong><em>С любовью, твое Солнце.</em></strong></p>
      <button className="primary" onClick={accept}>Принимаю главную роль</button>
    </div>
  </section>;
}

export function Cinema() {
  const [progress, setProgress] = useState(readProgress);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [dimming, setDimming] = useState(false);
  const dimTimer = useRef<number | undefined>(undefined);
  const stageFocus = useRef<HTMLDivElement>(null);
  const track = tracks[progress.index];
  const record = useRecord(track);
  const { stage, index, solved, hints } = progress;
  const isLast = index === tracks.length - 1;
  const count = stage === 'intro' ? 0 : stage === 'quest' ? index + Number(solved) : tracks.length;

  useEffect(() => {
    try { localStorage.setItem(progressKey, JSON.stringify(progress)); } catch { /* Optional. */ }
  }, [progress]);
  useEffect(() => {
    if (stage !== 'intro') stageFocus.current?.focus();
  }, [stage, index]);

  function changeStage(value: Stage) {
    setProgress(previous => ({ ...previous, stage: value }));
  }

  useEffect(() => () => window.clearTimeout(dimTimer.current), []);

  const openTicket = useCallback(() => setProgress(previous => ({ ...previous, stage: 'ticket' })), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!answer.trim() || solved) return;
    const result = checkAnswer(track, answer);
    if (result === 'original') setFeedback('По оригиналу правильно, но вспомни, как мы решили назвать нашу доченьку ❤️');
    else if (result === 'try-again') setFeedback('Может, вспомнишь, если пропоёшь строчку? Можно взять подсказку.');
    else {
      setFeedback('');
      setProgress(previous => ({ ...previous, solved: true }));
      void record.play(true);
    }
  }

  function next() {
    if (dimming || (isLast && record.playing)) return;
    record.reset(true);
    setAnswer('');
    setFeedback('');
    if (isLast) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        openTicket();
        return;
      }
      setDimming(true);
      dimTimer.current = window.setTimeout(() => {
        setDimming(false);
        changeStage('projection');
      }, 460);
    } else setProgress({ stage: 'quest', index: index + 1, solved: false, hints: 0 });
  }

  function restart() {
    if (!window.confirm('Начать квест с первой пластинки?')) return;
    window.clearTimeout(dimTimer.current);
    setDimming(false);
    record.reset();
    setAnswer('');
    setFeedback('');
    setProgress(first);
  }

  return <main className={`cinema cinema-${stage}`} style={{ '--track-color': track.color } as CSSProperties}>
    <audio ref={record.audio} preload="none" onTimeUpdate={record.updateTime} onEnded={record.onEnded} />
    <header className="cinema-header">
      <span className="brand"><i aria-hidden="true">☉</i> OUR LITTLE WORLD</span>
      {stage !== 'intro' && stage !== 'projection' && <button className="secondary" onClick={restart}>Начать заново</button>}
    </header>
    <div ref={stageFocus} className="cinema-stage" tabIndex={-1}>
      {(stage === 'intro' || stage === 'quest') && <div className={dimming ? "cinema-split dimming" : "cinema-split"}>
        <div className="deck-column">
          <Moon count={count} />
          <RecordDeck key={track.id} track={track} solved={solved} playing={record.playing || Boolean(record.notice)} />
        </div>
        {stage === 'intro' ? <section className="cinema-copy">
          <div className="small-caps">Our Little Cinema</div>
          <h1>Саундтрек<br />нашей истории</h1>
          <p className="signature">Моя дорогая Луна!</p>
          <p>У каждой прекрасной истории есть свой саундтрек. И сегодня я хочу проверить, насколько хорошо ты помнишь наш.</p>
          <p>Семь пластинок, семь песен и один маленький сюрприз, который ждет тебя в конце.</p>
          <button className="primary" onClick={() => { record.unlock(); changeStage('quest'); }}>Поставить первую пластинку <span aria-hidden="true">↗</span></button>
        </section> : <section key={track.id} className="cinema-copy quest-copy">
          <p className="small-caps">Пластинка {index + 1} из {tracks.length}</p>
          <h1 key={solved ? 'title' : 'prompt'} className={solved ? 'answer-reveal' : undefined}>{solved ? track.title : 'Вспомни слова'}</h1>
          {solved && <p className="artist">{track.artist}</p>}
          <p className={`lyrics ${solved ? 'lyrics-solved' : ''}`}>{track.lyrics.split('___').map((text, i) => <span key={i}>
            {i > 0 && <strong className="lyric-blank">{solved ? track.answers[0] : (answer.trim() || '______')}</strong>}{text}</span>)}</p>
          {!solved ? <>
            <form onSubmit={submit} className="answer-form">
              <label htmlFor="song-answer">Пропущенные слова</label>
              <div><input id="song-answer" value={answer} maxLength={48} autoComplete="off" spellCheck={false}
                onChange={event => { setAnswer(event.target.value); setFeedback(''); }} required placeholder="Твой ответ" />
              <button className="primary" type="submit">Проверить</button></div>
            </form>
            <button className="secondary hint-button" disabled={hints === 3} onClick={() => setProgress(previous => ({ ...previous, hints: previous.hints + 1 }))}>
              {hints === 3 ? 'Все подсказки открыты' : 'Открыть подсказку'}
            </button>
            <div aria-live="polite">
              {hints > 0 && <ol className="hints">{track.hints.slice(0, hints).map((hint, i) => <li className="hint-reveal" key={hint}>{['Исполнитель', 'Песня', 'Пропуск'][i]} · {hint}</li>)}</ol>}
              {feedback && <p key={feedback} className="feedback answer-reveal">{feedback}</p>}
            </div>
          </> : <>
            <p className="feedback answer-reveal" role="status">{track.message}</p>
            <div className="sound-controls">
              <button className="secondary" onClick={() => record.playing ? record.stop() : void record.play()}>
                {record.playing ? 'Пауза' : 'Воспроизвести'}
              </button>
              <button className="secondary" onClick={() => void record.play(true)}>Сначала</button>
              <label>Громкость <input type="range" min="0" max="1" step="0.01" value={record.volume} onChange={event => record.setVolume(event.target.valueAsNumber)} /></label>
              <progress aria-label="Воспроизведение" max={track.duration} value={record.elapsed} />
              {record.notice && <span role="status">{record.notice}</span>}
            </div>
            <button className="primary answer-reveal" disabled={dimming || (isLast && record.playing)} onClick={next}>{isLast ? 'Открыть сюрприз' : 'Следующая пластинка'} <span aria-hidden="true">↗</span></button>
          </>}
        </section>}
      </div>}
      {stage === 'projection' && <Projection complete={openTicket} />}
      {stage === 'ticket' && <Ticket accept={() => changeStage('booking')} />}
      {stage === 'booking' && <Booking back={() => changeStage('ticket')} />}
    </div>
    <footer className="cinema-footer"><span aria-hidden="true">☉ &nbsp; ───── &nbsp; ☾</span></footer>
  </main>;
}
