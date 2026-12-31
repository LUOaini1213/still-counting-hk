// The page of the film: the captions as text below it, read from the file beside the film, so that both always say the same.
const $ = (selector) => document.querySelector(selector);

/** @param {string} text an .srt file  @returns {{at: number, text: string}[]} at in seconds */
export function captionsOf(text) {
  return text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/).flatMap((block) => {
    const [, h, m, s, words] = block.match(/(\d+):(\d\d):(\d\d)[,.]\d+ *--> *\S+[^\n]*\n([\s\S]+)/) ?? [];
    // A line break in the picture becomes a wide space, as captions in Hong Kong are written. After a mark there is room enough.
    return words?.trim() ? [{ at: Number(h) * 3600 + Number(m) * 60 + Number(s), text: words.trim().split('\n').map((line) => line.trim()).join('\u3000').replace(/([，。：；？！、])\u3000/g, '$1') }] : [];
  });
}

async function write() {
  const film = $('#film');
  const noFilm = () => { $('#no-film').hidden = false; };
  film.addEventListener('error', noFilm);
  if (film.error) noFilm();
  try {
    const answer = await fetch('film/hongkong_film.srt');
    if (!answer.ok) throw new Error(String(answer.status));
    $('#film-text').replaceChildren(...captionsOf(await answer.text()).map(({ at, text }) => {
      const [line, time, words] = ['li', 'time', 'span'].map((name) => document.createElement(name));
      time.textContent = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`;
      words.textContent = text;
      line.append(time, words);
      return line;
    }));
  } catch { /* the link to the file stands below in any case */ }
}

if (globalThis.document) write();
