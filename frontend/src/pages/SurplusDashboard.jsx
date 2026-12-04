import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  HeartHandshake,
  Phone,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import Layout from '../components/Layout';
import { api } from '../services/api';

export default function SurplusDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [newSurplus, setNewSurplus] = useState({
    meal_record_id: '',
    ngo_partner_id: '',
    food_description: '',
    eligible_portions: 10,
    estimated_weight_kg: 3.5,
    safety_confirmed: false,
    pickup_hours_from_now: 2,
  });

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadSurplus = async () => {
    setLoading(true);
    try {
      const { data: res } = await api.get('/api/surplus');
      setData(res);
      const availRec = (res.eligible_unserved_records || []).find((r) => !r.already_listed);
      if (availRec) {
        setNewSurplus((s) => ({
          ...s,
          meal_record_id: String(availRec.meal_record_id),
          food_description: `Unserved ${availRec.title} (${availRec.meal_type}) — hygienically stored`,
          eligible_portions: availRec.unserved_surplus_portions,
          estimated_weight_kg: availRec.estimated_weight_kg,
          ngo_partner_id: res.partners?.[0] ? String(res.partners[0].id) : '',
        }));
      }
    } catch {
      showToast('error', 'Failed to load surplus food recovery data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSurplus();
  }, []);

  const handleCreateSurplus = async (e) => {
    e.preventDefault();
    if (!newSurplus.safety_confirmed) {
      showToast(
        'error',
        'You must confirm that the food is hygienically stored, unserved surplus (NOT plate leftovers).'
      );
      return;
    }
    try {
      await api.post('/api/surplus', {
        ...newSurplus,
        meal_record_id: Number(newSurplus.meal_record_id),
        ngo_partner_id: newSurplus.ngo_partner_id ? Number(newSurplus.ngo_partner_id) : null,
        eligible_portions: Number(newSurplus.eligible_portions),
        estimated_weight_kg: Number(newSurplus.estimated_weight_kg),
        pickup_hours_from_now: Number(newSurplus.pickup_hours_from_now),
      });
      showToast('success', 'Eligible unserved surplus listed for NGO recovery.');
      loadSurplus();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Failed to create surplus request.');
    }
  };

  const handleAction = async (id, action) => {
    try {
      const { data: res } = await api.post(`/api/surplus/${id}/${action}`, {});
      showToast('success', res.message);
      loadSurplus();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || `Failed to ${action} request.`);
    }
  };

  return (
    <Layout
      title="Surplus Food Recovery (Simulated NGO Workflow)"
      subtitle="Safely route eligible unserved kitchen surplus to local NGO partners"
    >
      <div className="space-y-6">
        {/* Mandatory Food Safety Rule Banner */}
        <div className="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/40 flex items-start gap-3">
          <ShieldAlert className="w-6 h-6 text-orange-400 shrink-0 mt-0.5" />
          <div className="text-sm text-orange-100">
            <div className="font-bold text-orange-300">
              Strict Food Safety & Simulation Notice
            </div>
            <p className="text-xs text-orange-200/90 mt-0.5">
              {data?.food_safety_notice ||
                'Plate leftovers must NEVER enter the donation workflow. Only hygienically stored, unserved kitchen surplus meeting FSSAI handling guidelines is eligible. This is a simulated NGO workflow, not an official certification.'}
            </p>
          </div>
        </div>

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

        {loading || !data ? (
          <div className="h-48 rounded-2xl bg-[#0f172a] animate-pulse" />
        ) : (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* List New Eligible Surplus */}
            <div className="lg:col-span-5 space-y-6">
              <form
                onSubmit={handleCreateSurplus}
                className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <HeartHandshake className="w-5 h-5 text-emerald-400" />
                  List Eligible Unserved Surplus
                </h3>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    Source Meal Record (Unserved Surplus Only)
                  </label>
                  <select
                    value={newSurplus.meal_record_id}
                    onChange={(e) => {
                      const rec = data.eligible_unserved_records.find(
                        (r) => String(r.meal_record_id) === e.target.value
                      );
                      setNewSurplus((s) => ({
                        ...s,
                        meal_record_id: e.target.value,
                        eligible_portions: rec?.unserved_surplus_portions || 10,
                        estimated_weight_kg: rec?.estimated_weight_kg || 3.5,
                        food_description: rec
                          ? `Unserved ${rec.title} (${rec.meal_type}) — hygienically stored`
                          : s.food_description,
                      }));
                    }}
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    {data.eligible_unserved_records
                      .filter((r) => !r.already_listed)
                      .map((r) => (
                        <option key={r.meal_record_id} value={r.meal_record_id}>
                          {r.meal_date} • {r.meal_type} ({r.unserved_surplus_portions} unserved portions)
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Target NGO Partner</label>
                  <select
                    value={newSurplus.ngo_partner_id}
                    onChange={(e) =>
                      setNewSurplus((s) => ({ ...s, ngo_partner_id: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    {data.partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.area})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Food Description</label>
                  <input
                    required
                    value={newSurplus.food_description}
                    onChange={(e) =>
                      setNewSurplus((s) => ({ ...s, food_description: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400">Portions</label>
                    <input
                      type="number"
                      min="1"
                      value={newSurplus.eligible_portions}
                      onChange={(e) =>
                        setNewSurplus((s) => ({ ...s, eligible_portions: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-2.5 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Weight (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      value={newSurplus.estimated_weight_kg}
                      onChange={(e) =>
                        setNewSurplus((s) => ({ ...s, estimated_weight_kg: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-2.5 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Pickup Window (h)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="6"
                      value={newSurplus.pickup_hours_from_now}
                      onChange={(e) =>
                        setNewSurplus((s) => ({ ...s, pickup_hours_from_now: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-2.5 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#080f1e] border border-slate-800 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSurplus.safety_confirmed}
                    onChange={(e) =>
                      setNewSurplus((s) => ({ ...s, safety_confirmed: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    I confirm this food is <strong>unserved surplus</strong> stored at safe holding
                    temperature and contains <strong>zero plate leftovers</strong>.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={!newSurplus.meal_record_id}
                  className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  Publish Surplus for NGO Pickup
                </button>
              </form>

              {/* NGO Partners Directory */}
              <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-3">
                <h4 className="text-sm font-bold text-white">Mock NGO Recovery Partners</h4>
                {data.partners.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-[#080f1e] border border-slate-800 text-xs space-y-1"
                  >
                    <div className="font-bold text-emerald-300 flex justify-between">
                      <span>{p.name}</span>
                      <span className="text-slate-400">{p.vehicle_type}</span>
                    </div>
                    <div className="text-slate-400 flex items-center gap-3">
                      <span>{p.contact_person}</span>
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {p.phone}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active & Past Requests */}
            <div className="lg:col-span-7 space-y-4">
              <h3 className="text-base font-bold text-white">Surplus Recovery Workflow Queue</h3>
              {data.requests.map((req) => (
                <div
                  key={req.id}
                  className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold uppercase px-2.5 py-0.5 rounded-full ${
                            req.status === 'handed_over'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : req.status === 'accepted'
                              ? 'bg-blue-500/15 text-blue-300'
                              : req.status === 'rejected'
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {req.status.replace('_', ' ')}
                        </span>
                        <span className="text-xs text-slate-400 capitalize">
                          {req.meal_date} • {req.meal_type}
                        </span>
                      </div>
                      <h4 className="font-bold text-white mt-2">{req.food_description}</h4>
                      <div className="text-xs text-slate-400 mt-1">
                        Partner: <strong className="text-slate-200">{req.ngo_name}</strong>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-2xl font-extrabold text-emerald-400">
                        {req.eligible_portions} portions
                      </div>
                      <div className="text-xs text-slate-400">~{req.estimated_weight_kg} kg</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800 text-xs">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      Pickup Deadline: {new Date(req.pickup_deadline).toLocaleString()}
                    </span>

                    <div className="flex gap-2">
                      {req.status === 'available' && (
                        <>
                          <button
                            onClick={() => handleAction(req.id, 'accept')}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            NGO Accept
                          </button>
                          <button
                            onClick={() => handleAction(req.id, 'reject')}
                            className="px-3.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/30 text-red-300 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </>
                      )}

                      {req.status === 'accepted' && (
                        <button
                          onClick={() => handleAction(req.id, 'handover')}
                          className="px-4 py-1.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Truck className="w-4 h-4" />
                          Confirm Handover
                        </button>
                      )}
                    </div>
                  </div>

                  {req.handover_notes && (
                    <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-2.5">
                      Handover Confirmed: {req.handover_notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
