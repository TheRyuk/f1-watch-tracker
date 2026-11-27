// src/services/f1Api.js
const JOLPICA_BASE = 'https://api.jolpi.ca/ergast/f1';

/**
 * Отримати список Гран-прі за конкретний рік
 */
export async function fetchSeasonCalendar(year) {
  const res = await fetch(`${JOLPICA_BASE}/${year}.json`);
  if (!res.ok) throw new Error('Не вдалося завантажити календар сезону');
  const data = await res.json();
  return data.MRData.RaceTable.Races || [];
}

/**
 * Отримати результати гонки (викликається для формування списку пілотів 
 * і показується лише ПІСЛЯ оцінювання)
 */
export async function fetchRaceDetails(year, round) {
  const res = await fetch(`${JOLPICA_BASE}/${year}/${round}/results.json`);
  if (!res.ok) throw new Error('Не вдалося завантажити дані етапу');
  const data = await res.json();
  const race = data.MRData.RaceTable.Races[0];
  return race ? race.Results : [];
}

/**
 * Підтягнути короткий опис та контекст етапу з Wikipedia API
 */
export async function fetchWikiFacts(wikiUrl) {
  if (!wikiUrl) return null;
  try {
    // Витягуємо slug з URL (наприклад, "2011_Canadian_Grand_Prix")
    const slug = wikiUrl.split('/wiki/')[1];
    if (!slug) return null;

    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: data.title,
      extract: data.extract,
      url: data.content_urls?.desktop?.page || wikiUrl,
    };
  } catch {
    return null;
  }
}