import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { Booking } from './Booking';
import { tracks, checkAnswer } from './tracks';
import { asset, useRecord } from './useRecord';

const questSwitchMs = 160;
type QuestTransition = 'solve' | 'next';

type Stage = 'intro' | 'quest' | 'projection' | 'ticket' | 'booking';
type Progress = { stage: Stage; index: number; solved: boolean; hints: number; lastTrackAttempts?: number };
const first: Progress = { stage: 'intro', index: 0, solved: false, hints: 0 };
const progressKey = 'our-little-cinema:progress:v1';

function readProgress(): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(progressKey) ?? 'null');
    if (data && Number.isInteger(data.index) && data.index >= 0 && data.index < tracks.length
      && typeof data.solved === 'boolean' && Number.isInteger(data.hints) && data.hints >= 0 && data.hints <= 3
      && ['intro', 'quest', 'projection', 'ticket', 'booking'].includes(data.stage)) {
      const attempts = data.lastTrackAttempts;
      return {
        ...data,
        stage: data.stage === 'projection' ? 'ticket' : data.stage,
        lastTrackAttempts: Number.isInteger(attempts) && attempts > 0 ? attempts : undefined,
      };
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
  const [transition, setTransition] = useState<QuestTransition | null>(null);
  const transitionTimer = useRef<number | undefined>(undefined);
  const questFrame = useRef<HTMLDivElement>(null);
  const questHeading = useRef<HTMLHeadingElement>(null);
  const dimTimer = useRef<number | undefined>(undefined);
  const stageFocus = useRef<HTMLDivElement>(null);
  const track = tracks[progress.index];
  const record = useRecord(track);
  const { stage, index, solved, hints } = progress;
  const isLast = index === tracks.length - 1;
  const solvedMessage = isLast && progress.lastTrackAttempts === 1 ? 'Да-да, наша дочка :)' : track.message;
  const count = stage === 'intro' ? 0 : stage === 'quest' ? index + Number(solved) : tracks.length;

  useEffect(() => {
    try { localStorage.setItem(progressKey, JSON.stringify(progress)); } catch { /* Optional. */ }
  }, [progress]);
  useEffect(() => {
    if (stage !== 'intro' && stage !== 'quest') stageFocus.current?.focus({ preventScroll: true });
  }, [stage]);

  useEffect(() => {
    const heading = questHeading.current;
    if (stage !== 'quest' || !heading) return;
    heading.focus({ preventScroll: true });
    if (index > 0) heading.scrollIntoView?.({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [stage, index]);

  useEffect(() => {
    if (stage === 'quest' && solved) questHeading.current?.focus({ preventScroll: true });
  }, [stage, solved]);

  useLayoutEffect(() => {
    const frame = questFrame.current;
    const content = frame?.firstElementChild;
    if (!frame || !(content instanceof HTMLElement)) return;
    function resize() {
      if (frame && content instanceof HTMLElement) frame.style.blockSize = `${content.offsetHeight}px`;
    }
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    observer.observe(content);
    return () => observer.disconnect();
  }, [stage, index, solved, hints, feedback, record.notice]);

  function changeStage(value: Stage) {
    setProgress(previous => ({ ...previous, stage: value }));
  }

  function switchQuest(kind: QuestTransition, commit: () => void) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit();
      return;
    }
    setTransition(kind);
    transitionTimer.current = window.setTimeout(() => {
      transitionTimer.current = undefined;
      commit();
      setTransition(null);
    }, questSwitchMs);
  }

  useEffect(() => () => {
    window.clearTimeout(dimTimer.current);
    window.clearTimeout(transitionTimer.current);
  }, []);

  const openTicket = useCallback(() => setProgress(previous => ({ ...previous, stage: 'ticket' })), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!answer.trim() || solved || transition) return;
    if (isLast) setProgress(previous => ({ ...previous, lastTrackAttempts: (previous.lastTrackAttempts ?? 0) + 1 }));
    const result = checkAnswer(track, answer);
    if (result === 'original') setFeedback('По оригиналу правильно, но вспомни, как мы решили назвать нашу доченьку ❤️');
    else if (result === 'try-again') setFeedback('Может, вспомнишь, если пропоёшь строчку? Можно взять подсказку.');
    else {
      void record.play(true);
      switchQuest('solve', () => {
        setFeedback('');
        setProgress(previous => ({ ...previous, solved: true }));
      });
    }
  }

  function next() {
    if (transition || dimming) return;
    if (!isLast) {
      switchQuest('next', () => {
        record.reset(true);
        setAnswer('');
        setFeedback('');
        setProgress({ stage: 'quest', index: index + 1, solved: false, hints: 0 });
      });
      return;
    }
    record.reset(true);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      openTicket();
      return;
    }
    setDimming(true);
    dimTimer.current = window.setTimeout(() => {
      setDimming(false);
      changeStage('projection');
    }, 460);
  }

  function restart() {
    if (!window.confirm('Начать квест с первой пластинки?')) return;
    window.clearTimeout(dimTimer.current);
    window.clearTimeout(transitionTimer.current);
    setTransition(null);
    setDimming(false);
    record.reset();
    setAnswer('');
    setFeedback('');
    setProgress(first);
  }

  return <main className={`cinema cinema-${stage}`} style={{ '--track-color': track.color } as CSSProperties}>
    <audio ref={record.audio} preload="none" onTimeUpdate={record.updateTime} onEnded={record.onEnded} />
    <header className="cinema-header">
      <span className="brand"><i aria-hidden="true">☉</i> OUR LITTLE CINEMA</span>
      {stage !== 'intro' && stage !== 'projection' && <button className="secondary" onClick={restart}>Начать заново</button>}
    </header>
    <div ref={stageFocus} className="cinema-stage" tabIndex={-1}>
      {(stage === 'intro' || stage === 'quest') && <div className={`cinema-split${dimming ? " dimming" : ""}`} data-quest-transition={transition ?? undefined}>
        <div className="deck-column">
          <Moon count={count} />
          <div className="record-frame"><div className="record-surface" key={track.id}><RecordDeck track={track} solved={solved} playing={record.playing || Boolean(record.notice)} /></div></div>
        </div>
        {stage === 'intro' ? <section className="cinema-copy">
          <div className="small-caps">Our Little Cinema</div>
          <h1>Саундтрек<br />нашей истории</h1>
          <p className="signature">Моя дорогая Луна!</p>
          <p>У каждой прекрасной истории есть свой саундтрек. И сегодня я хочу проверить, насколько хорошо ты помнишь наш.</p>
          <p>Семь пластинок, семь песен и один маленький сюрприз, который ждет тебя в конце.</p>
          <button className="primary" onClick={() => { record.unlock(); changeStage('quest'); }}>Поставить первую пластинку <span aria-hidden="true">↗</span></button>
        </section> : <div ref={questFrame} className="quest-frame"><section key={track.id} className="cinema-copy quest-copy">
          <p className="small-caps">Пластинка {index + 1} из {tracks.length}</p>
          <h1 key={solved ? "answer" : "question"} ref={questHeading} tabIndex={-1} className={solved ? "answer-reveal" : undefined}>{solved ? track.title : 'Вспомни слова'}</h1>
          {solved && <p className="artist">{track.artist}</p>}
          <p className={`lyrics ${solved ? 'lyrics-solved' : ''}`}>{track.lyrics.split('___').map((text, i) => <span key={i}>
            {i > 0 && <strong className="lyric-blank">{solved ? track.answers[0] : (answer.trim() || '______')}</strong>}{text}</span>)}</p>
          {!solved ? <div className="quest-inputs">
            <form onSubmit={submit} className="answer-form" aria-busy={transition === 'solve'}>
              <label htmlFor="song-answer">Пропущенные слова</label>
              <div><input id="song-answer" value={answer} maxLength={48} autoComplete="off" spellCheck={false}
                onChange={event => { setAnswer(event.target.value); setFeedback(''); }} required placeholder="Твой ответ" />
              <button className="primary" type="submit" aria-disabled={transition === 'solve'}>Проверить</button></div>
            </form>
            <button className="secondary hint-button" disabled={hints === 3 || transition !== null} onClick={() => setProgress(previous => ({ ...previous, hints: previous.hints + 1 }))}>
              {hints === 3 ? 'Все подсказки открыты' : 'Открыть подсказку'}
            </button>
            <div aria-live="polite">
              {hints > 0 && <ol className="hints">{track.hints.slice(0, hints).map((hint, i) => <li className="hint-reveal" key={hint}>{['Исполнитель', 'Песня', 'Пропуск'][i]} · {hint}</li>)}</ol>}
              {feedback && <p key={feedback} className="feedback answer-reveal">{feedback}</p>}
            </div>
          </div> : <div className="quest-result">
            <p className="feedback" role="status">{solvedMessage}</p>
            <div className="sound-controls" role="group" aria-label="Управление пластинкой">
              <div className="sound-actions">
                <button className="sound-play" onClick={() => record.playing ? record.stop() : void record.play()}>
                  <i className={record.playing ? 'sound-icon sound-pause-icon' : 'sound-icon sound-play-icon'} aria-hidden="true" />
                  {record.playing ? 'Пауза' : 'Слушать пластинку'}
                </button>
                <button className="sound-restart" onClick={() => void record.play(true)}>
                  <i aria-hidden="true">↺</i> С начала
                </button>
              </div>
              <progress aria-label="Воспроизведение" max={track.duration} value={record.elapsed} />
              <label>Громкость <input type="range" min="0" max="1" step="0.01" value={record.volume} onChange={event => record.setVolume(event.target.valueAsNumber)} /></label>
              {record.notice && <span role="status">{record.notice}</span>}
            </div>
            <button className="primary" aria-disabled={transition === 'next'} disabled={dimming} onClick={next}>{isLast ? 'Открыть сюрприз' : 'Следующая пластинка'} <span aria-hidden="true">↗</span></button>
          </div>}
        </section></div>}
      </div>}
      {stage === 'projection' && <Projection complete={openTicket} />}
      {stage === 'ticket' && <Ticket accept={() => changeStage('booking')} />}
      {stage === 'booking' && <Booking back={() => changeStage('ticket')} />}
    </div>
    <footer className="cinema-footer"><span aria-hidden="true">☉ &nbsp; ───── &nbsp; ☾</span></footer>
  </main>;
}
