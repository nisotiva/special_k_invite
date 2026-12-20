import { useEffect, useRef, useState } from 'react';
import type { tracks } from './tracks';

const fadeInSeconds = 0.9;
const fadeOutSeconds = 0.42;
const endFadeSeconds = 0.85;
type Player = { context: AudioContext; gain: GainNode; connected: boolean };

export function asset(path: string) {
  return new URL(import.meta.env.BASE_URL + path, document.baseURI).href;
}

export function useRecord(track: typeof tracks[number]) {
  const audio = useRef<HTMLAudioElement>(null);
  const player = useRef<Player | null>(null);
  const volumeRef = useRef(0.65);
  const cycle = useRef(0);
  const timer = useRef<number>(undefined);
  const rampFrame = useRef<number>(undefined);
  const ending = useRef(false);
  const [volume, setLevel] = useState(volumeRef.current);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState('');
  const endTime = useRef(track.start + track.duration);

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (rampFrame.current !== undefined) window.cancelAnimationFrame(rampFrame.current);
    void player.current?.context.close();
  }, []);

  function unlock() {
    try {
      if (!player.current && typeof AudioContext !== 'undefined') {
        const context = new AudioContext();
        const gain = context.createGain();
        gain.gain.value = 0;
        player.current = { context, gain, connected: false };
      }
      const context = player.current?.context;
      if (context && context.state !== 'running') void context.resume().catch(() => {});
    } catch { /* The media element can still play without Web Audio. */ }
  }

  function connectWhenReady(element: HTMLAudioElement) {
    const engine = player.current;
    // Routing through a suspended context makes a playing media element silent.
    if (!engine || engine.connected || engine.context.state !== 'running') return;
    try {
      engine.context.createMediaElementSource(element).connect(engine.gain).connect(engine.context.destination);
      engine.connected = true;
      element.volume = 1;
    } catch { /* Keep the native playback path when routing is unavailable. */ }
  }

  function setGain(value: number, seconds = 0) {
    const engine = player.current;
    if (!engine?.connected) {
      const element = audio.current;
      if (!element) return;
      if (rampFrame.current !== undefined) window.cancelAnimationFrame(rampFrame.current);
      if (seconds === 0) {
        element.volume = value;
        return;
      }
      const from = element.volume;
      const started = performance.now();
      const update = (time: number) => {
        const progress = Math.min(1, Math.max(0, (time - started) / (seconds * 1000)));
        element.volume = from + (value - from) * progress;
        rampFrame.current = progress < 1 ? window.requestAnimationFrame(update) : undefined;
      };
      rampFrame.current = window.requestAnimationFrame(update);
      return;
    }
    const param = engine.gain.gain;
    const time = engine.context.currentTime;
    if (seconds && typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(time);
    else {
      const current = param.value;
      param.cancelScheduledValues(time);
      param.setValueAtTime(current, time);
    }
    if (seconds) param.linearRampToValueAtTime(value, time + seconds);
    else param.setValueAtTime(value, time);
  }

  function stop(immediate = false) {
    cycle.current += 1;
    ending.current = true;
    window.clearTimeout(timer.current);
    setPlaying(false);
    if (immediate) {
      audio.current?.pause();
      setGain(0);
    } else {
      setGain(0, fadeOutSeconds);
      timer.current = window.setTimeout(() => audio.current?.pause(), fadeOutSeconds * 1000);
    }
  }

  function reset(fadeOut = false) {
    const element = audio.current!;
    function unload() {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    const canFade = fadeOut && !element.paused;
    stop(!canFade);
    if (canFade) {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(unload, fadeOutSeconds * 1000);
    } else {
      unload();
    }
    setElapsed(0);
    setNotice('');
  }

  async function play(restart = false) {
    unlock();
    window.clearTimeout(timer.current);
    const element = audio.current!;
    connectWhenReady(element);
    const request = ++cycle.current;
    setNotice('');
    ending.current = false;
    setGain(0);
    try {
      const url = asset(track.audio);
      if (element.src !== url || element.error) {
        element.src = url;
        endTime.current = track.start + track.duration;
        restart = true;
      }
      if (restart || element.ended || element.currentTime >= endTime.current) {
        element.currentTime = track.start;
        setElapsed(0);
      }
      await element.play();
      if (cycle.current !== request) return;
      setGain(volumeRef.current, fadeInSeconds);
      setPlaying(true);
    } catch {
      if (cycle.current !== request) return;
      setPlaying(false);
      setNotice(element.error ? 'Аудиофрагмент пока недоступен.' : 'Нажми «Слушать пластинку», чтобы включить звук.');
    }
  }

  function updateTime() {
    const element = audio.current!;
    const end = Math.min(endTime.current, element.duration || Infinity);
    const time = element.currentTime;
    setElapsed(Math.max(0, Math.min(time, end) - track.start));
    if (!element.paused && time >= end) stop(true);
    else if (!element.paused && !ending.current && time >= end - endFadeSeconds) {
      ending.current = true;
      setGain(0, end - time);
    }
  }

  function setVolume(value: number) {
    volumeRef.current = value;
    setLevel(value);
    if (playing && !ending.current) setGain(value, 0.12);
  }

  return { audio, playing, elapsed, volume, notice, unlock, reset, play, stop, updateTime, setVolume, onEnded: () => setPlaying(false) };
}
