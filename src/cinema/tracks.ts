function track(
  id: string, title: string, artist: string, lyrics: string, answer: string,
  color: string, clue: string, message: string, duration: number,
) {
  return {
    id, title, artist, lyrics, answers: [answer], color, message,
    hints: [artist, title, clue],
    cover: `cinema/covers/${id}.webp`,
    audio: `cinema/audio/${id}.mp3`,
    start: 0,
    duration,
  };
}

export const tracks = [
  track('01-november', 'Ноябрь', 'Макс Корж',
    'Те пылающие урны,\nВ шею поцелуи,\nНикогда уже не будет\nУ нас такого ___.',
    'ноября', '#eab878', 'Последний месяц осени, в родительном падеже.', 'Первая звезда уже горит.', 38.23),
  track('02-melochi', 'Мелочи', 'Lizer, Highself',
    'Я выбор делаю с утра,\nТебя ___\nИ никого не замечать.',
    'любить одну', '#f2a3a4', 'Два слова. Что делать и сколько людей для этого нужно?', 'Из таких мелочей складывается наша история.', 9.87),
  track('03-mir', 'Весь этот мир', 'NEMIGA, Дорогой Дневник',
    'Весь этот мир выключает ___,\nИ включает их он только для нас двоих.',
    'фонари', '#d9c396', 'Они освещают улицы, когда солнце садится.', 'Этот свет только для нас двоих.', 8.25),
  track('04-california', 'Калифорния', 'Garik Pogorelov',
    'Просто видеть тебя рядом,\nСобирай вещи, мы ___ завтра.',
    'переезжаем', '#f6ab76', 'Меняем место жительства.', 'С тобой я бы поехал куда угодно.', 18.46),
  track('05-ice', 'Тает лед', 'Грибы',
    'Что наш сын не любит шоколад,\nОн как ___,\nРуками поедает сладкий мед.',
    'медведь', '#f2cd89', 'Любитель мёда, который зимует в берлоге.', 'Для тебя у меня всегда найдётся что-нибудь сладкое.', 19.30),
  track('06-wine', 'Розовое вино', 'Элджей, FEDUK',
    'Эти облака — ___ вата,\n___ вата, и вокруг так пиздато.',
    'фиолетовая', '#dcb2f1', 'Цвет между синим и пурпурным.', 'Ещё одна звезда в нашем небе.', 16.08),
  track('07-emilia', 'Эмилия', 'Макс Корж',
    'Как я держал тебя на руках,\nПовторяя твое имя,\nЧтоб быть всегда с тобой, моя ___.',
    'Амелия', '#ffe1a4', 'Имя, которое мы выбрали для нашей доченьки.', 'Вот теперь правильно! ❤️', 65.07),
];

export function normalizeAnswer(value: string) {
  return value.normalize('NFC').toLocaleLowerCase('ru').replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replaceAll(' ', '');
}

function oneEditAway(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return oneEditAway(b, a);
  const index = [...a].findIndex((char, position) => char !== b[position]);
  if (index === -1) return true;
  if (a.length < b.length) return a.slice(index) === b.slice(index + 1);
  if (a.slice(index + 1) === b.slice(index + 1)) return true;
  return a[index] === b[index + 1] && a[index + 1] === b[index] && a.slice(index + 2) === b.slice(index + 2);
}

export function checkAnswer(entry: typeof tracks[number], value: string) {
  const answer = normalizeAnswer(value);
  if (entry.id === '07-emilia' && oneEditAway(answer, 'эмилия')) return 'original';
  return entry.answers.some(expected => {
    const normalized = normalizeAnswer(expected);
    return answer === normalized || (normalized.length >= 6 && oneEditAway(answer, normalized));
  }) ? 'correct' : 'try-again';
}
