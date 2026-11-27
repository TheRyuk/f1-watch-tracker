// src/services/f1Api.js
const JOLPICA_BASE = 'https://api.jolpi.ca/ergast/f1';

export async function fetchSeasonCalendar(year) {
  const res = await fetch(`${JOLPICA_BASE}/${year}.json`);
  if (!res.ok) throw new Error('Не вдалося завантажити календар сезону');
  const data = await res.json();
  return data.MRData.RaceTable.Races || [];
}

export async function fetchRaceDetails(year, round) {
  const res = await fetch(`${JOLPICA_BASE}/${year}/${round}/results.json`);
  if (!res.ok) throw new Error('Не вдалося завантажити дані етапу');
  const data = await res.json();
  const race = data.MRData.RaceTable.Races[0];
  return race ? race.Results : [];
}

/**
 * Підтягнути схему/зображення траси з Wikipedia REST API за circuit.url
 */
export async function fetchCircuitMap(circuitUrl) {
  if (!circuitUrl) return null;
  try {
    const slug = circuitUrl.split('/wiki/')[1];
    if (!slug) return null;

    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`
    );
    if (!res.ok) return null;
    const data = await res.json();

    return {
      imageUrl: data.originalimage?.source || data.thumbnail?.source || null,
      description: data.description || '',
    };
  } catch {
    return null;
  }
}

/**
 * Безкоштовний переклад тексту англійська -> українська з локальним кешуванням
 */
export async function translateToUkrainian(text) {
  if (!text) return '';
  const cacheKey = `f1_tr_uk_${text.slice(0, 60)}_${text.length}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=uk&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (!res.ok) return text;
    const data = await res.json();
    const translated = data[0]?.map((chunk) => chunk[0]).join('') || text;
    localStorage.setItem(cacheKey, translated);
    return translated;
  } catch {
    return text;
  }
}

/**
 * Підтягнути розширені факти про Гран-прі (спершу шукає укр. Вікіпедію, інакше перекладає англійську)
 */
export async function fetchWikiFacts(wikiUrl) {
  if (!wikiUrl) return null;
  try {
    const slug = decodeURIComponent(wikiUrl.split('/wiki/')[1] || '');
    if (!slug) return null;

    // 1. Завантажуємо розширений вступ (до 4 речень / ~1100 символів) з англійської Вікіпедії
    const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|langlinks&exintro=1&explaintext=1&exsentences=6&lllang=uk&titles=${encodeURIComponent(slug)}&format=json&origin=*`;
    const res = await fetch(extractUrl);
    if (!res.ok) return null;

    const data = await res.json();
    const pages = data.query?.pages || {};
    const page = Object.values(pages)[0];
    if (!page || page.missing) return null;

    const ukTitle = page.langlinks?.[0]?.['*'];
    let ukExtract = '';

    // 2. Якщо існує українська стаття у Вікіпедії — беремо текст із неї
    if (ukTitle) {
      const ukRes = await fetch(
        `https://uk.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=6&titles=${encodeURIComponent(ukTitle)}&format=json&origin=*`
      );
      if (ukRes.ok) {
        const ukData = await ukRes.json();
        const ukPage = Object.values(ukData.query?.pages || {})[0];
        if (ukPage && !ukPage.missing && ukPage.extract) {
          ukExtract = ukPage.extract;
        }
      }
    }

    const enExtract = page.extract || '';
    // Якщо укр. Вікіпедії немає або вона занадто коротка (< 140 символів) — перекладаємо повний англійський текст
    if (!ukExtract || ukExtract.length < 140) {
      ukExtract = await translateToUkrainian(enExtract);
    }

    return {
      title: ukTitle || page.title,
      ukExtract,
      enExtract,
      url: ukTitle
        ? `https://uk.wikipedia.org/wiki/${encodeURIComponent(ukTitle.replace(/ /g, '_'))}`
        : wikiUrl,
      enUrl: wikiUrl,
    };
  } catch {
    return null;
  }
}