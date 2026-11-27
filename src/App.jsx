// src/App.jsx
import { useState, useEffect, useMemo } from 'react';
import {
  Flag, Star, Lock, Unlock, Trophy, Flame, AlertTriangle,
  Download, Upload, ExternalLink, CheckCircle2, RotateCcw,
  BarChart3, Calendar, ArrowUp, ArrowDown, X, Plus, UserX
} from 'lucide-react';
import { fetchSeasonCalendar, fetchRaceDetails, fetchWikiFacts } from './services/f1Api';

const STORAGE_KEY = 'f1_watch_reviews_v1';
const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

const createEmptyTop10 = () => Array(10).fill('');

export default function App() {
  const [activeTab, setActiveTab] = useState('calendar'); // 'calendar' | 'stats'
  const [year, setYear] = useState(2012);
  const [races, setRaces] = useState([]);
  const [selectedRace, setSelectedRace] = useState(null);
  const [results, setResults] = useState([]);
  const [wikiFact, setWikiFact] = useState(null);
  const [loading, setLoading] = useState(false);

  const [reviews, setReviews] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  });

  const [form, setForm] = useState({
    rating: 7,
    likedNotes: '',
    breakthroughDriver: '',
    fastestLapDriver: '',
    incidents: '',
    notablePositions: '',
    userTop10: createEmptyTop10(),
    dnfDrivers: [],
  });

  const [dnfSelect, setDnfSelect] = useState('');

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
    setDnfSelect('');

    const key = `${race.season}-${race.round}`;
    const existing = reviews[key];

    if (existing) {
      setForm({
        rating: existing.rating ?? 7,
        likedNotes: existing.likedNotes || '',
        breakthroughDriver: existing.breakthroughDriver || '',
        fastestLapDriver: existing.fastestLapDriver || '',
        incidents: existing.incidents || '',
        notablePositions: existing.notablePositions || '',
        userTop10: Array.isArray(existing.userTop10) && existing.userTop10.length === 10
          ? existing.userTop10
          : createEmptyTop10(),
        dnfDrivers: Array.isArray(existing.dnfDrivers) ? existing.dnfDrivers : [],
      });
    } else {
      setForm({
        rating: 7,
        likedNotes: '',
        breakthroughDriver: '',
        fastestLapDriver: '',
        incidents: '',
        notablePositions: '',
        userTop10: createEmptyTop10(),
        dnfDrivers: [],
      });
    }

    const raceResults = await fetchRaceDetails(race.season, race.round);
    setResults(raceResults);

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
      raceName: selectedRace.raceName,
      circuitName: selectedRace.Circuit.circuitName,
      season: selectedRace.season,
      round: selectedRace.round,
      date: selectedRace.date,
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

  // Управління позиціями Топ-10
  const updateTop10Slot = (index, driverFullName) => {
    setForm((prev) => {
      const updated = [...prev.userTop10];
      updated[index] = driverFullName;
      return {
        ...prev,
        userTop10: updated,
        // Якщо пілот у Топ-10, прибираємо його зі списку DNF
        dnfDrivers: driverFullName
          ? prev.dnfDrivers.filter((d) => d !== driverFullName)
          : prev.dnfDrivers,
      };
    });
  };

  const swapTop10Slots = (indexA, indexB) => {
    if (indexB < 0 || indexB >= 10) return;
    setForm((prev) => {
      const updated = [...prev.userTop10];
      [updated[indexA], updated[indexB]] = [updated[indexB], updated[indexA]];
      return { ...prev, userTop10: updated };
    });
  };

  const addDnfDriver = () => {
    if (!dnfSelect || form.dnfDrivers.includes(dnfSelect)) return;
    setForm((prev) => ({
      ...prev,
      dnfDrivers: [...prev.dnfDrivers, dnfSelect],
      userTop10: prev.userTop10.map((d) => (d === dnfSelect ? '' : d)),
    }));
    setDnfSelect('');
  };

  const removeDnfDriver = (driverName) => {
    setForm((prev) => ({
      ...prev,
      dnfDrivers: prev.dnfDrivers.filter((d) => d !== driverName),
    }));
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

  // Алфавітний список пілотів для вибору без спойлерів
  const alphabeticalDrivers = useMemo(() => {
    return [...results]
      .map((r) => ({
        id: r.Driver.driverId,
        fullName: `${r.Driver.givenName} ${r.Driver.familyName}`,
        constructor: r.Constructor.name,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [results]);

  // Агрегація статистики по всіх оцінених гонках
  const stats = useMemo(() => {
    const entries = Object.entries(reviews).map(([key, rev]) => {
      const [seasonStr, roundStr] = key.split('-');
      return {
        key,
        season: rev.season || seasonStr,
        round: rev.round || roundStr,
        raceName: rev.raceName || `Етап #${roundStr} (${seasonStr})`,
        rating: Number(rev.rating) || 0,
        breakthroughDriver: rev.breakthroughDriver || '',
        fastestLapDriver: rev.fastestLapDriver || '',
        userTop10: Array.isArray(rev.userTop10) ? rev.userTop10 : [],
      };
    });

    const totalRaces = entries.length;
    const avgRating = totalRaces
      ? (entries.reduce((acc, item) => acc + item.rating, 0) / totalRaces).toFixed(2)
      : '0.00';

    // Рейтинг сезонів
    const seasonMap = {};
    entries.forEach((item) => {
      if (!seasonMap[item.season]) {
        seasonMap[item.season] = { season: item.season, count: 0, sum: 0 };
      }
      seasonMap[item.season].count += 1;
      seasonMap[item.season].sum += item.rating;
    });

    const seasonRanking = Object.values(seasonMap)
      .map((s) => ({
        ...s,
        avg: Number((s.sum / s.count).toFixed(2)),
      }))
      .sort((a, b) => b.avg - a.avg || b.count - a.count);

    // Топ гонок
    const topRaces = [...entries]
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 10);

    // Статистика пілотів
    const driverStats = {};
    const ensureDriver = (name) => {
      if (!driverStats[name]) {
        driverStats[name] = { name, breakthroughs: 0, fastestLaps: 0, customPoints: 0, podiums: 0 };
      }
    };

    entries.forEach((item) => {
      if (item.breakthroughDriver) {
        ensureDriver(item.breakthroughDriver);
        driverStats[item.breakthroughDriver].breakthroughs += 1;
      }
      if (item.fastestLapDriver) {
        ensureDriver(item.fastestLapDriver);
        driverStats[item.fastestLapDriver].fastestLaps += 1;
      }
      item.userTop10.forEach((driverName, idx) => {
        if (!driverName) return;
        ensureDriver(driverName);
        driverStats[driverName].customPoints += F1_POINTS[idx] || 0;
        if (idx < 3) driverStats[driverName].podiums += 1;
      });
    });

    const driverLeaderboard = Object.values(driverStats).sort(
      (a, b) => b.customPoints - a.customPoints || b.breakthroughs - a.breakthroughs
    );

    return { totalRaces, avgRating, seasonRanking, topRaces, driverLeaderboard };
  }, [reviews]);

  const currentKey = selectedRace ? `${selectedRace.season}-${selectedRace.round}` : null;
  const isUnlocked = currentKey ? Boolean(reviews[currentKey]?.unlocked) : false;
  const officialFastestLap = results.find((r) => r.FastestLap?.rank === '1');

  // Словник реальних позицій для звірки після розблокування
  const officialPositionMap = useMemo(() => {
    const map = {};
    results.forEach((r) => {
      const fullName = `${r.Driver.givenName} ${r.Driver.familyName}`;
      map[fullName] = {
        pos: Number(r.position),
        posText: r.positionText,
        status: r.status,
      };
    });
    return map;
  }, [results]);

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

          {/* Навігація між календарем і статистикою */}
          <nav className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            <button
              onClick={() => setActiveTab('calendar')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-red-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Календар
            </button>
            <button
              onClick={() => setActiveTab('stats')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'stats'
                  ? 'bg-red-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Статистика ({stats.totalRaces})
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            {activeTab === 'calendar' && (
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus:border-red-500"
              >
                {Array.from({ length: 2026 - 1950 + 1 }, (_, i) => 2026 - i).map((y) => (
                  <option key={y} value={y}>Сезон {y}</option>
                ))}
              </select>
            )}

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

      {activeTab === 'stats' ? (
        /* ВКЛАДКА СТАТИСТИКИ */
        <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
          {/* Зведені картки */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <div className="text-xs uppercase tracking-wider text-zinc-400">Переглянуто й оцінено</div>
              <div className="text-3xl font-bold mt-1">{stats.totalRaces} <span className="text-sm font-normal text-zinc-400">Гран-прі</span></div>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <div className="text-xs uppercase tracking-wider text-zinc-400">Середня оцінка видовищності</div>
              <div className="text-3xl font-bold text-amber-400 mt-1">{stats.avgRating} <span className="text-sm font-normal text-zinc-400">/ 10</span></div>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <div className="text-xs uppercase tracking-wider text-zinc-400">Охоплено сезонів</div>
              <div className="text-3xl font-bold text-emerald-400 mt-1">{stats.seasonRanking.length}</div>
            </div>
          </div>

          {stats.totalRaces === 0 ? (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-12 text-center text-zinc-400">
              Поки що немає оцінених гонок. Перейди у вкладку «Календар» і оціни перше Гран-прі!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Рейтинг сезонів */}
              <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-400" /> Рейтинг сезонів
                </h2>
                <div className="space-y-3">
                  {stats.seasonRanking.map((s) => (
                    <div key={s.season} className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3">
                      <div className="flex items-center justify-between text-sm font-semibold">
                        <span>Сезон {s.season}</span>
                        <span className="text-amber-400">{s.avg} / 10</span>
                      </div>
                      <div className="w-full bg-zinc-800 h-2 rounded-full mt-2 overflow-hidden">
                        <div
                          className="bg-red-600 h-full rounded-full"
                          style={{ width: `${(s.avg / 10) * 100}%` }}
                        />
                      </div>
                      <div className="text-xs text-zinc-500 mt-1.5">
                        Оцінено етапів: {s.count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Топ найкращих гонок */}
              <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-red-500" /> Найкращі гонки за твоїми оцінками
                </h2>
                <div className="divide-y divide-zinc-800">
                  {stats.topRaces.map((race, idx) => (
                    <div key={race.key} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">
                          <span className="text-zinc-500 mr-2">#{idx + 1}</span>
                          {race.season} {race.raceName}
                        </div>
                        {race.breakthroughDriver && (
                          <div className="text-xs text-zinc-400 mt-0.5">
                            Прорив: <span className="text-orange-400">{race.breakthroughDriver}</span>
                          </div>
                        )}
                      </div>
                      <span className="bg-amber-500/15 text-amber-400 px-2.5 py-1 rounded-lg text-xs font-bold shrink-0">
                        {race.rating} / 10
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Зал слави пілотів за твоїми відмітками */}
              {stats.driverLeaderboard.length > 0 && (
                <div className="lg:col-span-12 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Flame className="w-5 h-5 text-orange-400" /> Персональний залік пілотів (за твоїми Топ-10 та номінаціями)
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase text-zinc-400 border-b border-zinc-800">
                        <tr>
                          <th className="py-2 px-3">Пілот</th>
                          <th className="py-2 px-3">Очки (твій Топ-10)</th>
                          <th className="py-2 px-3">Подіуми (твій Топ-3)</th>
                          <th className="py-2 px-3">Прорив гонки</th>
                          <th className="py-2 px-3">Найкраще коло</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {stats.driverLeaderboard.slice(0, 15).map((d) => (
                          <tr key={d.name} className="hover:bg-zinc-800/40">
                            <td className="py-2.5 px-3 font-medium">{d.name}</td>
                            <td className="py-2.5 px-3 font-bold text-emerald-400">{d.customPoints}</td>
                            <td className="py-2.5 px-3">{d.podiums}</td>
                            <td className="py-2.5 px-3 text-orange-400">{d.breakthroughs}</td>
                            <td className="py-2.5 px-3 text-purple-400">{d.fastestLaps}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      ) : (
        /* ВКЛАДКА КАЛЕНДАРЯ ТА КАРТКИ ГОНОК */
        <main className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Ліва колонка: Календар етапів */}
          <section className="lg:col-span-4 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400 mb-3">
              Календар {year} ({races.length} етапів)
            </h2>

            {loading ? (
              <div className="text-sm text-zinc-400 py-8 text-center">Завантаження календаря...</div>
            ) : (
              <div className="space-y-2 max-h-[80vh] overflow-y-auto pr-1">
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

                    <div>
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
                        {alphabeticalDrivers.map((d) => (
                          <option key={d.id} value={d.fullName}>
                            {d.fullName} ({d.constructor})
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
                        {alphabeticalDrivers.map((d) => (
                          <option key={d.id} value={d.fullName}>
                            {d.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Інтерактивний вибір Топ-10 позицій */}
                  <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-200">
                        Відмітити фінішний Топ-10 (за переглядом)
                      </span>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, userTop10: createEmptyTop10() })}
                        className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        Очистити сітку
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {form.userTop10.map((selectedDriver, idx) => {
                        const officialPos = isUnlocked && selectedDriver ? officialPositionMap[selectedDriver] : null;
                        const exactMatch = officialPos && officialPos.pos === idx + 1;

                        return (
                          <div
                            key={idx}
                            className={`flex items-center gap-1.5 p-1.5 rounded-lg border ${
                              exactMatch
                                ? 'bg-emerald-500/10 border-emerald-500/40'
                                : 'bg-zinc-900 border-zinc-800'
                            }`}
                          >
                            <span
                              className={`w-8 text-center text-xs font-bold py-1 rounded ${
                                idx === 0
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : idx === 1
                                  ? 'bg-zinc-400/20 text-zinc-300'
                                  : idx === 2
                                  ? 'bg-orange-700/30 text-orange-400'
                                  : 'text-zinc-400'
                              }`}
                            >
                              P{idx + 1}
                            </span>

                            <select
                              value={selectedDriver}
                              onChange={(e) => updateTop10Slot(idx, e.target.value)}
                              className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs focus:outline-none"
                            >
                              <option value="">— Позиція {idx + 1} —</option>
                              {alphabeticalDrivers.map((d) => {
                                const alreadyUsed =
                                  form.userTop10.includes(d.fullName) && d.fullName !== selectedDriver;
                                return (
                                  <option key={d.id} value={d.fullName} disabled={alreadyUsed}>
                                    {d.fullName} {alreadyUsed ? '(вже обрано)' : ''}
                                  </option>
                                );
                              })}
                            </select>

                            {isUnlocked && selectedDriver && officialPos && (
                              <span
                                title={`Офіційний фініш: P${officialPos.posText}`}
                                className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                                  exactMatch
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-zinc-800 text-zinc-400'
                                }`}
                              >
                                {exactMatch ? '✓' : `P${officialPos.posText}`}
                              </span>
                            )}

                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => swapTop10Slots(idx, idx - 1)}
                                className="text-zinc-500 hover:text-zinc-200 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === 9}
                                onClick={() => swapTop10Slots(idx, idx + 1)}
                                className="text-zinc-500 hover:text-zinc-200 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Швидкі бейджі сходів (DNF) */}
                  <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <label className="flex items-center gap-1.5 text-sm font-semibold text-zinc-200">
                      <UserX className="w-4 h-4 text-red-400" /> Відмітити сходи (DNF)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={dnfSelect}
                        onChange={(e) => setDnfSelect(e.target.value)}
                        className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs"
                      >
                        <option value="">— Обери пілота, який зійшов —</option>
                        {alphabeticalDrivers
                          .filter((d) => !form.dnfDrivers.includes(d.fullName))
                          .map((d) => (
                            <option key={d.id} value={d.fullName}>
                              {d.fullName} ({d.constructor})
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={addDnfDriver}
                        className="flex items-center gap-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Додати
                      </button>
                    </div>

                    {form.dnfDrivers.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {form.dnfDrivers.map((driverName) => (
                          <span
                            key={driverName}
                            className="inline-flex items-center gap-1.5 bg-red-500/15 text-red-300 border border-red-500/30 px-2.5 py-1 rounded-full text-xs"
                          >
                            {driverName}
                            <button
                              type="button"
                              onClick={() => removeDnfDriver(driverName)}
                              className="hover:text-white cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Аварії та деталі сходів */}
                  <div>
                    <label className="flex items-center gap-1.5 text-sm font-medium text-zinc-300 mb-1.5">
                      <AlertTriangle className="w-4 h-4 text-yellow-400" /> Нотатки про аварії, причини сходів, сейфті-кари
                    </label>
                    <textarea
                      rows="2"
                      placeholder="На якому колі був завал, зіткнення чи відмова двигуна..."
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
      )}
    </div>
  );
}