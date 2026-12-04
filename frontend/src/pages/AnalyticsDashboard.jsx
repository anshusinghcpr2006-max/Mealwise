import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Info,
  Scale,
  TrendingDown,
  Utensils,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Layout from '../components/Layout';
import { api } from '../services/api';

const tooltipStyle = {
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: '12px',
  color: '#f8fafc',
  fontSize: '12px',
};

export default function AnalyticsDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/api/analytics')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  const summary = data?.summary;

  return (
    <Layout
      title="Food Waste & Consumption Analytics"
      subtitle="Prepared vs served portions, unserved surplus vs plate leftovers & procurement variance"
    >
      {loading || !data ? (
        <div className="h-64 rounded-2xl bg-[#0f172a] animate-pulse" />
      ) : (
        <div className="space-y-6">
          {/* Transparent Data Note */}
          <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-200 text-xs flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" />
              {summary.data_note}
            </span>
            <a
              href="/api/analytics/export"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              Export Analytics CSV
            </a>
          </div>

          {/* KPI Strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex justify-between">
                Prepared Portions <Utensils className="w-4 h-4 text-blue-400" />
              </div>
              <div className="text-2xl font-extrabold text-white mt-1.5">
                {summary.total_prepared_portions.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Across {summary.total_meals_recorded} recorded meals
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex justify-between">
                Served Portions <BarChart3 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-extrabold text-emerald-400 mt-1.5">
                {summary.total_served_portions.toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-300 mt-1">
                {summary.serving_efficiency_pct}% serving efficiency
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex justify-between">
                Unserved Surplus <TrendingDown className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-extrabold text-amber-300 mt-1.5">
                {summary.unserved_surplus_portions} portions
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {summary.surplus_recovered_portions} portions routed to NGOs
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex justify-between">
                Plate Leftovers (Ineligible) <Scale className="w-4 h-4 text-orange-400" />
              </div>
              <div className="text-2xl font-extrabold text-orange-300 mt-1.5">
                {summary.plate_leftovers_kg} kg
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Total waste: {summary.total_waste_weight_kg} kg
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex justify-between">
                Shortage Incidents <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <div className="text-2xl font-extrabold text-red-400 mt-1.5">
                {summary.shortage_incidents}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Recorded short-supply meals</div>
            </div>
          </div>

          {/* Charts Row 1 */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-4">1. Prepared vs Served Portions (Daily)</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Bar dataKey="prepared" name="Prepared" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="served" name="Served" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-4">
                2. Daily Food Waste Trend (Plate Leftovers vs Total Waste kg)
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.daily_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="waste_weight_kg"
                      name="Total Waste (kg)"
                      stroke="#f97316"
                      fill="#f97316"
                      fillOpacity={0.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="plate_leftovers_kg"
                      name="Plate Leftovers (kg)"
                      stroke="#eab308"
                      fill="#eab308"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts Row 2 */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-4">3. Meal-Wise Waste Comparison</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.meal_wise_comparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="meal_type" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Bar
                      dataKey="unserved_surplus"
                      name="Unserved Surplus (portions)"
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="waste_weight_kg"
                      name="Total Waste (kg)"
                      fill="#f97316"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-4">4. Historical Ingredient Consumption</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.ingredient_consumption} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                    <YAxis dataKey="ingredient" type="category" width={120} stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="consumed_qty" name="Consumed Qty" fill="#14b8a6" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 3: Procurement Variance & Shortage Incidents */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-4">
                5. Weekly Procurement Plan vs Historical Consumption
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.procurement_variance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="ingredient" stroke="#94a3b8" fontSize={10} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Bar dataKey="planned_need" name="Weekly Planned Need" fill="#3b82f6" />
                    <Bar dataKey="actual_consumed_history" name="7-Day Consumed" fill="#10b981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400" />
                6. Shortage Incident Reports
              </h3>
              {data.shortage_logs?.length === 0 ? (
                <p className="text-sm text-slate-400">No shortage incidents logged.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.shortage_logs.map((sh) => (
                    <div
                      key={sh.meal_record_id}
                      className="p-3.5 rounded-xl bg-[#080f1e] border border-red-500/25 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-bold text-white">
                        <span className="capitalize">
                          {sh.date} • {sh.meal_type}
                        </span>
                        <span className="text-red-400">Short by {sh.shortage_portions} portions</span>
                      </div>
                      <div className="text-slate-400">
                        Prepared {sh.prepared_portions} / Served {sh.served_portions} — {sh.notes}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
