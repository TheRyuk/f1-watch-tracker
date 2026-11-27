// src/App.jsx
import { useState, useEffect } from 'react';
import {
  Flag, Star, Lock, Unlock, Trophy, Flame, AlertTriangle,
  Download, Upload, ExternalLink, CheckCircle2, RotateCcw
} from 'lucide-react';
import { fetchSeasonCalendar, fetchRaceDetails, fetchWikiFacts } from './services/f1Api';

const STORAGE_KEY = 'f1_watch_reviews_v1';

export default function App() {
  const [year, setYear] = useState(2012);
  const [races, setRaces] = useState([]);
  const [selectedRace, setSelectedRace] = useState(null);
  const [results, setResults] = useState([]);
  const [wikiFact, setWikiFact] = useState(null);
  const [loading, setLoading] = useState(false);

  // Збережені відгуки: { "2012-1": { rating: 9, notes: "...", ... } }
  const [reviews, setReviews] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  });

  // Поточна форма для обраного етапу
  const [form, setForm] = useState({
    rating: 7,
    likedNotes: '',
    breakthroughDriver: '',
    fastestLapDriver: '',
    incidents: '',
    notablePositions: '',
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
  }, [reviews]);

  useEffect(() => {
    setLoading(true);
    setSelectedRace(null);
    fetchSeasonCalendar(year)
      .then((data) => setRaces(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [year]);

  const handleSelectRace = async (race) => {
    setSelectedRace(race);
    setResults([]);
    setWikiFact(null);

    const key = `${race.season}-${race.round}`;
    const existing = reviews[key];

    if (existing) {
      setForm(existing);
    } else {
      setForm({
        rating: 7,
        likedNotes: '',
        breakthroughDriver: '',
        fastestLapDriver: '',
        incidents: '',
        notablePositions: '',
      });
    }

    // Завантажуємо список учасників (сортуємо за алфавітом, щоб НЕ спойлерити фініш!)
    const raceResults = await fetchRaceDetails(race.season, race.round);
    setResults(raceResults);

    // Якщо гонка вже оцінена, одразу підтягуємо факти з Вікіпедії
    if (existing) {
      const fact = await fetchWikiFacts(race.url);
      setWikiFact(fact);
    }
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!selectedRace) return;

    const key = `${selectedRace.season}-${selectedRace.round}`;
    const savedEntry = {
      ...form,
      unlocked: true,
      updatedAt: new Date().toISOString(),
    };

    setReviews((prev) => ({ ...prev, [key]: savedEntry }));
    const fact = await fetchWikiFacts(selectedRace.url);
    setWikiFact(fact);
  };

  const handleResetReview = () => {
    if (!selectedRace) return;
    const key = `${selectedRace.season}-${selectedRace.round}`;
    setReviews((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setWikiFact(null);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(reviews, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `f1-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const importJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        setReviews(parsed);
      } catch {
        alert('Некоректний JSON-файл');
      }
    };
    reader.readAsText(file);
  };

  // Алфавітний список пілотів для випадаючих списків (без спойлерів)
  const alphabeticalDrivers = [...results].sort((a, b) =>
    a.Driver.familyName.localeCompare(b.Driver.familyName)
  );

  const currentKey = selectedRace ? `${selectedRace.season}-${selectedRace.round}` : null;
  const isUnlocked = currentKey ? Boolean(reviews[currentKey]?.unlocked) : false;

  // Офіційне найшвидше коло (показується лише після розблокування)
  const officialFastestLap = results.find((r) => r.FastestLap?.rank === '1');

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans">
      {/* Шапка */}
      <header className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-red-600 p-2 rounded-lg">
              <Flag className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight">F1 Archive Log</h1>
              <p className="text-xs text-zinc-400">Антиспойлерний трекер перегляду Гран-прі</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus:border-red-500"
            >
              {Array.from({ length: 2026 - 1950 + 1 }, (_, i) => 2026 - i).map((y) => (
                <option key={y} value={y}>Сезон {y}</option>
              ))}
            </select>

            <button
              onClick={exportJson}
              title="Експорт оцінок у JSON"
              className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Експорт
            </button>

            <label className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 cursor-pointer">
              <Upload className="w-4 h-4" /> Імпорт
              <input type="file" accept=".json" onChange={importJson} className="hidden" />
            </label>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Ліва колонка: Календар етапів */}
        <section className="lg:col-span-4 space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400 mb-3">
            Календар {year} ({races.length} етапів)
          </h2>

          {loading ? (
            <div className="text-sm text-zinc-400 py-8 text-center">Завантаження календаря...</div>
          ) : (
            <div className="space-y-2 max-h-[75vh] overflow-y-auto pr-1">
              {races.map((race) => {
                const key = `${race.season}-${race.round}`;
                const review = reviews[key];
                const active = selectedRace?.round === race.round;

                return (
                  <button
                    key={race.round}
                    onClick={() => handleSelectRace(race)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                      active
                        ? 'bg-zinc-800/90 border-red-500'
                        : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div>
                      <div className="text-xs text-zinc-400">
                        Етап {race.round} • {race.date}
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{race.raceName}</div>
                      <div className="text-xs text-zinc-500">{race.Circuit.circuitName}</div>
                    </div>

                    {review ? (
                      <div className="flex items-center gap-1 bg-amber-500/15 text-amber-400 px-2.5 py-1 rounded-lg text-xs font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        {review.rating}/10
                      </div>
                    ) : (
                      <Lock className="w-4 h-4 text-zinc-600" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Права колонка: Картка вражень + Розблоковані факти */}
        <section className="lg:col-span-8">
          {!selectedRace ? (
            <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-12 text-center text-zinc-400">
              Обери Гран-прі зі списку ліворуч, щоб записати враження від перегляду.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Форма вражень */}
              <form
                onSubmit={handleSaveReview}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-red-500">
                      Сезон {selectedRace.season} • Етап {selectedRace.round}
                    </span>
                    <h2 className="text-2xl font-bold mt-1">{selectedRace.raceName}</h2>
                    <p className="text-sm text-zinc-400">
                      {selectedRace.Circuit.circuitName} ({selectedRace.Circuit.Location.locality})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isUnlocked ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-emerald-500/15 text-emerald-400 px-3 py-1.5 rounded-full">
                        <Unlock className="w-3.5 h-3.5" /> Підсумки відкрито
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-zinc-800 text-zinc-300 px-3 py-1.5 rounded-full">
                        <Lock className="w-3.5 h-3.5" /> Спойлери приховано
                      </span>
                    )}
                  </div>
                </div>

                {/* Оцінка 1-10 */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-2">
                    Загальна оцінка гонки: <span className="text-amber-400 font-bold text-lg">{form.rating} / 10</span>
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={form.rating}
                    onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
                    className="w-full accent-red-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-zinc-500 mt-1">
                    <span>1 (Нудьга)</span>
                    <span>5 (Нормально)</span>
                    <span>10 (Класика Ф1)</span>
                  </div>
                </div>

                {/* Прорив гонки та Найкраще коло */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-sm font-medium text-zinc-300 mb-1.5">
                      <Flame className="w-4 h-4 text-orange-400" /> Прорив гонки (твій вибір)
                    </label>
                    <select
                      value={form.breakthroughDriver}
                      onChange={(e) => setForm({ ...form, breakthroughDriver: e.target.value })}
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">— Обери пілота —</option>
                      {alphabeticalDrivers.map((r) => (
                        <option key={r.Driver.driverId} value={`${r.Driver.givenName} ${r.Driver.familyName}`}>
                          {r.Driver.givenName} {r.Driver.familyName} ({r.Constructor.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-sm font-medium text-zinc-300 mb-1.5">
                      <Trophy className="w-4 h-4 text-purple-400" /> Найкраще / найяскравіше коло
                    </label>
                    <select
                      value={form.fastestLapDriver}
                      onChange={(e) => setForm({ ...form, fastestLapDriver: e.target.value })}
                      className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">— Обери пілота —</option>
                      {alphabeticalDrivers.map((r) => (
                        <option key={r.Driver.driverId} value={`${r.Driver.givenName} ${r.Driver.familyName}`}>
                          {r.Driver.givenName} {r.Driver.familyName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Позиції гонщиків */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Позиції гонщиків / за ким стежив
                  </label>
                  <input
                    type="text"
                    placeholder="Наприклад: P1 Алонсо, P2 Перес, провал Феррарі на піт-стопі..."
                    value={form.notablePositions}
                    onChange={(e) => setForm({ ...form, notablePositions: e.target.value })}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                {/* Аварії та сходи */}
                <div>
                  <label className="flex items-center gap-1.5 text-sm font-medium text-zinc-300 mb-1.5">
                    <AlertTriangle className="w-4 h-4 text-yellow-400" /> Аварії, сходи, сейфті-кари
                  </label>
                  <textarea
                    rows="2"
                    placeholder="Хто зійшов, на якому колі був завал чи технічна проблема..."
                    value={form.incidents}
                    onChange={(e) => setForm({ ...form, incidents: e.target.value })}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                {/* Що сподобалось */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Що сподобалось у гонці
                  </label>
                  <textarea
                    rows="3"
                    placeholder="Тактика, обгони, дощ, боротьба за подіум..."
                    value={form.likedNotes}
                    onChange={(e) => setForm({ ...form, likedNotes: e.target.value })}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="submit"
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isUnlocked ? 'Оновити оцінку' : 'Зберегти та відкрити факти'}
                  </button>

                  {isUnlocked && (
                    <button
                      type="button"
                      onClick={handleResetReview}
                      className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Скинути і знову приховати
                    </button>
                  )}
                </div>
              </form>

              {/* Блок, який відкривається ТІЛЬКИ після оцінювання */}
              {isUnlocked && (
                <div className="bg-zinc-900 border border-emerald-500/30 rounded-2xl p-6 space-y-6">
                  {/* Цікаві факти з Вікіпедії */}
                  <div>
                    <h3 className="text-lg font-bold text-emerald-400 mb-2">
                      Історичний контекст та факти про Гран-прі
                    </h3>
                    {wikiFact ? (
                      <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-4 space-y-2">
                        <p className="text-sm text-zinc-300 leading-relaxed">{wikiFact.extract}</p>
                        <a
                          href={wikiFact.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                        >
                          Читати повну статтю про гонку <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-zinc-400">Опис із Вікіпедії для цього етапу не знайдено.</p>
                    )}
                  </div>

                  {/* Звірка з офіційними результатами */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h3 className="text-lg font-bold">Офіційний протокол фінішу</h3>
                      {officialFastestLap && (
                        <span className="text-xs bg-purple-500/15 text-purple-300 px-3 py-1 rounded-full">
                          Офіційне найшвидше коло: {officialFastestLap.Driver.givenName}{' '}
                          {officialFastestLap.Driver.familyName} ({officialFastestLap.FastestLap.Time.time})
                        </span>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs uppercase text-zinc-400 border-b border-zinc-800">
                          <tr>
                            <th className="py-2 px-2">Поз</th>
                            <th className="py-2 px-2">Пілот</th>
                            <th className="py-2 px-2">Команда</th>
                            <th className="py-2 px-2">Старт</th>
                            <th className="py-2 px-2">Статус / Час</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60">
                          {results.map((r) => {
                            const gained = Number(r.grid) > 0 ? Number(r.grid) - Number(r.position) : 0;
                            return (
                              <tr key={r.Driver.driverId} className="hover:bg-zinc-800/40">
                                <td className="py-2 px-2 font-bold">{r.positionText}</td>
                                <td className="py-2 px-2">
                                  {r.Driver.givenName} {r.Driver.familyName}
                                  {gained >= 5 && (
                                    <span className="ml-2 text-xs text-orange-400 font-medium">
                                      (+{gained})
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-2 text-zinc-400">{r.Constructor.name}</td>
                                <td className="py-2 px-2 text-zinc-400">P{r.grid}</td>
                                <td className="py-2 px-2 text-zinc-300">
                                  {r.Time?.time || r.status}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}