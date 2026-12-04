import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  HelpCircle,
  Info,
  MapPin,
  RefreshCw,
  User,
  Utensils,
  XCircle,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  api,
  demoLogin,
  fetchTodaysMealsWithCache,
  getStoredSession,
  submitMealResponseOfflineSafe,
} from '../services/api';

function formatCountdown(seconds) {
  if (seconds <= 0) return 'Cutoff Passed';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export default function StudentDashboard() {
  const [session, setSession] = useState(getStoredSession());
  const [students, setStudents] = useState([]);
  const [meals, setMeals] = useState([]);
  const [todayDate, setTodayDate] = useState('');
  const [history, setHistory] = useState([]);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [dietOverrides, setDietOverrides] = useState({});
  const [tick, setTick] = useState(0);

  const ensureStudentSession = async () => {
    let active = getStoredSession();
    if (!active || active.role !== 'student' || !active.student_id) {
      active = await demoLogin('student');
      setSession(active);
    }
    return active;
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const active = await ensureStudentSession();
      const [mealsRes, histRes, stRes] = await Promise.all([
        fetchTodaysMealsWithCache(active.student_id),
        api.get(`/api/responses/student/${active.student_id}`).catch(() => ({ data: { history: [] } })),
        api.get('/api/students', { params: { limit: 350 } }).catch(() => ({ data: [] })),
      ]);
      setMeals(mealsRes.data.meals || []);
      setTodayDate(mealsRes.data.date || '');
      setFromCache(mealsRes.fromCache);
      setHistory(histRes.data?.history || []);
      setStudents(stRes.data || []);

      const initialDiets = {};
      (mealsRes.data.meals || []).forEach((m) => {
        initialDiets[m.id] =
          m.student_response?.diet_choice || active.dietary_preference || 'veg';
      });
      setDietOverrides(initialDiets);
    } catch {
      setFeedback({ type: 'error', text: 'Failed to load today’s meals. Check backend server.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onSynced = () => loadData();
    window.addEventListener('mealwise:synced', onSynced);
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      window.removeEventListener('mealwise:synced', onSynced);
      clearInterval(timer);
    };
  }, []);

  const handleSwitchStudent = async (studentId) => {
    const updated = await demoLogin('student', Number(studentId));
    setSession(updated);
    setFeedback(null);
    const [mealsRes, histRes] = await Promise.all([
      fetchTodaysMealsWithCache(updated.student_id),
      api.get(`/api/responses/student/${updated.student_id}`).catch(() => ({ data: { history: [] } })),
    ]);
    setMeals(mealsRes.data.meals || []);
    setHistory(histRes.data?.history || []);
  };

  const handleBookMeal = async (meal, responseValue) => {
    if (!session?.student_id) return;
    setSubmittingId(meal.id);
    setFeedback(null);
    const hasNonVeg = meal.menu_items?.some(
      (i) => i.diet_type === 'non_veg' || i.diet_type === 'both'
    );
    const dietChoice = hasNonVeg ? dietOverrides[meal.id] || 'veg' : 'veg';

    try {
      const result = await submitMealResponseOfflineSafe({
        student_id: session.student_id,
        meal_id: meal.id,
        response: responseValue,
        diet_choice: dietChoice,
      });

      if (result.queued) {
        window.dispatchEvent(new CustomEvent('mealwise:queue-updated'));
        setMeals((prev) =>
          prev.map((m) =>
            m.id === meal.id
              ? {
                  ...m,
                  student_response: {
                    response: responseValue,
                    diet_choice: dietChoice,
                    source: 'offline_sync',
                    updated_at: new Date().toISOString(),
                  },
                }
              : m
          )
        );
        setFeedback({
          type: 'warning',
          text: `Offline mode: Saved ${meal.meal_type.toUpperCase()} response (${responseValue}) locally in IndexedDB. Will auto-sync when online.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Confirmed! ${meal.meal_type.toUpperCase()} set to ${responseValue} (${dietChoice}). Kitchen forecast updated to ${result.data.updated_forecast_portions} portions.`,
        });
        await loadData();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.detail || 'Could not update meal booking.',
      });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <Layout
      title="Student Meal Booking"
      subtitle={`Daily menu & pre-cutoff meal confirmations • ${todayDate || 'Today'}`}
    >
      <div className="space-y-6">
        {/* Student Profile & Quick Switcher */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <User className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-white">{session?.user_name || 'Student'}</h2>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                  {session?.roll_no}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 uppercase font-semibold">
                  {session?.dietary_preference === 'non_veg' ? 'Non-Veg Pref' : 'Veg Pref'}
                </span>
              </div>
              <div className="text-sm text-slate-400 flex items-center gap-3 mt-1">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  {session?.hostel} • Room {session?.room_number}
                </span>
              </div>
            </div>
          </div>

          {students.length > 0 && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400 whitespace-nowrap">Demo Student:</label>
              <select
                value={session?.student_id || ''}
                onChange={(e) => handleSwitchStudent(e.target.value)}
                className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                {students.map((st, idx) => (
                  <option key={st.id} value={st.id}>
                    {st.roll_no} — {st.name} (Rm {st.room_number})
                    {idx >= 240 ? ' [Unbooked]' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {fromCache && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-sm flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0" />
            Showing cached today&apos;s menu from IndexedDB while offline. Responses will queue and sync automatically.
          </div>
        )}

        {feedback && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-center justify-between ${
              feedback.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : feedback.type === 'warning'
                ? 'bg-orange-500/15 border-orange-500/40 text-orange-200'
                : 'bg-red-500/15 border-red-500/40 text-red-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="text-xs underline ml-4">
              Dismiss
            </button>
          </div>
        )}

        {/* Today's Meal Cards */}
        {loading ? (
          <div className="grid md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-64 rounded-2xl bg-[#0f172a] border border-slate-800 animate-pulse" />
            ))}
          </div>
        ) : meals.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-[#0f172a] border border-slate-800 text-slate-400">
            No meals scheduled for today.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {meals.map((meal) => {
              const currentResp = meal.student_response?.response;
              const remainingSeconds = Math.max(
                0,
                Math.floor((new Date(meal.cutoff_time).getTime() - Date.now()) / 1000)
              );
              const pastCutoff = remainingSeconds <= 0 || meal.status !== 'open';
              const hasNonVeg = meal.menu_items?.some(
                (i) => i.diet_type === 'non_veg' || i.diet_type === 'both'
              );
              const selectedDiet = dietOverrides[meal.id] || 'veg';

              return (
                <div
                  key={meal.id}
                  className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5 hover:border-slate-700 transition"
                >
                  <div className="space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {meal.meal_type === 'snacks' ? 'Snacks & Tea/Milk' : meal.meal_type}
                          </span>
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {meal.service_window}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-white mt-2">{meal.title}</h3>
                      </div>

                      <div
                        className={`text-xs font-semibold px-3 py-1.5 rounded-xl border flex items-center gap-1.5 shrink-0 ${
                          pastCutoff
                            ? 'bg-red-500/10 border-red-500/30 text-red-300'
                            : 'bg-blue-500/10 border-blue-500/30 text-blue-300'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {formatCountdown(remainingSeconds)}
                      </div>
                    </div>

                    {/* Menu Items */}
                    <div className="p-4 rounded-xl bg-[#080f1e] border border-slate-800/80 space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        {meal.meal_type === 'snacks' ? (
                          <Coffee className="w-3.5 h-3.5 text-orange-400" />
                        ) : (
                          <Utensils className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        Today&apos;s Menu
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {meal.menu_items?.map((item) => (
                          <span
                            key={item.id}
                            title={item.description || ''}
                            className={`text-xs px-2.5 py-1 rounded-lg border ${
                              item.diet_type === 'non_veg'
                                ? 'bg-orange-500/10 border-orange-500/30 text-orange-300'
                                : item.category === 'beverage'
                                ? 'bg-blue-500/10 border-blue-500/30 text-blue-300'
                                : 'bg-slate-800/90 border-slate-700 text-slate-200'
                            }`}
                          >
                            {item.item_name}
                            {item.diet_type === 'non_veg' ? ' (Non-Veg)' : ''}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Veg / Non-Veg choice if applicable */}
                    {hasNonVeg && (
                      <div className="flex items-center justify-between text-xs bg-slate-900/70 border border-slate-800 rounded-xl px-3.5 py-2.5">
                        <span className="text-slate-300 font-medium">Dietary Preference for This Meal:</span>
                        <div className="flex gap-1.5">
                          {['veg', 'non_veg'].map((d) => (
                            <button
                              key={d}
                              disabled={pastCutoff}
                              onClick={() =>
                                setDietOverrides((prev) => ({ ...prev, [meal.id]: d }))
                              }
                              className={`px-3 py-1 rounded-lg font-semibold transition cursor-pointer ${
                                selectedDiet === d
                                  ? d === 'veg'
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'bg-orange-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {d === 'veg' ? 'Veg' : 'Non-Veg'}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Response Buttons */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2.5">
                      <button
                        disabled={pastCutoff || submittingId === meal.id}
                        onClick={() => handleBookMeal(meal, 'YES')}
                        className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                          currentResp === 'YES'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-950/50'
                            : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20 disabled:opacity-40'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        YES
                      </button>

                      <button
                        disabled={pastCutoff || submittingId === meal.id}
                        onClick={() => handleBookMeal(meal, 'UNSURE')}
                        className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                          currentResp === 'UNSURE'
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20 disabled:opacity-40'
                        }`}
                      >
                        <HelpCircle className="w-4 h-4" />
                        UNSURE
                      </button>

                      <button
                        disabled={pastCutoff || submittingId === meal.id}
                        onClick={() => handleBookMeal(meal, 'NO')}
                        className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                          currentResp === 'NO'
                            ? 'bg-red-500 text-white border-red-400'
                            : 'bg-red-500/10 text-red-300 border-red-500/30 hover:bg-red-500/20 disabled:opacity-40'
                        }`}
                      >
                        <XCircle className="w-4 h-4" />
                        NO
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                      <span>
                        Status:{' '}
                        <strong className="text-slate-200">
                          {currentResp
                            ? `${currentResp} (${meal.student_response?.diet_choice})`
                            : 'Not yet responded (counted in Unconfirmed)'}
                        </strong>
                      </span>
                      {submittingId === meal.id && (
                        <span className="flex items-center gap-1 text-emerald-400">
                          <RefreshCw className="w-3 h-3 animate-spin" /> Saving...
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Booking History */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white">Recent Booking History</h3>
            <span className="text-xs text-slate-400">{history.length} recent records</span>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-slate-400">
              No meal bookings recorded for this student yet. Submit a response above!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Meal</th>
                    <th className="py-2.5 pr-4">Response</th>
                    <th className="py-2.5 pr-4">Diet</th>
                    <th className="py-2.5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {history.slice(0, 12).map((h) => (
                    <tr key={h.id} className="text-slate-300">
                      <td className="py-2.5 pr-4">{h.meal_date}</td>
                      <td className="py-2.5 pr-4 capitalize">{h.meal_type}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            h.response === 'YES'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : h.response === 'NO'
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {h.response}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 uppercase text-xs">{h.diet_choice}</td>
                      <td className="py-2.5 text-xs text-slate-400">
                        {h.is_demo_data ? 'Demo Seed' : h.source}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
