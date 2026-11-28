// src/services/gistSync.js
const GIST_FILENAME = 'f1-archive-log-data.json';
const GITHUB_API = 'https://api.github.com/gists';

function getHeaders(token) {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

/**
 * Знайти існуючий приватний Gist трекера або створити новий
 */
export async function findOrCreateTrackerGist(token, initialPayload) {
  const listRes = await fetch(`${GITHUB_API}?per_page=50`, {
    headers: getHeaders(token),
  });
  if (!listRes.ok) {
    throw new Error('Невірний GitHub токен або немає прав доступу до Gist');
  }

  const gists = await listRes.json();
  const existing = gists.find((g) => g.files && g.files[GIST_FILENAME]);
  if (existing) {
    return existing.id;
  }

  const createRes = await fetch(GITHUB_API, {
    method: 'POST',
    headers: getHeaders(token),
    body: JSON.stringify({
      description: 'F1 Archive Log — приватна синхронізація оцінок Гран-прі',
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(initialPayload, null, 2),
        },
      },
    }),
  });

  if (!createRes.ok) {
    throw new Error('Не вдалося створити приватний Gist');
  }

  const created = await createRes.json();
  return created.id;
}

/**
 * Завантажити дані з приватного Gist
 */
export async function pullFromGist(token, gistId) {
  const res = await fetch(`${GITHUB_API}/${gistId}`, {
    headers: getHeaders(token),
  });
  if (!res.ok) {
    throw new Error('Не вдалося завантажити дані з Gist');
  }

  const data = await res.json();
  const rawContent = data.files?.[GIST_FILENAME]?.content;
  if (!rawContent) {
    return { reviews: {}, customTags: [] };
  }

  return JSON.parse(rawContent);
}

/**
 * Записати оновлені дані у приватний Gist
 */
export async function pushToGist(token, gistId, payload) {
  const res = await fetch(`${GITHUB_API}/${gistId}`, {
    method: 'PATCH',
    headers: getHeaders(token),
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(payload, null, 2),
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error('Помилка збереження у GitHub Gist');
  }
}

/**
 * Розумне злиття локальних та хмарних оцінок за часом оновлення (updatedAt)
 */
export function mergeSyncData(localData, remoteData) {
  const mergedReviews = { ...(remoteData.reviews || {}) };

  Object.entries(localData.reviews || {}).forEach(([key, localRev]) => {
    const remoteRev = mergedReviews[key];
    if (!remoteRev) {
      mergedReviews[key] = localRev;
    } else {
      const localTime = new Date(localRev.updatedAt || 0).getTime();
      const remoteTime = new Date(remoteRev.updatedAt || 0).getTime();
      if (localTime >= remoteTime) {
        mergedReviews[key] = localRev;
      }
    }
  });

  const tagMap = new Map();
  [...(remoteData.customTags || []), ...(localData.customTags || [])].forEach((t) => {
    if (t?.label) tagMap.set(t.label, t);
  });

  return {
    reviews: mergedReviews,
    customTags: Array.from(tagMap.values()),
  };
}