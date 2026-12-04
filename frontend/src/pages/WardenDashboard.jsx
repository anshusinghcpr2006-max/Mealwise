import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Sliders,
  Trash2,
  Upload,
  UserMinus,
  Users,
} from 'lucide-react';
import Layout from '../components/Layout';
import { api } from '../services/api';

export default function WardenDashboard() {
  const [overview, setOverview] = useState(null);
  const [staffData, setStaffData] = useState({ staff: [], absences: [], normal_staff_count: 20 });
  const [settings, setSettings] = useState({
    normal_staff_count: 20,
    default_safety_buffer: 10,
    default_show_up_rate: 0.6,
  });
  const [students, setStudents] = useState([]);
  const [activeTab, setActiveTab] = useState('forecast'); // forecast | menus | staff | roster | upload
  const [selectedMealId, setSelectedMealId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // What-If Simulator State
  const [simInputs, setSimInputs] = useState({
    confirmed: 200,
    unconfirmed: 100,
    showUpPct: 60,
    absentStaff: 0,
    safetyBuffer: 10,
  });
  const [simResult, setSimResult] = useState(null);

  // Staff Absence Form
  const [absenceForm, setAbsenceForm] = useState({
    staff_id: '',
    meal_type: 'lunch',
    reason: 'Leave',
  });

  // Add Student Form
  const [newStudent, setNewStudent] = useState({
    roll_no: '',
    name: '',
    hostel: 'Nilgiri Hostel',
    room_number: '',
    dietary_preference: 'veg',
  });

  // Menu Editor State
  const [editingMeal, setEditingMeal] = useState(null);
  const [menuDraft, setMenuDraft] = useState({ title: '', service_window: '', safety_buffer: 10, itemsText: '' });

  // CSV/Excel Upload State
  const [uploadType, setUploadType] = useState('students');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ovRes, stfRes, setRes, stuRes] = await Promise.all([
        api.get('/api/warden/overview'),
        api.get('/api/staff'),
        api.get('/api/settings'),
        api.get('/api/students', { params: { limit: 350 } }),
      ]);
      setOverview(ovRes.data);
      setStaffData(stfRes.data);
      setSettings(setRes.data);
      setStudents(stuRes.data || []);

      if (stfRes.data?.staff?.length && !absenceForm.staff_id) {
        setAbsenceForm((f) => ({ ...f, staff_id: String(stfRes.data.staff[0].id) }));
      }

      const forecasts = ovRes.data?.todays_forecasts || [];
      const defaultMeal =
        forecasts.find((f) => f.meal_id === selectedMealId) ||
        forecasts.find((f) => f.meal_type === 'lunch') ||
        forecasts[0];

      if (defaultMeal) {
        setSelectedMealId(defaultMeal.meal_id);
        setSimInputs({
          confirmed: defaultMeal.confirmed_count,
          unconfirmed: defaultMeal.unconfirmed_total,
          showUpPct: Math.round(defaultMeal.show_up_probability * 100),
          absentStaff: defaultMeal.absent_staff_count,
          safetyBuffer: defaultMeal.safety_buffer,
        });
        setSimResult(defaultMeal);
      }
    } catch {
      showToast('error', 'Failed to load warden dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectMealForSim = (fc) => {
    setSelectedMealId(fc.meal_id);
    setSimInputs({
      confirmed: fc.confirmed_count,
      unconfirmed: fc.unconfirmed_total,
      showUpPct: Math.round(fc.show_up_probability * 100),
      absentStaff: fc.absent_staff_count,
      safetyBuffer: fc.safety_buffer,
    });
    setSimResult(fc);
  };

  // Run instant What-If calculation via backend engine
  useEffect(() => {
    if (!selectedMealId) return;
    const timer = setTimeout(() => {
      api
        .post('/api/forecast/calculate', {
          meal_id: selectedMealId,
          override_confirmed: Number(simInputs.confirmed),
          override_unconfirmed: Number(simInputs.unconfirmed),
          override_show_up_rate: Number(simInputs.showUpPct) / 100,
          override_absent_staff: Number(simInputs.absentStaff),
          override_safety_buffer: Number(simInputs.safetyBuffer),
          save_snapshot: false,
        })
        .then((res) => setSimResult(res.data))
        .catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
  }, [simInputs, selectedMealId]);

  const handleSaveGlobalSettings = async (e) => {
    e.preventDefault();
    try {
      await api.put('/api/settings', {
        normal_staff_count: Number(settings.normal_staff_count),
        default_safety_buffer: Number(settings.default_safety_buffer),
        default_show_up_rate: Number(settings.default_show_up_rate),
      });
      showToast('success', 'Global prediction parameters saved & all forecasts recalculated.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Failed to update settings.');
    }
  };

  const handleAddAbsence = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/staff/absence', {
        staff_id: Number(absenceForm.staff_id),
        absence_date: overview?.date || new Date().toISOString().slice(0, 10),
        meal_type: absenceForm.meal_type,
        reason: absenceForm.reason,
      });
      showToast('success', 'Staff absence recorded and meal forecasts recalculated.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Could not record absence.');
    }
  };

  const handleDeleteAbsence = async (id) => {
    try {
      await api.delete(`/api/staff/absence/${id}`);
      showToast('success', 'Staff absence removed.');
      loadAll();
    } catch {
      showToast('error', 'Failed to remove absence.');
    }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/students', newStudent);
      setNewStudent({
        roll_no: '',
        name: '',
        hostel: 'Nilgiri Hostel',
        room_number: '',
        dietary_preference: 'veg',
      });
      showToast('success', 'Student added to hostel roster.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Failed to add student.');
    }
  };

  const openMenuEditor = async (fc) => {
    try {
      const { data } = await api.get('/api/meals/today');
      const fullMeal = (data.meals || []).find((m) => m.id === fc.meal_id);
      if (!fullMeal) return;
      setEditingMeal(fullMeal);
      setMenuDraft({
        title: fullMeal.title,
        service_window: fullMeal.service_window,
        safety_buffer: fullMeal.safety_buffer,
        itemsText: fullMeal.menu_items
          .map((i) => `${i.item_name} | ${i.category} | ${i.diet_type}`)
          .join('\n'),
      });
    } catch {
      showToast('error', 'Unable to open menu editor.');
    }
  };

  const handleSaveMenu = async (e) => {
    e.preventDefault();
    if (!editingMeal) return;
    const menu_items = menuDraft.itemsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [item_name, category = 'main', diet_type = 'veg'] = line
          .split('|')
          .map((s) => s.trim());
        return {
          item_name,
          category: ['main', 'side', 'beverage', 'sweet'].includes(category) ? category : 'main',
          diet_type: ['veg', 'non_veg', 'both'].includes(diet_type) ? diet_type : 'veg',
          is_available: true,
        };
      });

    try {
      await api.put(`/api/meals/${editingMeal.id}`, {
        title: menuDraft.title,
        service_window: menuDraft.service_window,
        safety_buffer: Number(menuDraft.safety_buffer),
        menu_items,
      });
      setEditingMeal(null);
      showToast('success', 'Menu and safety buffer updated.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Failed to update menu.');
    }
  };

  const handleUploadPreview = async (e) => {
    e.preventDefault();
    if (!uploadFile) return;
    const formData = new FormData();
    formData.append('dataset_type', uploadType);
    formData.append('file', uploadFile);
    try {
      const { data } = await api.post('/api/upload/preview', formData);
      setUploadPreview(data);
      showToast('success', `Validated ${data.valid_count} rows (${data.error_count} errors).`);
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'File validation failed.');
    }
  };

  const handleUploadCommit = async () => {
    if (!uploadPreview?.valid_rows?.length) return;
    const formData = new FormData();
    formData.append('dataset_type', uploadType);
    formData.append('replace_existing', String(replaceExisting));
    formData.append('rows_json', JSON.stringify(uploadPreview.valid_rows));
    try {
      const { data } = await api.post('/api/upload/commit', formData);
      setUploadPreview(null);
      setUploadFile(null);
      showToast('success', data.message);
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Import failed.');
    }
  };

  const forecasts = overview?.todays_forecasts || [];
  const activeForecast = forecasts.find((f) => f.meal_id === selectedMealId) || forecasts[0];

  return (
    <Layout
      title="Warden Command Center"
      subtitle="Live hostel demand forecasts, What-If simulator, staff absences & dataset validation"
    >
      <div className="space-y-6">
        {toast && (
          <div
            className={`p-4 rounded-xl border text-sm ${
              toast.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-red-500/15 border-red-500/40 text-red-200'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Top KPI Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center justify-between">
              Total Hostel Students <Users className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-3xl font-extrabold text-white mt-2">
              {overview?.total_students ?? 300}
            </div>
            <div className="text-xs text-emerald-400 mt-1">Active Nilgiri Hostel Roster</div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center justify-between">
              Selected Meal Forecast <BrainCircuit className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-3xl font-extrabold text-white mt-2">
              {activeForecast ? `${activeForecast.predicted_portions} portions` : '--'}
            </div>
            <div className="text-xs text-blue-300 mt-1 capitalize">
              {activeForecast?.meal_type} ({activeForecast?.confidence_level} confidence)
            </div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center justify-between">
              Kitchen Staff Available <UserMinus className="w-4 h-4 text-orange-400" />
            </div>
            <div className="text-3xl font-extrabold text-white mt-2">
              {overview?.staff_summary?.available_lunch ?? 20} /{' '}
              {overview?.staff_summary?.normal_staff ?? 20}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {staffData.absences?.length || 0} absence(s) logged today
            </div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
            <div className="text-xs text-slate-400 flex items-center justify-between">
              Active Smart Alerts <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-3xl font-extrabold text-white mt-2">
              {overview?.alerts?.length ?? 0}
            </div>
            <div className="text-xs text-amber-300 mt-1">
              {overview?.shortage_logs?.length ?? 0} historical shortage incidents
            </div>
          </div>
        </div>

        {/* Smart Alerts Banner */}
        {overview?.alerts?.length > 0 && (
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Smart Operational Alerts
              </h2>
              <a
                href="/api/analytics/export"
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Export Reports CSV
              </a>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {overview.alerts.slice(0, 4).map((al) => (
                <div
                  key={al.id}
                  className={`p-3.5 rounded-xl border text-xs ${
                    al.severity === 'critical'
                      ? 'bg-red-500/10 border-red-500/30 text-red-200'
                      : al.severity === 'warning'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                      : 'bg-blue-500/10 border-blue-500/30 text-blue-200'
                  }`}
                >
                  <div className="font-bold text-sm">{al.title}</div>
                  <div className="mt-0.5 opacity-90">{al.message}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation Sub-tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {[
            { id: 'forecast', label: 'Forecast & What-If Simulator' },
            { id: 'menus', label: 'Daily Menus & Config' },
            { id: 'staff', label: 'Staff & Absences' },
            { id: 'roster', label: 'Student Roster' },
            { id: 'upload', label: 'CSV / Excel Upload' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#0f172a] text-slate-300 border border-slate-800 hover:border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: FORECAST & WHAT-IF SIMULATOR */}
        {activeTab === 'forecast' && (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Today's 4 Meals Breakdown */}
            <div className="lg:col-span-7 space-y-4">
              <h3 className="text-base font-bold text-white">Today&apos;s Meal-Wise Response & Demand Forecasts</h3>
              {loading ? (
                <div className="h-48 rounded-2xl bg-[#0f172a] animate-pulse" />
              ) : (
                forecasts.map((fc) => {
                  const selected = fc.meal_id === selectedMealId;
                  return (
                    <div
                      key={fc.meal_id}
                      onClick={() => handleSelectMealForSim(fc)}
                      className={`p-5 rounded-2xl border transition cursor-pointer space-y-3 ${
                        selected
                          ? 'bg-[#101c36] border-emerald-500/60 shadow-lg shadow-emerald-950/20'
                          : 'bg-[#0f172a] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                            {fc.meal_type}
                          </span>
                          <h4 className="text-lg font-bold text-white">{fc.title}</h4>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-extrabold text-emerald-400">
                            {fc.predicted_portions} portions
                          </div>
                          <div className="text-xs text-slate-400">
                            {fc.veg_portions} Veg / {fc.non_veg_portions} Non-Veg
                          </div>
                        </div>
                      </div>

                      {/* Stacked visual bar */}
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                          <div className="text-slate-400">Confirmed (YES)</div>
                          <div className="text-base font-bold text-emerald-300">{fc.confirmed_count}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                          <div className="text-slate-400">Unsure</div>
                          <div className="text-base font-bold text-amber-300">{fc.unsure_count}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                          <div className="text-slate-400">Non-Responsive</div>
                          <div className="text-base font-bold text-blue-300">{fc.non_responsive_count}</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
                          <div className="text-slate-400">Excluded (NO)</div>
                          <div className="text-base font-bold text-red-300">{fc.explicit_no_count}</div>
                        </div>
                      </div>

                      <div className="text-xs font-mono text-slate-300 bg-[#080f1e] p-2.5 rounded-xl border border-slate-800">
                        {fc.formula_text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Interactive What-If Simulator */}
            <div className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5 h-fit sticky top-24">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-emerald-400" />
                  What-If Prediction Simulator
                </h3>
                <span className="text-xs px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 capitalize">
                  {activeForecast?.meal_type || 'Lunch'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/10 border border-emerald-500/40">
                <div className="text-xs uppercase font-semibold text-emerald-300">
                  Simulated Preparation Target
                </div>
                <div className="text-3xl font-extrabold text-white mt-1">
                  {simResult?.predicted_portions ?? '--'} PORTIONS
                </div>
                <div className="text-xs text-slate-300 mt-1 font-mono">
                  {simResult?.formula_text}
                </div>
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Confirmed Students (C)</span>
                    <span className="font-bold text-emerald-400">{simInputs.confirmed}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="300"
                    value={simInputs.confirmed}
                    onChange={(e) => setSimInputs((s) => ({ ...s, confirmed: Number(e.target.value) }))}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Unconfirmed Pool (U)</span>
                    <span className="font-bold text-blue-400">{simInputs.unconfirmed}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="300"
                    value={simInputs.unconfirmed}
                    onChange={(e) => setSimInputs((s) => ({ ...s, unconfirmed: Number(e.target.value) }))}
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Expected Show-Up Rate (P)</span>
                    <span className="font-bold text-amber-400">{simInputs.showUpPct}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={simInputs.showUpPct}
                    onChange={(e) => setSimInputs((s) => ({ ...s, showUpPct: Number(e.target.value) }))}
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Absent Kitchen Staff</span>
                    <span className="font-bold text-orange-400">{simInputs.absentStaff}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={settings.normal_staff_count || 20}
                    value={simInputs.absentStaff}
                    onChange={(e) => setSimInputs((s) => ({ ...s, absentStaff: Number(e.target.value) }))}
                    className="w-full accent-orange-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-300">Safety Buffer (B)</span>
                    <span className="font-bold text-white">+{simInputs.safetyBuffer}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    value={simInputs.safetyBuffer}
                    onChange={(e) => setSimInputs((s) => ({ ...s, safetyBuffer: Number(e.target.value) }))}
                    className="w-full accent-emerald-500"
                  />
                </div>
              </div>

              {simResult?.explanation_steps && (
                <div className="p-4 rounded-xl bg-[#080f1e] border border-slate-800 space-y-1.5 text-xs text-slate-300">
                  <div className="font-semibold text-emerald-400 uppercase tracking-wider mb-1">
                    Transparent Calculation Breakdown
                  </div>
                  {simResult.explanation_steps.map((step, idx) => (
                    <div key={idx}>• {step}</div>
                  ))}
                  <div className="pt-2 text-[11px] text-slate-400 italic">
                    Confidence: {simResult.confidence_level} — {simResult.confidence_note}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MENUS & GLOBAL CONFIG */}
        {activeTab === 'menus' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <h3 className="text-base font-bold text-white">Manage Today&apos;s Menus</h3>
              {forecasts.map((fc) => (
                <div
                  key={fc.meal_id}
                  className="p-5 rounded-2xl bg-[#0f172a] border border-slate-800 flex items-center justify-between gap-4"
                >
                  <div>
                    <span className="text-xs uppercase font-bold text-emerald-400">{fc.meal_type}</span>
                    <h4 className="font-bold text-white">{fc.title}</h4>
                    <div className="text-xs text-slate-400 mt-1">
                      {fc.service_window} • Buffer: +{fc.safety_buffer} portions
                    </div>
                  </div>
                  <button
                    onClick={() => openMenuEditor(fc)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Menu
                  </button>
                </div>
              ))}

              {editingMeal && (
                <form
                  onSubmit={handleSaveMenu}
                  className="p-6 rounded-2xl bg-[#101c36] border border-emerald-500/40 space-y-4"
                >
                  <h4 className="font-bold text-white">
                    Editing {editingMeal.meal_type.toUpperCase()} Menu
                  </h4>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Meal Title</label>
                      <input
                        value={menuDraft.title}
                        onChange={(e) => setMenuDraft((d) => ({ ...d, title: e.target.value }))}
                        className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Safety Buffer (portions)</label>
                      <input
                        type="number"
                        min="0"
                        max="200"
                        value={menuDraft.safety_buffer}
                        onChange={(e) =>
                          setMenuDraft((d) => ({ ...d, safety_buffer: e.target.value }))
                        }
                        className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">
                      Menu Items (one per line: Dish Name | category | veg or non_veg)
                    </label>
                    <textarea
                      rows="5"
                      value={menuDraft.itemsText}
                      onChange={(e) => setMenuDraft((d) => ({ ...d, itemsText: e.target.value }))}
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 p-3 text-xs font-mono text-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Save Menu Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMeal(null)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            <form
              onSubmit={handleSaveGlobalSettings}
              className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4 h-fit"
            >
              <h3 className="text-base font-bold text-white">Prediction Parameters</h3>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Normal Kitchen Staff Count</label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={settings.normal_staff_count}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, normal_staff_count: e.target.value }))
                  }
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Default Safety Buffer</label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={settings.default_safety_buffer}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, default_safety_buffer: e.target.value }))
                  }
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">
                  Fallback Historical Show-Up Rate (0.0 – 1.0)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={settings.default_show_up_rate}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, default_show_up_rate: e.target.value }))
                  }
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Save & Recalculate Forecasts
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: STAFF & ABSENCES */}
        {activeTab === 'staff' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddAbsence}
              className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4 h-fit"
            >
              <h3 className="text-base font-bold text-white">Record Staff Absence</h3>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Staff Member</label>
                <select
                  value={absenceForm.staff_id}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, staff_id: e.target.value }))}
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2.5 text-sm text-white"
                >
                  {staffData.staff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.staff_code} — {st.name} ({st.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Affected Meal</label>
                <select
                  value={absenceForm.meal_type}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, meal_type: e.target.value }))}
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2.5 text-sm text-white"
                >
                  <option value="all">All Meals Today</option>
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="snacks">Snacks</option>
                  <option value="dinner">Dinner</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Reason</label>
                <input
                  value={absenceForm.reason}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, reason: e.target.value }))}
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Record Absence & Update Forecast
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-white">Today&apos;s Recorded Staff Absences</h3>
              {staffData.absences.length === 0 ? (
                <p className="text-sm text-slate-400">No staff absences recorded for today.</p>
              ) : (
                <div className="space-y-2.5">
                  {staffData.absences.map((ab) => (
                    <div
                      key={ab.id}
                      className="p-3.5 rounded-xl bg-[#080f1e] border border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-white text-sm">
                          {ab.staff_name} <span className="text-xs text-slate-400">({ab.staff_code})</span>
                        </div>
                        <div className="text-xs text-slate-400 capitalize">
                          Meal: {ab.meal_type} • {ab.reason}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteAbsence(ab.id)}
                        className="p-2 rounded-lg text-red-400 hover:bg-red-500/15"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: STUDENT ROSTER */}
        {activeTab === 'roster' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddStudent}
              className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-3 h-fit"
            >
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                Add Hostel Student
              </h3>
              <input
                required
                placeholder="Roll No (e.g. NLG-301)"
                value={newStudent.roll_no}
                onChange={(e) => setNewStudent((s) => ({ ...s, roll_no: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <input
                required
                placeholder="Full Name"
                value={newStudent.name}
                onChange={(e) => setNewStudent((s) => ({ ...s, name: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <input
                required
                placeholder="Room Number (e.g. B-204)"
                value={newStudent.room_number}
                onChange={(e) => setNewStudent((s) => ({ ...s, room_number: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <select
                value={newStudent.dietary_preference}
                onChange={(e) =>
                  setNewStudent((s) => ({ ...s, dietary_preference: e.target.value }))
                }
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="veg">Veg Preference</option>
                <option value="non_veg">Non-Veg Preference</option>
              </select>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Add Student
              </button>
            </form>

            <div className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-base font-bold text-white">Active Student Roster</h3>
                <span className="text-xs text-slate-400">Showing {Math.min(25, students.length)} of {students.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-400 uppercase border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Roll No</th>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Room</th>
                      <th className="py-2">Diet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {students.slice(0, 25).map((st) => (
                      <tr key={st.id} className="text-slate-300">
                        <td className="py-2 pr-3 font-mono text-xs">{st.roll_no}</td>
                        <td className="py-2 pr-3">{st.name}</td>
                        <td className="py-2 pr-3">{st.room_number}</td>
                        <td className="py-2 uppercase text-xs">{st.dietary_preference}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CSV / EXCEL DATASET UPLOAD */}
        {activeTab === 'upload' && (
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-400" />
                Upload & Validate CSV / Excel Dataset
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Preview and validate every row before updating the SQLite database. Students columns:{' '}
                <code>roll_no, name, room_number, hostel, dietary_preference</code>. Inventory columns:{' '}
                <code>name, unit, available_quantity, reorder_threshold, unit_cost_inr</code>.
              </p>
            </div>

            <form onSubmit={handleUploadPreview} className="flex flex-wrap items-end gap-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Dataset Type</label>
                <select
                  value={uploadType}
                  onChange={(e) => {
                    setUploadType(e.target.value);
                    setUploadPreview(null);
                  }}
                  className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  <option value="students">Student Roster</option>
                  <option value="inventory">Ingredient Inventory</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Select .CSV or .XLSX</label>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="text-sm text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-slate-800 file:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={!uploadFile}
                className="px-5 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 disabled:opacity-40 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Preview & Validate
              </button>
            </form>

            {uploadPreview && (
              <div className="space-y-4 pt-3 border-t border-slate-800">
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <span className="text-emerald-400 font-bold">
                    Valid Rows: {uploadPreview.valid_count}
                  </span>
                  <span className="text-red-400 font-bold">
                    Validation Errors: {uploadPreview.error_count}
                  </span>
                  {uploadType === 'students' && (
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={replaceExisting}
                        onChange={(e) => setReplaceExisting(e.target.checked)}
                      />
                      Replace existing active student roster
                    </label>
                  )}
                </div>

                {uploadPreview.errors?.length > 0 && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200 space-y-1">
                    {uploadPreview.errors.map((err, i) => (
                      <div key={i}>• {err}</div>
                    ))}
                  </div>
                )}

                {uploadPreview.preview?.length > 0 && (
                  <div className="overflow-x-auto bg-[#080f1e] rounded-xl p-3 border border-slate-800">
                    <table className="w-full text-xs text-left">
                      <thead className="text-slate-400 uppercase border-b border-slate-800">
                        <tr>
                          {Object.keys(uploadPreview.preview[0]).map((col) => (
                            <th key={col} className="py-2 pr-4">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {uploadPreview.preview.map((row, idx) => (
                          <tr key={idx} className="text-slate-300">
                            {Object.values(row).map((val, cIdx) => (
                              <td key={cIdx} className="py-2 pr-4">
                                {String(val)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {uploadPreview.valid_count > 0 && (
                  <button
                    onClick={handleUploadCommit}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm & Import {uploadPreview.valid_count} Validated Records
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
