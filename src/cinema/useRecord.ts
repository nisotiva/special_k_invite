import { useEffect, useRef, useState } from 'react';
import type { tracks } from './tracks';

const fade = 0.24;
type Player = { context: AudioContext; gain: GainNode };

export function asset(path: string) {
  return new URL(import.meta.env.BASE_URL + path, document.baseURI).href;
}

export function useRecord(track: typeof tracks[number]) {
  const audio = useRef<HTMLAudioElement>(null);
  const player = useRef<Player | null>(null);
  const volumeRef = useRef(0.65);
  const cycle = useRef(0);
  const timer = useRef<number>(undefined);
  const [volume, setLevel] = useState(volumeRef.current);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState('');
  const endTime = useRef(track.start + track.duration);

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    void player.current?.context.close();
  }, []);

  function unlock() {
    if (!player.current && audio.current && typeof AudioContext !== 'undefined') {
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = 0;
      context.createMediaElementSource(audio.current).connect(gain).connect(context.destination);
      player.current = { context, gain };
    }
    if (player.current?.context.state === 'suspended') void player.current.context.resume().catch(() => {});
  }

  function setGain(value: number, seconds = fade) {
    const engine = player.current;
    if (!engine) {
      if (audio.current) audio.current.volume = value;
      return;
    }
    const param = engine.gain.gain;
    const time = engine.context.currentTime;
    param.cancelScheduledValues(time);
    param.setValueAtTime(param.value, time);
    param.linearRampToValueAtTime(value, time + seconds);
  }

  function stop(immediate = false) {
    cycle.current += 1;
    window.clearTimeout(timer.current);
    setPlaying(false);
    if (immediate) {
      audio.current?.pause();
      setGain(0, 0);
    } else {
      setGain(0);
      timer.current = window.setTimeout(() => audio.current?.pause(), fade * 1000);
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
      timer.current = window.setTimeout(unload, fade * 1000);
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
    const request = ++cycle.current;
    setNotice('');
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
      setGain(0, 0);
      await element.play();
      if (cycle.current !== request) return;
      setGain(volumeRef.current);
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
    else if (!element.paused && time > end - fade * 2) setGain(0, Math.max(0, end - time));
  }

  function setVolume(value: number) {
    volumeRef.current = value;
    setLevel(value);
    if (playing) setGain(value, 0.06);
  }

  return { audio, playing, elapsed, volume, notice, unlock, reset, play, stop, updateTime, setVolume, onEnded: () => setPlaying(false) };
}
