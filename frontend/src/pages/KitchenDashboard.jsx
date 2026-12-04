import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Info,
  Package,
  Utensils,
} from 'lucide-react';
import Layout from '../components/Layout';
import {
  fetchKitchenWithCache,
  submitMealRecordOfflineSafe,
} from '../services/api';

export default function KitchenDashboard() {
  const [data, setData] = useState(null);
  const [selectedMealType, setSelectedMealType] = useState('lunch');
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const [recordForm, setRecordForm] = useState({
    prepared_portions: 290,
    served_portions: 278,
    plate_leftovers_kg: 6.5,
    shortage_incident: false,
    shortage_portions: 0,
    notes: '',
  });

  const loadKitchen = async (mealType = selectedMealType) => {
    setLoading(true);
    try {
      const res = await fetchKitchenWithCache({ meal_type: mealType });
      setData(res.data);
      setFromCache(res.fromCache);
      const recTarget = res.data?.recommendation?.predicted_portions || 290;
      const existing = res.data?.actual_record;
      setRecordForm({
        prepared_portions: existing ? existing.prepared_portions : recTarget,
        served_portions: existing ? existing.served_portions : Math.max(0, recTarget - 10),
        plate_leftovers_kg: existing ? existing.plate_leftovers_kg : 5.5,
        shortage_incident: existing ? existing.shortage_incident : false,
        shortage_portions: existing ? existing.shortage_portions : 0,
        notes: existing?.notes || '',
      });
    } catch {
      setMessage({ type: 'error', text: 'Failed to load kitchen dashboard.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKitchen(selectedMealType);
    const onSynced = () => loadKitchen(selectedMealType);
    window.addEventListener('mealwise:synced', onSynced);
    return () => window.removeEventListener('mealwise:synced', onSynced);
  }, [selectedMealType]);

  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    if (!data?.selected_meal?.id) return;
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        meal_id: data.selected_meal.id,
        prepared_portions: Number(recordForm.prepared_portions),
        served_portions: Number(recordForm.served_portions),
        veg_prepared: data.recommendation?.veg_portions || 0,
        non_veg_prepared: data.recommendation?.non_veg_portions || 0,
        plate_leftovers_kg: Number(recordForm.plate_leftovers_kg),
        shortage_incident: Boolean(recordForm.shortage_incident),
        shortage_portions: recordForm.shortage_incident
          ? Number(recordForm.shortage_portions)
          : 0,
        notes: recordForm.notes,
      };
      const res = await submitMealRecordOfflineSafe(payload);
      if (res.queued) {
        window.dispatchEvent(new CustomEvent('mealwise:queue-updated'));
        setMessage({
          type: 'warning',
          text: 'Offline mode: Meal outcome queued in IndexedDB and will sync automatically when connected.',
        });
      } else {
        setMessage({
          type: 'success',
          text: `Recorded! Prepared ${res.data.record.prepared_portions}, Served ${res.data.record.served_portions}, Unserved Surplus ${res.data.record.unserved_surplus}.`,
        });
        await loadKitchen(selectedMealType);
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err?.response?.data?.detail || 'Failed to save meal record.',
      });
    } finally {
      setSaving(false);
    }
  };

  const rec = data?.recommendation;
  const computedSurplus = Math.max(
    0,
    Number(recordForm.prepared_portions) - Number(recordForm.served_portions)
  );

  return (
    <Layout
      title="Kitchen-First Display"
      subtitle={`Clear preparation targets & ingredient weights • ${data?.today_date || 'Today'}`}
    >
      <div className="space-y-6">
        {/* Meal Selector Pills */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(data?.available_meals || [
              { meal_type: 'breakfast' },
              { meal_type: 'lunch' },
              { meal_type: 'snacks' },
              { meal_type: 'dinner' },
            ]).map((m) => (
              <button
                key={m.meal_type}
                onClick={() => setSelectedMealType(m.meal_type)}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold uppercase tracking-wide transition cursor-pointer ${
                  selectedMealType === m.meal_type
                    ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-950/40'
                    : 'bg-[#0f172a] text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {m.meal_type}
              </button>
            ))}
          </div>

          <div className="text-sm text-slate-300 font-medium">
            {data?.selected_meal?.title} • {data?.selected_meal?.service_window}
          </div>
        </div>

        {fromCache && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-sm flex items-center gap-2">
            <Info className="w-4 h-4" />
            Offline Kitchen Cache Active — displaying last synced kitchen plan.
          </div>
        )}

        {message && (
          <div
            className={`p-4 rounded-xl border text-sm ${
              message.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : message.type === 'warning'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                : 'bg-red-500/15 border-red-500/40 text-red-200'
            }`}
          >
            {message.text}
          </div>
        )}

        {loading || !rec ? (
          <div className="h-48 rounded-2xl bg-[#0f172a] animate-pulse" />
        ) : (
          <>
            {/* PROMINENT KITCHEN RECOMMENDATION BANNER */}
            <div className="rounded-3xl bg-gradient-to-br from-emerald-500/20 via-[#0f172a] to-teal-500/10 border-2 border-emerald-500/50 p-6 sm:p-8 shadow-2xl">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-300">
                    <ChefHat className="w-4 h-4" />
                    Recommended Kitchen Batch ({data.selected_meal.meal_type})
                  </div>
                  <div className="text-4xl sm:text-5xl font-black tracking-tight text-white">
                    {rec.headline}
                  </div>
                  <div className="text-sm font-mono text-emerald-200/90">
                    {rec.formula_text}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:min-w-[280px]">
                  <div className="p-4 rounded-2xl bg-[#080f1e]/90 border border-emerald-500/30 text-center">
                    <div className="text-xs text-slate-400 uppercase">Veg Portions</div>
                    <div className="text-3xl font-extrabold text-emerald-400 mt-1">
                      {rec.veg_portions}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#080f1e]/90 border border-orange-500/30 text-center">
                    <div className="text-xs text-slate-400 uppercase">Non-Veg Portions</div>
                    <div className="text-3xl font-extrabold text-orange-400 mt-1">
                      {rec.non_veg_portions}
                    </div>
                  </div>
                </div>
              </div>

              {/* Simple Breakdown Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
                <div className="p-3.5 rounded-xl bg-[#080f1e]/80 border border-slate-800">
                  <div className="text-xs text-slate-400">Confirmed Students</div>
                  <div className="text-2xl font-bold text-white mt-0.5">{rec.confirmed_students}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#080f1e]/80 border border-slate-800">
                  <div className="text-xs text-slate-400">Est. Unconfirmed</div>
                  <div className="text-2xl font-bold text-blue-400 mt-0.5">
                    {rec.estimated_unconfirmed_students}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {rec.unconfirmed_pool} × {Math.round(rec.show_up_probability * 100)}%
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#080f1e]/80 border border-slate-800">
                  <div className="text-xs text-slate-400">Staff Meals</div>
                  <div className="text-2xl font-bold text-white mt-0.5">{rec.staff_meal_count}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#080f1e]/80 border border-slate-800">
                  <div className="text-xs text-slate-400">Safety Buffer</div>
                  <div className="text-2xl font-bold text-orange-400 mt-0.5">+{rec.safety_buffer}</div>
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              {/* Ingredient Requirements vs Stock */}
              <div className="lg:col-span-7 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Package className="w-5 h-5 text-emerald-400" />
                    Ingredient Requirements for {rec.predicted_portions} Portions
                  </h3>
                  <span className="text-xs text-slate-400">Menu: {data.selected_meal.menu_items?.join(', ')}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 pr-3">Ingredient</th>
                        <th className="py-2.5 pr-3">Per Portion</th>
                        <th className="py-2.5 pr-3">Needed</th>
                        <th className="py-2.5 pr-3">In Stock</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {data.ingredient_requirements?.map((ing) => (
                        <tr key={ing.ingredient_id} className="text-slate-200">
                          <td className="py-3 pr-3 font-semibold">{ing.ingredient_name}</td>
                          <td className="py-3 pr-3 text-slate-400">
                            {ing.quantity_per_portion} {ing.unit}
                          </td>
                          <td className="py-3 pr-3 font-bold text-emerald-300">
                            {ing.needed_quantity} {ing.unit}
                          </td>
                          <td className="py-3 pr-3">
                            {ing.available_stock} {ing.unit}
                          </td>
                          <td className="py-3">
                            {ing.purchase_quantity > 0 ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-300">
                                Short {ing.purchase_quantity} {ing.unit}
                              </span>
                            ) : ing.is_low_stock ? (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300">
                                Low After Meal
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300">
                                Stock Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {data.recent_shortages?.length > 0 && (
                  <div className="pt-3 border-t border-slate-800">
                    <div className="text-xs font-semibold text-amber-300 uppercase mb-2 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Recent Shortage Incidents
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-300">
                      {data.recent_shortages.map((sh, i) => (
                        <div key={i} className="flex justify-between bg-[#080f1e] px-3 py-2 rounded-lg">
                          <span className="capitalize">
                            {sh.date} • {sh.meal_type}: {sh.notes}
                          </span>
                          <span className="text-red-300 font-semibold">-{sh.shortage_portions} portions</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Record Actual Meal Results */}
              <form
                onSubmit={handleRecordSubmit}
                className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4 h-fit"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <ClipboardCheck className="w-5 h-5 text-orange-400" />
                    Record Actual Meal Results
                  </h3>
                  {data.actual_record && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                      Logged Today
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Actual Portions Prepared</label>
                    <input
                      type="number"
                      min="0"
                      max="5000"
                      required
                      value={recordForm.prepared_portions}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, prepared_portions: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2.5 text-sm font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Actual Portions Served</label>
                    <input
                      type="number"
                      min="0"
                      max="5000"
                      required
                      value={recordForm.served_portions}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, served_portions: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2.5 text-sm font-bold text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[#080f1e] border border-slate-800">
                    <div className="text-xs text-slate-400">Unserved Surplus</div>
                    <div className="text-xl font-bold text-blue-400">{computedSurplus} portions</div>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Plate Leftovers (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1000"
                      value={recordForm.plate_leftovers_kg}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, plate_leftovers_kg: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-[#080f1e] border border-slate-800">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordForm.shortage_incident}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, shortage_incident: e.target.checked }))
                      }
                    />
                    Shortage Incident Occurred?
                  </label>
                  {recordForm.shortage_incident && (
                    <input
                      type="number"
                      min="1"
                      max="500"
                      placeholder="Short qty"
                      value={recordForm.shortage_portions}
                      onChange={(e) =>
                        setRecordForm((f) => ({ ...f, shortage_portions: e.target.value }))
                      }
                      className="w-24 rounded-lg bg-slate-900 border border-red-500/40 px-2.5 py-1 text-xs text-white"
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Kitchen Notes</label>
                  <input
                    placeholder="e.g. Unserved rice & dal safely stored in hot-case"
                    value={recordForm.notes}
                    onChange={(e) => setRecordForm((f) => ({ ...f, notes: e.target.value }))}
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {saving ? 'Recording...' : 'Record Actual Meal Results'}
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
