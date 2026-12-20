import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cinema } from '../src/cinema/Cinema';
import { checkAnswer, tracks } from '../src/cinema/tracks';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('Missing clip', 'NotSupportedError'));
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Our Little Cinema', () => {
  it('normalizes answers and reserves the original name for personalized feedback', () => {
    expect(checkAnswer(tracks[1], '  ЛЮБИТЬ,  ОДНУ! ')).toBe('correct');
    expect(checkAnswer(tracks[4], 'мёдведь')).toBe('correct');
    expect(checkAnswer(tracks[0], 'ноябяр')).toBe('correct');
    expect(checkAnswer(tracks[0], 'декабря')).toBe('try-again');
    expect(checkAnswer(tracks[6], 'ЭМИЛИЯ!')).toBe('original');
    expect(checkAnswer(tracks[6], 'Эмилиа')).toBe('original');
    expect(checkAnswer(tracks[6], 'Амелия')).toBe('correct');
  });

  it('shows and preserves the first-attempt message for the final record', () => {
    localStorage.setItem('our-little-cinema:progress:v1', JSON.stringify({
      stage: 'quest', index: 6, solved: false, hints: 0,
    }));
    const initial = render(<Cinema />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Пропущенные слова' }), { target: { value: 'Амелия' } });
    fireEvent.click(screen.getByText('Проверить'));
    expect(screen.getByText('Да-да, наша дочка :)')).toBeTruthy();
    initial.unmount();
    render(<Cinema />);
    expect(screen.getByText('Да-да, наша дочка :)')).toBeTruthy();
  });

  it('plays through the media element when Web Audio stays suspended', async () => {
    const connectMedia = vi.fn();
    vi.stubGlobal('AudioContext', class {
      state = 'suspended';
      createGain = () => ({ gain: { value: 0 } });
      createMediaElementSource = connectMedia;
      resume = () => new Promise<void>(() => {});
      close = async () => {};
    });
    vi.mocked(HTMLMediaElement.prototype.play).mockResolvedValue();
    render(<Cinema />);
    fireEvent.click(screen.getByRole('button', { name: /Поставить первую/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Пропущенные слова' }), { target: { value: 'ноября' } });
    fireEvent.click(screen.getByText('Проверить'));
    expect(await screen.findByRole('button', { name: 'Пауза' })).toBeTruthy();
    expect(connectMedia).not.toHaveBeenCalled();
  });

  it('completes seven tracks without media and gates the ticket behind the answers', async () => {
    const initial = render(<Cinema />);
    fireEvent.click(screen.getByRole('button', { name: /Поставить первую/ }));
    expect(screen.queryByText('Два голоса,')).toBeNull();
    for (const [index, track] of tracks.entries()) {
      expect(screen.queryByText(track.artist)).toBeNull();
      if (index === 0) {
        for (const hint of track.hints) {
          fireEvent.click(screen.getByRole('button', { name: 'Открыть подсказку' }));
          expect(screen.getByText(new RegExp(hint))).toBeTruthy();
        }
      }
      const input = screen.getByRole('textbox', { name: 'Пропущенные слова' });
      if (index === 6) {
        fireEvent.change(input, { target: { value: 'Эмилия' } });
        fireEvent.click(screen.getByText('Проверить'));
        expect(screen.getByText(/По оригиналу правильно/)).toBeTruthy();
      }
      fireEvent.change(input, { target: { value: track.answers[0] } });
      if (index === 5) expect(document.querySelectorAll('.lyric-blank')).toHaveLength(2);
      fireEvent.click(screen.getByText('Проверить'));
      expect(screen.getByText(track.message)).toBeTruthy();
      fireEvent.click(await screen.findByRole('button', { name: index === 6 ? 'Открыть сюрприз' : 'Следующая пластинка' }));
    }
    expect(await screen.findByRole('heading', { name: /Два голоса/ })).toBeTruthy();
    initial.unmount();
    render(<Cinema />);
    fireEvent.click(screen.getByRole('button', { name: 'Принимаю главную роль' }));
    expect(screen.getByRole('heading', { name: 'Выбери сеанс' })).toBeTruthy();
  });
});
