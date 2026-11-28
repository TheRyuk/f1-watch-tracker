// src/App.jsx
import { useState, useEffect, useMemo } from 'react';
import {
  Flag, Star, Lock, Unlock, Trophy, Flame, AlertTriangle,
  Download, Upload, ExternalLink, CheckCircle2, RotateCcw,
  BarChart3, Calendar, ArrowUp, ArrowDown, ArrowLeft, X, Plus, UserX,
  MapPin, Languages, Sparkles, Tag, Cloud, CloudOff, RefreshCw, KeyRound,
  TrendingUp
} from 'lucide-react';
import {
  fetchSeasonCalendar,
  fetchRaceDetails,
  fetchWikiFacts,
  fetchCircuitMap,
} from './services/f1Api';
import {
  findOrCreateTrackerGist,
  pullFromGist,
  pushToGist,
  mergeSyncData,
} from './services/gistSync';

const STORAGE_KEY = 'f1_watch_reviews_v1';
const CUSTOM_TAGS_KEY = 'f1_custom_tags_v1';
const GIST_CFG_KEY = 'f1_gist_sync_cfg_v1';
const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const createEmptyTop10 = () => Array(10).fill('');

const PRESET_TAGS = [
  { label: '🌧️ Дощова гонка', color: 'sky' },
  { label: '🟡 Сейфті-кар', color: 'amber' },
  { label: '🚩 Червоний прапор', color: 'red' },
  { label: '⚔️ Битва за перемогу', color: 'orange' },
  { label: '💥 Масовий завал', color: 'rose' },
  { label: '🧠 Тактичний шедевр', color: 'purple' },
  { label: '🔥 Обгін сезону', color: 'emerald' },
  { label: '😱 Неочікуваний подіум', color: 'indigo' },
];

const TAG_COLOR_STYLES = {
  sky: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  amber: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  red: 'bg-red-500/20 text-red-300 border-red-500/40',
  orange: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  rose: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  purple: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  emerald: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  indigo: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
};

function getTeamBadgeStyle(teamName = '') {
  const name = teamName.toLowerCase();
  if (name.includes('ferrari')) return 'bg-red-500/20 text-red-300 border-red-500/40';
  if (name.includes('red bull')) return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40';
  if (name.includes('mclaren')) return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
  if (name.includes('mercedes') || name.includes('brawn')) return 'bg-teal-500/20 text-teal-300 border-teal-500/40';
  if (name.includes('williams')) return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
  if (name.includes('renault') || name.includes('alpine')) return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40';
  if (name.includes('lotus') || name.includes('aston')) return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  if (name.includes('sauber') || name.includes('alfa')) return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  if (name.includes('force india') || name.includes('racing point')) return 'bg-pink-500/20 text-pink-300 border-pink-500/40';
  if (name.includes('toro rosso') || name.includes('alphatauri') || name.includes('rb')) return 'bg-blue-500/20 text-blue-300 border-blue-500/40';
  return 'bg-zinc-800 text-zinc-300 border-zinc-700';
}

function getRatingDotColor(rating) {
  if (rating >= 9) return '#fbbf24'; // amber-400
  if (rating >= 7) return '#34d399'; // emerald-400
  if (rating >= 5) return '#fb923c'; // orange-400
  return '#f87171'; // red-400
}

export default function App() {
  const [activeTab, setActiveTab] = useState('calendar');
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [races, setRaces] = useState([]);
  const [selectedRace, setSelectedRace] = useState(null);
  const [circuitMap, setCircuitMap] = useState(null);
  const [results, setResults] = useState([]);
  const [wikiFact, setWikiFact] = useState(null);
  const [factLang, setFactLang] = useState('uk');
  const [loading, setLoading] = useState(false);

  const [gistCfg, setGistCfg] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(GIST_CFG_KEY)) || { token: '', gistId: '' };
    } catch {
      return { token: '', gistId: '' };
    }
  });
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState(gistCfg.token || '');
  const [syncStatus, setSyncStatus] = useState('idle');
  const [syncMessage, setSyncMessage] = useState('');

  const [savedCustomTags, setSavedCustomTags] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(CUSTOM_TAGS_KEY)) || [];
    } catch {
      return [];
    }
  });

  const [newTagInput, setNewTagInput] = useState('');
  const [newTagColor, setNewTagColor] = useState('emerald');
  const [selectedStatTag, setSelectedStatTag] = useState('');

  // Стан для інтерактивного графіка сезону у вкладці статистики
  const [chartSeason, setChartSeason] = useState('');
  const [activeChartRound, setActiveChartRound] = useState(null);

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
    userTop10: createEmptyTop10(),
    dnfDrivers: [],
    tags: [],
  });

  const [dnfSelect, setDnfSelect] = useState('');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
  }, [reviews]);

  useEffect(() => {
    localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(savedCustomTags));
  }, [savedCustomTags]);

  useEffect(() => {
    localStorage.setItem(GIST_CFG_KEY, JSON.stringify(gistCfg));
  }, [gistCfg]);

  useEffect(() => {
    if (!gistCfg.token) return;
    runCloudSync(gistCfg.token, gistCfg.gistId, reviews, savedCustomTags, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLoading(true);
    setSelectedRace(null);
    fetchSeasonCalendar(year)
      .then((data) => setRaces(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [year]);

  async function runCloudSync(token, existingGistId, currentReviews, currentTags, silent = false) {
    if (!token) return;
    setSyncStatus('syncing');
    if (!silent) setSyncMessage('Синхронізація з GitHub Gist...');

    try {
      const localPayload = { reviews: currentReviews, customTags: currentTags };
      const gistId = existingGistId || (await findOrCreateTrackerGist(token, localPayload));
      const remotePayload = await pullFromGist(token, gistId);
      const merged = mergeSyncData(localPayload, remotePayload);

      await pushToGist(token, gistId, merged);

      setReviews(merged.reviews);
      setSavedCustomTags(merged.customTags);
      setGistCfg({ token, gistId });
      setSyncStatus('synced');
      setSyncMessage(`Синхронізовано (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage(err.message || 'Помилка синхронізації');
    }
  }

  const handleConnectGist = async (e) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    await runCloudSync(tokenInput.trim(), '', reviews, savedCustomTags, false);
  };

  const handleDisconnectGist = () => {
    setGistCfg({ token: '', gistId: '' });
    setTokenInput('');
    setSyncStatus('idle');
    setSyncMessage('');
  };

  const allAvailableTags = useMemo(() => {
    const map = new Map();
    [...PRESET_TAGS, ...savedCustomTags].forEach((t) => {
      map.set(t.label, t);
    });
    return Array.from(map.values());
  }, [savedCustomTags]);

  const handleSelectRace = async (race) => {
    setSelectedRace(race);
    setResults([]);
    setWikiFact(null);
    setCircuitMap(null);
    setDnfSelect('');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const key = `${race.season}-${race.round}`;
    const existing = reviews[key];

    if (existing) {
      setForm({
        rating: existing.rating ?? 7,
        likedNotes: existing.likedNotes || '',
        breakthroughDriver: existing.breakthroughDriver || '',
        fastestLapDriver: existing.fastestLapDriver || '',
        incidents: existing.incidents || '',
        userTop10:
          Array.isArray(existing.userTop10) && existing.userTop10.length === 10
            ? existing.userTop10
            : createEmptyTop10(),
        dnfDrivers: Array.isArray(existing.dnfDrivers) ? existing.dnfDrivers : [],
        tags: Array.isArray(existing.tags) ? existing.tags : [],
      });
    } else {
      setForm({
        rating: 7,
        likedNotes: '',
        breakthroughDriver: '',
        fastestLapDriver: '',
        incidents: '',
        userTop10: createEmptyTop10(),
        dnfDrivers: [],
        tags: [],
      });
    }

    const [mapData, raceResults] = await Promise.all([
      fetchCircuitMap(race.Circuit?.url),
      fetchRaceDetails(race.season, race.round),
    ]);

    setCircuitMap(mapData);
    setResults(raceResults);

    if (existing) {
      const fact = await fetchWikiFacts(race.url);
      setWikiFact(fact);
    }
  };

  const toggleTag = (tagObj) => {
    setForm((prev) => {
      const exists = prev.tags.some((t) => t.label === tagObj.label);
      return {
        ...prev,
        tags: exists
          ? prev.tags.filter((t) => t.label !== tagObj.label)
          : [...prev.tags, tagObj],
      };
    });
  };

  const handleCreateCustomTag = () => {
    const clean = newTagInput.trim();
    if (!clean) return;
    const tagObj = { label: clean, color: newTagColor };

    if (!allAvailableTags.some((t) => t.label.toLowerCase() === clean.toLowerCase())) {
      setSavedCustomTags((prev) => [...prev, tagObj]);
    }
    if (!form.tags.some((t) => t.label.toLowerCase() === clean.toLowerCase())) {
      setForm((prev) => ({ ...prev, tags: [...prev.tags, tagObj] }));
    }
    setNewTagInput('');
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

    const nextReviews = { ...reviews, [key]: savedEntry };
    setReviews(nextReviews);

    if (gistCfg.token && gistCfg.gistId) {
      setSyncStatus('syncing');
      pushToGist(gistCfg.token, gistCfg.gistId, {
        reviews: nextReviews,
        customTags: savedCustomTags,
      })
        .then(() => {
          setSyncStatus('synced');
          setSyncMessage(`Збережено в хмару (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
        })
        .catch(() => setSyncStatus('error'));
    }

    const fact = await fetchWikiFacts(selectedRace.url);
    setWikiFact(fact);
  };

  const handleResetReview = () => {
    if (!selectedRace) return;
    const key = `${selectedRace.season}-${selectedRace.round}`;
    const nextReviews = { ...reviews };
    delete nextReviews[key];
    setReviews(nextReviews);
    setWikiFact(null);

    if (gistCfg.token && gistCfg.gistId) {
      pushToGist(gistCfg.token, gistCfg.gistId, {
        reviews: nextReviews,
        customTags: savedCustomTags,
      }).catch(() => setSyncStatus('error'));
    }
  };

  const updateTop10Slot = (index, driverFullName) => {
    setForm((prev) => {
      const updated = [...prev.userTop10];
      updated[index] = driverFullName;
      return {
        ...prev,
        userTop10: updated,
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
    const payload = { reviews, customTags: savedCustomTags };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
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
        if (parsed.reviews) {
          setReviews(parsed.reviews);
          if (Array.isArray(parsed.customTags)) setSavedCustomTags(parsed.customTags);
        } else {
          setReviews(parsed);
        }
      } catch {
        alert('Некоректний JSON-файл');
      }
    };
    reader.readAsText(file);
  };

  const alphabeticalDrivers = useMemo(() => {
    return [...results]
      .map((r) => ({
        id: r.Driver.driverId,
        fullName: `${r.Driver.givenName} ${r.Driver.familyName}`,
        constructor: r.Constructor.name,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [results]);

  const stats = useMemo(() => {
    const entries = Object.entries(reviews).map(([key, rev]) => {
      const [seasonStr, roundStr] = key.split('-');
      return {
        key,
        season: String(rev.season || seasonStr),
        round: Number(rev.round || roundStr),
        raceName: rev.raceName || `Етап #${roundStr} (${seasonStr})`,
        rating: Number(rev.rating) || 0,
        breakthroughDriver: rev.breakthroughDriver || '',
        fastestLapDriver: rev.fastestLapDriver || '',
        userTop10: Array.isArray(rev.userTop10) ? rev.userTop10 : [],
        tags: Array.isArray(rev.tags) ? rev.tags : [],
      };
    });

    const filteredEntries = selectedStatTag
      ? entries.filter((e) => e.tags.some((t) => t.label === selectedStatTag))
      : entries;

    const totalRaces = entries.length;
    const avgRating = totalRaces
      ? (entries.reduce((acc, item) => acc + item.rating, 0) / totalRaces).toFixed(2)
      : '0.00';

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

    // Доступні сезони для графіка (від новішого до старішого)
    const availableChartSeasons = Object.keys(seasonMap).sort((a, b) => Number(b) - Number(a));

    const topRaces = [...filteredEntries].sort((a, b) => b.rating - a.rating).slice(0, 10);

    const tagCounts = {};
    entries.forEach((item) => {
      item.tags.forEach((t) => {
        if (!tagCounts[t.label]) tagCounts[t.label] = { ...t, count: 0 };
        tagCounts[t.label].count += 1;
      });
    });
    const usedTags = Object.values(tagCounts).sort((a, b) => b.count - a.count);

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

    return {
      entries,
      totalRaces,
      avgRating,
      seasonRanking,
      availableChartSeasons,
      topRaces,
      driverLeaderboard,
      usedTags,
    };
  }, [reviews, selectedStatTag]);

  // Автоматично обираємо актуальний сезон для графіка, якщо ще не обрано або його видалено
  const effectiveChartSeason = useMemo(() => {
    if (chartSeason && stats.availableChartSeasons.includes(chartSeason)) {
      return chartSeason;
    }
    return stats.availableChartSeasons[0] || '';
  }, [chartSeason, stats.availableChartSeasons]);

  // Точки графіка, відсортовані за номером етапу (Round 1 -> Round N)
  const seasonChartData = useMemo(() => {
    if (!effectiveChartSeason) return { points: [], avg: 0 };
    const seasonEntries = stats.entries
      .filter((e) => e.season === effectiveChartSeason)
      .sort((a, b) => a.round - b.round);

    const avg = seasonEntries.length
      ? Number(
          (seasonEntries.reduce((sum, item) => sum + item.rating, 0) / seasonEntries.length).toFixed(2)
        )
      : 0;

    return { points: seasonEntries, avg };
  }, [effectiveChartSeason, stats.entries]);

  const selectedChartPoint = useMemo(() => {
    if (!seasonChartData.points.length) return null;
    return (
      seasonChartData.points.find((p) => p.round === activeChartRound) ||
      seasonChartData.points[seasonChartData.points.length - 1]
    );
  }, [seasonChartData.points, activeChartRound]);

  const handleOpenRaceFromStats = async (seasonStr, roundNum) => {
    const targetYear = Number(seasonStr);
    setActiveTab('calendar');
    if (targetYear !== year) {
      setYear(targetYear);
    }
    const seasonRaces = targetYear === year ? races : await fetchSeasonCalendar(targetYear);
    const found = seasonRaces.find((r) => Number(r.round) === Number(roundNum));
    if (found) {
      handleSelectRace(found);
    }
  };

  const currentKey = selectedRace ? `${selectedRace.season}-${selectedRace.round}` : null;
  const isUnlocked = currentKey ? Boolean(reviews[currentKey]?.unlocked) : false;
  const officialFastestLap = results.find((r) => r.FastestLap?.rank === '1');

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
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-slate-950 to-zinc-950 text-zinc-100 font-sans overflow-x-hidden">
      <div className="h-1 w-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400" />

      {/* Адаптивна шапка */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/90 backdrop-blur-md lg:sticky lg:top-0 z-10">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="bg-gradient-to-br from-red-600 to-orange-600 p-2 rounded-xl shadow-lg shadow-red-600/25 shrink-0">
                <Flag className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-base sm:text-lg tracking-tight bg-gradient-to-r from-white via-zinc-100 to-red-300 bg-clip-text text-transparent truncate">
                  F1 Archive Log
                </h1>
                <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                  Антиспойлерний трекер Гран-прі
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                onClick={() => setSyncModalOpen(true)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  gistCfg.token
                    ? syncStatus === 'error'
                      ? 'bg-red-500/20 border-red-500/40 text-red-300'
                      : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                }`}
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : gistCfg.token ? (
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 text-zinc-400" />
                )}
                <span>Sync</span>
              </button>

              <button
                onClick={exportJson}
                title="Експорт"
                className="bg-zinc-800 p-1.5 rounded-lg border border-zinc-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
              </button>

              <label
                title="Імпорт"
                className="bg-zinc-800 p-1.5 rounded-lg border border-zinc-700 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <input type="file" accept=".json" onChange={importJson} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <nav className="flex items-center bg-zinc-950/90 p-1 rounded-xl border border-zinc-800 flex-1 sm:flex-initial">
              <button
                onClick={() => setActiveTab('calendar')}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'calendar'
                    ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white shadow-md shadow-red-600/20'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" /> Календар
              </button>
              <button
                onClick={() => setActiveTab('stats')}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'stats'
                    ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white shadow-md shadow-red-600/20'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Статистика ({stats.totalRaces})
              </button>
            </nav>

            {activeTab === 'calendar' && (
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="bg-zinc-800/90 border border-zinc-700 hover:border-red-500/60 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-amber-300 focus:outline-none focus:border-red-500"
              >
                {Array.from({ length: currentYear - 1950 + 1 }, (_, i) => currentYear - i).map((y) => (
                  <option key={y} value={y}>Сезон {y}</option>
                ))}
              </select>
            )}
          </div>

          <div className="hidden lg:flex items-center gap-2">
            <button
              onClick={() => setSyncModalOpen(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                gistCfg.token
                  ? syncStatus === 'error'
                    ? 'bg-red-500/20 border-red-500/40 text-red-300'
                    : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-zinc-800/90 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
              ) : gistCfg.token ? (
                <Cloud className="w-4 h-4 text-emerald-400" />
              ) : (
                <CloudOff className="w-4 h-4 text-zinc-400" />
              )}
              <span>{gistCfg.token ? 'Gist Sync' : 'Підключити Gist'}</span>
            </button>

            <button
              onClick={exportJson}
              title="Експорт оцінок у JSON"
              className="flex items-center gap-1.5 bg-zinc-800/90 hover:bg-zinc-700 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 cursor-pointer transition"
            >
              <Download className="w-4 h-4 text-sky-400" />
            </button>

            <label
              title="Імпорт оцінок із JSON"
              className="flex items-center gap-1.5 bg-zinc-800/90 hover:bg-zinc-700 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 cursor-pointer transition"
            >
              <Upload className="w-4 h-4 text-emerald-400" />
              <input type="file" accept=".json" onChange={importJson} className="hidden" />
            </label>
          </div>
        </div>
      </header>

      {/* Модальне вікно GitHub Gist */}
      {syncModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Cloud className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base text-white">Синхронізація через GitHub Gist</h3>
              </div>
              <button
                onClick={() => setSyncModalOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Оцінки зберігаються у приватному файлі <code className="text-amber-300">f1-archive-log-data.json</code> у
              твоєму акаунті GitHub. Введи однаковий Personal Access Token (з правом <code className="text-emerald-300">gist</code>) на
              ПК і телефоні.
            </p>

            <form onSubmit={handleConnectGist} className="space-y-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" /> GitHub Personal Access Token
                </label>
                <input
                  type="password"
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {syncMessage && (
                <div
                  className={`text-xs px-3 py-2 rounded-lg border ${
                    syncStatus === 'error'
                      ? 'bg-red-500/15 border-red-500/30 text-red-300'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  {syncMessage}
                </div>
              )}

              {gistCfg.gistId && (
                <div className="text-[11px] text-zinc-400 break-all">
                  Gist ID: <span className="font-mono text-zinc-200">{gistCfg.gistId}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="submit"
                  disabled={syncStatus === 'syncing'}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  {gistCfg.token ? 'Синхронізувати зараз' : 'Підключити'}
                </button>

                {gistCfg.token && (
                  <button
                    type="button"
                    onClick={handleDisconnectGist}
                    className="text-xs text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    Відключити
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {activeTab === 'stats' ? (
        /* ВКЛАДКА СТАТИСТИКИ */
        <main className="max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-gradient-to-br from-zinc-900 to-red-950/30 border border-red-500/30 rounded-2xl p-4 sm:p-5">
              <div className="text-xs uppercase tracking-wider text-red-300/80">Переглянуто й оцінено</div>
              <div className="text-2xl sm:text-3xl font-extrabold mt-1 text-white">
                {stats.totalRaces} <span className="text-sm font-normal text-zinc-400">Гран-прі</span>
              </div>
            </div>
            <div className="bg-gradient-to-br from-zinc-900 to-amber-950/30 border border-amber-500/30 rounded-2xl p-4 sm:p-5">
              <div className="text-xs uppercase tracking-wider text-amber-300/80">Середня оцінка видовищності</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-amber-400 mt-1">
                {stats.avgRating} <span className="text-sm font-normal text-zinc-400">/ 10</span>
              </div>
            </div>
            <div className="bg-gradient-to-br from-zinc-900 to-emerald-950/30 border border-emerald-500/30 rounded-2xl p-4 sm:p-5">
              <div className="text-xs uppercase tracking-wider text-emerald-300/80">Охоплено сезонів</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-1">{stats.seasonRanking.length}</div>
            </div>
          </div>

          {stats.totalRaces === 0 ? (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 sm:p-12 text-center text-sm text-zinc-400">
              Поки що немає оцінених гонок. Перейди у вкладку «Календар» і оціни перше Гран-прі!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
              {/* ВІЗУАЛЬНИЙ ГРАФІК ДИНАМІКИ ОЦІНОК ПО ЕТАПАХ СЕЗОНУ */}
              {seasonChartData.points.length > 0 && (
                <div className="lg:col-span-12 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold flex items-center gap-2 text-white">
                        <TrendingUp className="w-5 h-5 text-red-500 shrink-0" />
                        Динаміка оцінок по етапах сезону
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Середня оцінка за сезон {effectiveChartSeason}:{' '}
                        <span className="text-amber-400 font-bold">{seasonChartData.avg} / 10</span>
                      </p>
                    </div>

                    <select
                      value={effectiveChartSeason}
                      onChange={(e) => {
                        setChartSeason(e.target.value);
                        setActiveChartRound(null);
                      }}
                      className="bg-zinc-950 border border-zinc-700 hover:border-red-500/60 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold text-amber-300 focus:outline-none"
                    >
                      {stats.availableChartSeasons.map((s) => (
                        <option key={s} value={s}>
                          Сезон {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Адаптивний контейнер графіка (з горизонтальною прокруткою на смартфоні для довгих сезонів) */}
                  <div className="overflow-x-auto pb-2">
                    {(() => {
                      const pts = seasonChartData.points;
                      const pointSpacing = 62;
                      const leftPad = 38;
                      const rightPad = 28;
                      const topPad = 24;
                      const bottomPad = 34;
                      const plotHeight = 160;
                      const svgHeight = topPad + plotHeight + bottomPad;
                      const svgWidth = Math.max(
                        340,
                        leftPad + rightPad + Math.max(1, pts.length - 1) * pointSpacing
                      );

                      const getX = (index) =>
                        pts.length === 1
                          ? svgWidth / 2
                          : leftPad + index * pointSpacing;

                      const getY = (rating) =>
                        topPad + plotHeight - ((rating - 1) / 9) * plotHeight;

                      const coords = pts.map((p, i) => ({
                        ...p,
                        x: getX(i),
                        y: getY(p.rating),
                      }));

                      const linePath = coords
                        .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                        .join(' ');

                      const areaPath =
                        coords.length > 1
                          ? `${linePath} L ${coords[coords.length - 1].x} ${topPad + plotHeight} L ${coords[0].x} ${topPad + plotHeight} Z`
                          : '';

                      const avgY = getY(Math.max(1, Math.min(10, seasonChartData.avg)));

                      return (
                        <svg
                          width={svgWidth}
                          height={svgHeight}
                          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                          className="block select-none"
                        >
                          <defs>
                            <linearGradient id="f1ChartArea" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.32" />
                              <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0" />
                            </linearGradient>
                            <linearGradient id="f1ChartLine" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#ef4444" />
                              <stop offset="50%" stopColor="#f97316" />
                              <stop offset="100%" stopColor="#fbbf24" />
                            </linearGradient>
                          </defs>

                          {/* Горизонтальні лінії сітки (оцінки 1, 4, 7, 10) */}
                          {[1, 4, 7, 10].map((tick) => {
                            const y = getY(tick);
                            return (
                              <g key={tick}>
                                <line
                                  x1={leftPad - 8}
                                  y1={y}
                                  x2={svgWidth - rightPad + 8}
                                  y2={y}
                                  stroke="#27272a"
                                  strokeWidth="1"
                                />
                                <text
                                  x={leftPad - 14}
                                  y={y + 4}
                                  textAnchor="end"
                                  fill="#71717a"
                                  fontSize="11"
                                  fontWeight="600"
                                >
                                  {tick}
                                </text>
                              </g>
                            );
                          })}

                          {/* Пунктирна лінія середньої оцінки сезону */}
                          {pts.length > 1 && (
                            <line
                              x1={leftPad - 8}
                              y1={avgY}
                              x2={svgWidth - rightPad + 8}
                              y2={avgY}
                              stroke="#fbbf24"
                              strokeOpacity="0.45"
                              strokeWidth="1.2"
                              strokeDasharray="4 4"
                            />
                          )}

                          {/* Градієнтна заливка під кривою */}
                          {areaPath && <path d={areaPath} fill="url(#f1ChartArea)" />}

                          {/* Основна крива */}
                          {coords.length > 1 && (
                            <path
                              d={linePath}
                              fill="none"
                              stroke="url(#f1ChartLine)"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}

                          {/* Точки етапів */}
                          {coords.map((pt) => {
                            const isSelected = selectedChartPoint?.round === pt.round;
                            const dotColor = getRatingDotColor(pt.rating);

                            return (
                              <g
                                key={pt.key}
                                onClick={() => setActiveChartRound(pt.round)}
                                onMouseEnter={() => setActiveChartRound(pt.round)}
                                className="cursor-pointer"
                              >
                                {/* Невидима широка зона для зручного натискання пальцем */}
                                <rect
                                  x={pt.x - 22}
                                  y={topPad - 10}
                                  width="44"
                                  height={plotHeight + 35}
                                  fill="transparent"
                                />

                                {/* Вертикальний індикатор вибраної точки */}
                                {isSelected && (
                                  <line
                                    x1={pt.x}
                                    y1={topPad}
                                    x2={pt.x}
                                    y2={topPad + plotHeight}
                                    stroke={dotColor}
                                    strokeOpacity="0.4"
                                    strokeWidth="1.5"
                                  />
                                )}

                                {/* Зовнішнє світіння активної точки */}
                                {isSelected && (
                                  <circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r="11"
                                    fill={dotColor}
                                    fillOpacity="0.22"
                                  />
                                )}

                                {/* Сама точка */}
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={isSelected ? '6.5' : '5'}
                                  fill={dotColor}
                                  stroke="#09090b"
                                  strokeWidth="2"
                                />

                                {/* Підпис балу над точкою */}
                                <text
                                  x={pt.x}
                                  y={pt.y - 10}
                                  textAnchor="middle"
                                  fill={isSelected ? '#ffffff' : '#d4d4d8'}
                                  fontSize="11"
                                  fontWeight="700"
                                >
                                  {pt.rating}
                                </text>

                                {/* Номер етапу під віссю X */}
                                <text
                                  x={pt.x}
                                  y={topPad + plotHeight + 20}
                                  textAnchor="middle"
                                  fill={isSelected ? '#fbbf24' : '#a1a1aa'}
                                  fontSize="11"
                                  fontWeight={isSelected ? '700' : '500'}
                                >
                                  R{pt.round}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>

                  {/* Інформаційна картка вибраної точки на графіку */}
                  {selectedChartPoint && (
                    <div className="bg-zinc-950/85 border border-zinc-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider bg-red-500/15 text-red-400 border border-red-500/30 px-2 py-0.5 rounded">
                            Етап {selectedChartPoint.round}
                          </span>
                          <span className="text-sm font-bold text-white truncate">
                            {selectedChartPoint.raceName}
                          </span>
                        </div>
                        {selectedChartPoint.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {selectedChartPoint.tags.map((t) => (
                              <span
                                key={t.label}
                                className={`text-[11px] px-2 py-0.5 rounded-full border ${
                                  TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.emerald
                                }`}
                              >
                                {t.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span className="bg-amber-500/20 border border-amber-500/35 text-amber-300 px-3 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap">
                          Оцінка: {selectedChartPoint.rating} / 10
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenRaceFromStats(
                              selectedChartPoint.season,
                              selectedChartPoint.round
                            )
                          }
                          className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline cursor-pointer whitespace-nowrap"
                        >
                          Відкрити картку →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Рейтинг сезонів */}
              <div className="lg:col-span-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-400 fill-amber-400" /> Рейтинг сезонів
                </h2>
                <div className="space-y-3">
                  {stats.seasonRanking.map((s) => (
                    <div key={s.season} className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3.5">
                      <div className="flex items-center justify-between text-sm font-semibold">
                        <span className="text-zinc-100">Сезон {s.season}</span>
                        <span className="text-amber-400 font-bold">{s.avg} / 10</span>
                      </div>
                      <div className="w-full bg-zinc-800 h-2.5 rounded-full mt-2 overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 h-full rounded-full"
                          style={{ width: `${(s.avg / 10) * 100}%` }}
                        />
                      </div>
                      <div className="text-xs text-zinc-400 mt-1.5">
                        Оцінено етапів: {s.count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Найкращі гонки */}
              <div className="lg:col-span-7 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-red-500" /> Найкращі гонки
                  </h2>
                  {selectedStatTag && (
                    <button
                      onClick={() => setSelectedStatTag('')}
                      className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      Скинути фільтр <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {stats.usedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pb-2 border-b border-zinc-800">
                    {stats.usedTags.map((t) => {
                      const active = selectedStatTag === t.label;
                      return (
                        <button
                          key={t.label}
                          onClick={() => setSelectedStatTag(active ? '' : t.label)}
                          className={`text-xs px-2.5 py-1 rounded-full border transition cursor-pointer ${
                            active
                              ? 'ring-2 ring-white/60 ' + (TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.emerald)
                              : (TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.emerald) + ' opacity-80 hover:opacity-100'
                          }`}
                        >
                          {t.label} ({t.count})
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="divide-y divide-zinc-800/80">
                  {stats.topRaces.map((race, idx) => (
                    <div key={race.key} className="py-3 flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="text-sm font-semibold">
                          <span className={`mr-2 font-bold ${idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-zinc-300' : idx === 2 ? 'text-orange-400' : 'text-zinc-500'}`}>
                            #{idx + 1}
                          </span>
                          {race.season} {race.raceName}
                        </div>
                        {race.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {race.tags.map((t) => (
                              <span
                                key={t.label}
                                className={`text-[11px] px-2 py-0.5 rounded-full border ${
                                  TAG_COLOR_STYLES[t.color] || TAG_COLOR_STYLES.emerald
                                }`}
                              >
                                {t.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <span className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-500/30 text-amber-300 px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap">
                        {race.rating} / 10
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Персональний залік пілотів */}
              {stats.driverLeaderboard.length > 0 && (
                <div className="lg:col-span-12 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-4">
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <Flame className="w-5 h-5 text-orange-400" /> Персональний залік пілотів
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead className="text-[11px] sm:text-xs uppercase text-zinc-400 border-b border-zinc-800">
                        <tr>
                          <th className="py-2 px-2 sm:px-3">Пілот</th>
                          <th className="py-2 px-2 sm:px-3">Очки</th>
                          <th className="py-2 px-2 sm:px-3">Подіуми</th>
                          <th className="py-2 px-2 sm:px-3">Прорив</th>
                          <th className="py-2 px-2 sm:px-3">Найшв. коло</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {stats.driverLeaderboard.slice(0, 15).map((d) => (
                          <tr key={d.name} className="hover:bg-zinc-800/40">
                            <td className="py-2.5 px-2 sm:px-3 font-semibold whitespace-nowrap">{d.name}</td>
                            <td className="py-2.5 px-2 sm:px-3 font-bold text-emerald-400">{d.customPoints}</td>
                            <td className="py-2.5 px-2 sm:px-3 text-amber-300">{d.podiums}</td>
                            <td className="py-2.5 px-2 sm:px-3 text-orange-400">{d.breakthroughs}</td>
                            <td className="py-2.5 px-2 sm:px-3 text-purple-400">{d.fastestLaps}</td>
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
        <main className="max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          <section className={`lg:col-span-4 space-y-2 ${selectedRace ? 'hidden lg:block' : 'block'}`}>
            <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-zinc-400 mb-3 flex items-center justify-between">
              <span>Календар {year}</span>
              <span className="text-xs bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full">
                {races.length} етапів
              </span>
            </h2>

            {loading ? (
              <div className="text-sm text-zinc-400 py-8 text-center">Завантаження календаря...</div>
            ) : (
              <div className="space-y-2 lg:max-h-[82vh] lg:overflow-y-auto lg:pr-1">
                {races.map((race) => {
                  const key = `${race.season}-${race.round}`;
                  const review = reviews[key];
                  const active = selectedRace?.round === race.round;

                  return (
                    <button
                      key={race.round}
                      onClick={() => handleSelectRace(race)}
                      className={`w-full text-left p-3 sm:p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-gradient-to-r from-red-950/60 via-zinc-900 to-zinc-900 border-red-500 shadow-md shadow-red-600/10'
                          : review
                          ? 'bg-zinc-900/90 border-emerald-500/25 hover:border-emerald-500/50'
                          : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-red-400">
                          Етап {race.round} <span className="text-zinc-500">• {race.date}</span>
                        </div>
                        <div className="font-bold text-sm mt-0.5 text-zinc-100 truncate">{race.raceName}</div>
                        <div className="text-xs text-zinc-400 truncate">{race.Circuit.circuitName}</div>
                      </div>

                      {review ? (
                        <div className="flex items-center gap-1 bg-amber-500/20 border border-amber-500/30 text-amber-300 px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {review.rating}/10
                        </div>
                      ) : (
                        <Lock className="w-4 h-4 text-zinc-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className={`lg:col-span-8 ${!selectedRace ? 'hidden lg:block' : 'block'}`}>
            {!selectedRace ? (
              <div className="bg-gradient-to-br from-zinc-900/70 to-red-950/15 border border-zinc-800 rounded-2xl p-12 text-center space-y-2">
                <Flag className="w-10 h-10 text-red-500/70 mx-auto mb-2" />
                <div className="text-zinc-200 font-semibold">Обери Гран-прі зі списку ліворуч</div>
                <p className="text-sm text-zinc-400">
                  Побачиш компактну схему траси, виставиш оцінку, додаси теги та відкриєш факти українською.
                </p>
              </div>
            ) : (
              <div className="space-y-5 sm:space-y-6">
                <button
                  type="button"
                  onClick={() => setSelectedRace(null)}
                  className="lg:hidden inline-flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-red-400" /> Назад до списку етапів ({year})
                </button>

                <form
                  onSubmit={handleSaveReview}
                  className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl"
                >
                  <div className="border-b border-zinc-800 pb-4 sm:pb-5 space-y-3 sm:space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <span className="inline-block text-xs font-bold uppercase tracking-wider bg-red-500/15 text-red-400 border border-red-500/30 px-2.5 py-0.5 rounded-md">
                          Сезон {selectedRace.season} • Етап {selectedRace.round}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-extrabold mt-1.5 text-white">
                          {selectedRace.raceName}
                        </h2>
                        <p className="text-xs sm:text-sm text-zinc-300 flex items-start sm:items-center gap-1.5 mt-1">
                          <MapPin className="w-4 h-4 text-orange-400 shrink-0 mt-0.5 sm:mt-0" />
                          <span>
                            {selectedRace.Circuit.circuitName} ({selectedRace.Circuit.Location.locality},{' '}
                            {selectedRace.Circuit.Location.country})
                          </span>
                        </p>
                      </div>

                      <div>
                        {isUnlocked ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-3 py-1 rounded-full whitespace-nowrap">
                            <Unlock className="w-3.5 h-3.5" /> Підсумки відкрито
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-300 px-3 py-1 rounded-full whitespace-nowrap">
                            <Lock className="w-3.5 h-3.5" /> Спойлери приховано
                          </span>
                        )}
                      </div>
                    </div>

                    {circuitMap?.imageUrl && (
                      <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 flex flex-col sm:flex-row items-center gap-3 sm:gap-4">
                        <div
                          className="bg-white rounded-lg p-2 shrink-0 flex items-center justify-center overflow-hidden w-full sm:w-[190px]"
                          style={{ height: '115px' }}
                        >
                          <img
                            src={circuitMap.imageUrl}
                            alt={`Схема траси ${selectedRace.Circuit.circuitName}`}
                            style={{ maxWidth: '174px', maxHeight: '99px', width: 'auto', height: 'auto' }}
                            className="object-contain"
                          />
                        </div>
                        <div className="space-y-1 text-center sm:text-left min-w-0 w-full">
                          <div className="text-[11px] uppercase tracking-wider text-orange-400 font-bold">
                            Конфігурація траси
                          </div>
                          <div className="text-sm font-bold text-zinc-100">
                            {selectedRace.Circuit.circuitName}
                          </div>
                          <div className="text-xs text-zinc-400">
                            Дата етапу: {selectedRace.date}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Оцінка 1-10 */}
                  <div className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-3.5 sm:p-4">
                    <label className="flex items-center justify-between gap-2 text-sm font-semibold text-zinc-200 mb-2">
                      <span>Оцінка видовищності</span>
                      <span className="bg-gradient-to-r from-amber-500 to-orange-500 text-zinc-950 font-extrabold px-3 py-0.5 rounded-lg text-sm sm:text-base whitespace-nowrap shrink-0">
                        {form.rating} / 10
                      </span>
                    </label>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      value={form.rating}
                      onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
                      className="w-full accent-red-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] sm:text-xs text-zinc-400 mt-1">
                      <span>1 (Нудьга)</span>
                      <span>5 (Нормально)</span>
                      <span>10 (Класика Ф1)</span>
                    </div>
                  </div>

                  {/* Блок тегів */}
                  <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3.5 sm:p-4 space-y-3">
                    <label className="flex items-center gap-1.5 text-sm font-semibold text-zinc-200">
                      <Tag className="w-4 h-4 text-sky-400 shrink-0" /> Теги гонки
                    </label>

                    <div className="flex flex-wrap gap-1.5">
                      {allAvailableTags.map((tagObj) => {
                        const isSelected = form.tags.some((t) => t.label === tagObj.label);
                        const styleClass = TAG_COLOR_STYLES[tagObj.color] || TAG_COLOR_STYLES.emerald;
                        return (
                          <button
                            key={tagObj.label}
                            type="button"
                            onClick={() => toggleTag(tagObj)}
                            className={`text-xs px-2.5 py-1 rounded-full border font-medium transition cursor-pointer ${
                              isSelected
                                ? styleClass + ' ring-2 ring-white/60'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {tagObj.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Власний тег (напр. #майстерклас_дощу)..."
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateCustomTag();
                          }
                        }}
                        className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-sky-500"
                      />
                      <div className="flex gap-2">
                        <select
                          value={newTagColor}
                          onChange={(e) => setNewTagColor(e.target.value)}
                          className="flex-1 sm:flex-initial bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs"
                        >
                          <option value="emerald">Зелений</option>
                          <option value="sky">Блакитний</option>
                          <option value="amber">Золотий</option>
                          <option value="red">Червоний</option>
                          <option value="orange">Помаранчевий</option>
                          <option value="purple">Фіолетовий</option>
                          <option value="rose">Малиновий</option>
                          <option value="indigo">Синій</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleCreateCustomTag}
                          className="flex items-center justify-center gap-1 bg-sky-600/25 hover:bg-sky-600/40 text-sky-200 border border-sky-500/40 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" /> Додати
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Прорив гонки та Найкраще коло */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                    <div className="bg-orange-950/15 border border-orange-500/25 rounded-xl p-3.5">
                      <label className="flex items-center gap-1.5 text-sm font-semibold text-orange-300 mb-2">
                        <Flame className="w-4 h-4 text-orange-400" /> Прорив гонки
                      </label>
                      <select
                        value={form.breakthroughDriver}
                        onChange={(e) => setForm({ ...form, breakthroughDriver: e.target.value })}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs sm:text-sm"
                      >
                        <option value="">— Обери пілота —</option>
                        {alphabeticalDrivers.map((d) => (
                          <option key={d.id} value={d.fullName}>
                            {d.fullName} ({d.constructor})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="bg-purple-950/15 border border-purple-500/25 rounded-xl p-3.5">
                      <label className="flex items-center gap-1.5 text-sm font-semibold text-purple-300 mb-2">
                        <Trophy className="w-4 h-4 text-purple-400" /> Найкраще коло
                      </label>
                      <select
                        value={form.fastestLapDriver}
                        onChange={(e) => setForm({ ...form, fastestLapDriver: e.target.value })}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs sm:text-sm"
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
                  <div className="bg-zinc-950/60 border border-zinc-800 rounded-xl p-3.5 sm:p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-sky-300">
                        Відмітити фінішний Топ-10
                      </span>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, userTop10: createEmptyTop10() })}
                        className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer whitespace-nowrap"
                      >
                        Очистити
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {form.userTop10.map((selectedDriver, idx) => {
                        const officialPos = isUnlocked && selectedDriver ? officialPositionMap[selectedDriver] : null;
                        const exactMatch = officialPos && officialPos.pos === idx + 1;

                        return (
                          <div
                            key={idx}
                            className={`flex items-center gap-1.5 p-1.5 rounded-lg border ${
                              exactMatch
                                ? 'bg-emerald-500/15 border-emerald-500/50'
                                : idx < 3
                                ? 'bg-zinc-900/90 border-amber-500/20'
                                : 'bg-zinc-900 border-zinc-800'
                            }`}
                          >
                            <span
                              className={`w-7 sm:w-8 text-center text-xs font-extrabold py-1 rounded shrink-0 ${
                                idx === 0
                                  ? 'bg-amber-400 text-zinc-950'
                                  : idx === 1
                                  ? 'bg-zinc-300 text-zinc-950'
                                  : idx === 2
                                  ? 'bg-orange-500 text-white'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              P{idx + 1}
                            </span>

                            <select
                              value={selectedDriver}
                              onChange={(e) => updateTop10Slot(idx, e.target.value)}
                              className="flex-1 min-w-0 bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs focus:outline-none"
                            >
                              <option value="">— Позиція {idx + 1} —</option>
                              {alphabeticalDrivers.map((d) => {
                                const alreadyUsed =
                                  form.userTop10.includes(d.fullName) && d.fullName !== selectedDriver;
                                return (
                                  <option key={d.id} value={d.fullName} disabled={alreadyUsed}>
                                    {d.fullName} {alreadyUsed ? '(обрано)' : ''}
                                  </option>
                                );
                              })}
                            </select>

                            {isUnlocked && selectedDriver && officialPos && (
                              <span
                                title={`Офіційний фініш: P${officialPos.posText}`}
                                className={`text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                  exactMatch
                                    ? 'bg-emerald-500/25 text-emerald-300'
                                    : 'bg-zinc-800 text-zinc-400'
                                }`}
                              >
                                {exactMatch ? '✓' : `P${officialPos.posText}`}
                              </span>
                            )}

                            <div className="flex flex-col shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => swapTop10Slots(idx, idx - 1)}
                                className="text-zinc-500 hover:text-zinc-200 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === 9}
                                onClick={() => swapTop10Slots(idx, idx + 1)}
                                className="text-zinc-500 hover:text-zinc-200 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Швидкі бейджі сходів (DNF) */}
                  <div className="bg-red-950/15 border border-red-500/25 rounded-xl p-3.5 sm:p-4 space-y-3">
                    <label className="flex items-center gap-1.5 text-sm font-semibold text-red-300">
                      <UserX className="w-4 h-4 text-red-400" /> Відмітити сходи (DNF)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={dnfSelect}
                        onChange={(e) => setDnfSelect(e.target.value)}
                        className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs"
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
                        className="flex items-center gap-1 bg-red-600/25 hover:bg-red-600/40 text-red-200 border border-red-500/40 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Додати
                      </button>
                    </div>

                    {form.dnfDrivers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {form.dnfDrivers.map((driverName) => (
                          <span
                            key={driverName}
                            className="inline-flex items-center gap-1.5 bg-red-500/20 text-red-200 border border-red-500/40 px-2.5 py-1 rounded-full text-xs font-medium"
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
                    <label className="flex items-center gap-1.5 text-sm font-semibold text-yellow-300 mb-1.5">
                      <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" /> Аварії, причини сходів, сейфті-кари
                    </label>
                    <textarea
                      rows="3"
                      placeholder="На якому колі був завал, зіткнення чи відмова двигуна..."
                      value={form.incidents}
                      onChange={(e) => setForm({ ...form, incidents: e.target.value })}
                      className="w-full bg-zinc-800/90 border border-zinc-700 rounded-lg px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>

                  {/* Що сподобалось */}
                  <div>
                    <label className="block text-sm font-semibold text-emerald-300 mb-1.5">
                      Що сподобалось у гонці
                    </label>
                    <textarea
                      rows="3"
                      placeholder="Тактика, обгони, дощ, боротьба за подіум..."
                      value={form.likedNotes}
                      onChange={(e) => setForm({ ...form, likedNotes: e.target.value })}
                      className="w-full bg-zinc-800/90 border border-zinc-700 rounded-lg px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <button
                      type="submit"
                      className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white font-bold px-5 py-2.5 rounded-xl text-sm shadow-lg shadow-red-600/25 transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {isUnlocked ? 'Оновити оцінку' : 'Зберегти та відкрити факти'}
                    </button>

                    {isUnlocked && (
                      <button
                        type="button"
                        onClick={handleResetReview}
                        className="flex items-center justify-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer py-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Скинути і знову приховати
                      </button>
                    )}
                  </div>
                </form>

                {isUnlocked && (
                  <div className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/25 border border-emerald-500/40 rounded-2xl p-4 sm:p-6 space-y-6 shadow-xl">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="text-base sm:text-lg font-extrabold text-emerald-400 flex items-center gap-2">
                          <Sparkles className="w-5 h-5 shrink-0" /> Цікаві факти про Гран-прі
                        </h3>

                        {wikiFact && (
                          <div className="flex items-center bg-zinc-950 p-1 rounded-lg border border-zinc-800 text-xs">
                            <button
                              type="button"
                              onClick={() => setFactLang('uk')}
                              className={`flex items-center gap-1 px-2.5 py-1 rounded font-semibold cursor-pointer ${
                                factLang === 'uk'
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              <Languages className="w-3.5 h-3.5" /> УКР
                            </button>
                            <button
                              type="button"
                              onClick={() => setFactLang('en')}
                              className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                                factLang === 'en'
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              ENG
                            </button>
                          </div>
                        )}
                      </div>

                      {wikiFact ? (
                        <div className="bg-zinc-950/80 border border-emerald-500/20 rounded-xl p-3.5 sm:p-4 space-y-3">
                          <div className="space-y-2 text-xs sm:text-sm text-zinc-200 leading-relaxed">
                            {(factLang === 'uk' ? wikiFact.ukExtract : wikiFact.enExtract)
                              .split('\n')
                              .filter(Boolean)
                              .map((paragraph, index) => (
                                <p key={index}>{paragraph}</p>
                              ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-zinc-800/80">
                            <a
                              href={wikiFact.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:underline"
                            >
                              Читати повну статтю <ExternalLink className="w-3 h-3" />
                            </a>
                            {wikiFact.url !== wikiFact.enUrl && (
                              <a
                                href={wikiFact.enUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"
                              >
                                Англійський оригінал <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-zinc-400">Опис із Вікіпедії для цього етапу не знайдено.</p>
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="text-base sm:text-lg font-bold text-white">Офіційний протокол фінішу</h3>
                        {officialFastestLap && (
                          <span className="text-[11px] sm:text-xs bg-purple-500/20 border border-purple-500/35 text-purple-200 px-2.5 py-1 rounded-full font-medium">
                            Найшвидше коло: {officialFastestLap.Driver.givenName}{' '}
                            {officialFastestLap.Driver.familyName} ({officialFastestLap.FastestLap.Time.time})
                          </span>
                        )}
                      </div>

                      <div className="space-y-2 md:hidden">
                        {results.map((r) => {
                          const gained = Number(r.grid) > 0 ? Number(r.grid) - Number(r.position) : 0;
                          const posNum = Number(r.position);
                          return (
                            <div
                              key={r.Driver.driverId}
                              className="bg-zinc-950/75 border border-zinc-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-7 h-7 flex items-center justify-center text-xs font-extrabold rounded-lg shrink-0 ${
                                    posNum === 1
                                      ? 'bg-amber-400 text-zinc-950'
                                      : posNum === 2
                                      ? 'bg-zinc-300 text-zinc-950'
                                      : posNum === 3
                                      ? 'bg-orange-500 text-white'
                                      : 'bg-zinc-800 text-zinc-300'
                                  }`}
                                >
                                  {r.positionText}
                                </span>

                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-zinc-100 truncate">
                                    {r.Driver.givenName} {r.Driver.familyName}
                                    {gained >= 5 && (
                                      <span className="ml-1.5 text-[10px] bg-orange-500/20 text-orange-300 px-1.5 py-0.5 rounded font-semibold">
                                        +{gained}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-1">
                                    <span
                                      className={`text-[10px] px-1.5 py-0.5 rounded border font-medium truncate ${getTeamBadgeStyle(
                                        r.Constructor.name
                                      )}`}
                                    >
                                      {r.Constructor.name}
                                    </span>
                                    <span className="text-[11px] text-zinc-500">Старт P{r.grid}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-xs font-mono text-zinc-300 text-right shrink-0">
                                {r.Time?.time || r.status}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="hidden md:block overflow-x-auto">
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
                              const posNum = Number(r.position);
                              return (
                                <tr key={r.Driver.driverId} className="hover:bg-zinc-800/40">
                                  <td className="py-2 px-2 font-extrabold">
                                    <span
                                      className={`inline-block w-6 text-center rounded ${
                                        posNum === 1
                                          ? 'bg-amber-400 text-zinc-950'
                                          : posNum === 2
                                          ? 'bg-zinc-300 text-zinc-950'
                                          : posNum === 3
                                          ? 'bg-orange-500 text-white'
                                          : 'text-zinc-300'
                                      }`}
                                    >
                                      {r.positionText}
                                    </span>
                                  </td>
                                  <td className="py-2 px-2 font-medium">
                                    {r.Driver.givenName} {r.Driver.familyName}
                                    {gained >= 5 && (
                                      <span className="ml-2 text-xs bg-orange-500/20 text-orange-300 px-1.5 py-0.5 rounded font-semibold">
                                        +{gained}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2">
                                    <span
                                      className={`text-xs px-2 py-0.5 rounded border font-medium ${getTeamBadgeStyle(
                                        r.Constructor.name
                                      )}`}
                                    >
                                      {r.Constructor.name}
                                    </span>
                                  </td>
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