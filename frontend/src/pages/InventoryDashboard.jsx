import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Download,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import Layout from '../components/Layout';
import { api } from '../services/api';

export default function InventoryDashboard() {
  const [inventoryData, setInventoryData] = useState({ items: [], low_stock_alerts: [] });
  const [recipesData, setRecipesData] = useState({ recipes: [], portion_simulation: [] });
  const [holidays, setHolidays] = useState([]);
  const [procurement, setProcurement] = useState(null);
  const [activeTab, setActiveTab] = useState('stock'); // stock | recipes | procurement

  const [simMealType, setSimMealType] = useState('lunch');
  const [simPortions, setSimPortions] = useState(290);
  const [includeHolidays, setIncludeHolidays] = useState(true);
  const [stockDrafts, setStockDrafts] = useState({});
  const [toast, setToast] = useState(null);

  const [newIng, setNewIng] = useState({
    name: '',
    unit: 'kg',
    category: 'Staples',
    reorder_threshold: 20,
    unit_cost_inr: 60,
    initial_stock: 30,
  });

  const [newRecipe, setNewRecipe] = useState({
    meal_type: 'lunch',
    dish_name: '',
    ingredient_id: '',
    quantity_per_portion: 0.05,
    unit: 'kg',
  });

  const [newHoliday, setNewHoliday] = useState({
    holiday_date: '',
    name: '',
    attendance_factor: 0.55,
    notes: '',
  });

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = async () => {
    try {
      const [invRes, recRes, holRes, procRes] = await Promise.all([
        api.get('/api/inventory'),
        api.get('/api/recipes', {
          params: { meal_type: simMealType, planned_portions: simPortions },
        }),
        api.get('/api/holidays'),
        api.post('/api/procurement/calculate', { include_holidays: includeHolidays }),
      ]);
      setInventoryData(invRes.data);
      setRecipesData(recRes.data);
      setHolidays(holRes.data || []);
      setProcurement(procRes.data);

      const drafts = {};
      (invRes.data?.items || []).forEach((item) => {
        drafts[item.ingredient_id] = item.available_quantity;
      });
      setStockDrafts(drafts);

      if (invRes.data?.items?.length && !newRecipe.ingredient_id) {
        setNewRecipe((r) => ({ ...r, ingredient_id: String(invRes.data.items[0].ingredient_id) }));
      }
    } catch {
      showToast('error', 'Failed to load inventory and procurement data.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    api
      .get('/api/recipes', {
        params: { meal_type: simMealType, planned_portions: Number(simPortions) || 1 },
      })
      .then((res) => setRecipesData(res.data))
      .catch(() => {});
  }, [simMealType, simPortions]);

  const handleUpdateStock = async (item) => {
    const qty = Number(stockDrafts[item.ingredient_id]);
    if (Number.isNaN(qty) || qty < 0) {
      showToast('error', 'Stock quantity cannot be negative.');
      return;
    }
    try {
      await api.put(`/api/inventory/${item.ingredient_id}`, {
        ingredient_id: item.ingredient_id,
        available_quantity: qty,
      });
      showToast('success', `Updated ${item.name} stock to ${qty} ${item.unit}.`);
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Stock update failed.');
    }
  };

  const handleAddIngredient = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/inventory', {
        ...newIng,
        reorder_threshold: Number(newIng.reorder_threshold),
        unit_cost_inr: Number(newIng.unit_cost_inr),
        initial_stock: Number(newIng.initial_stock),
      });
      setNewIng({
        name: '',
        unit: 'kg',
        category: 'Staples',
        reorder_threshold: 20,
        unit_cost_inr: 60,
        initial_stock: 30,
      });
      showToast('success', 'Ingredient added to inventory.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Could not add ingredient.');
    }
  };

  const handleAddRecipe = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/recipes', {
        ...newRecipe,
        ingredient_id: Number(newRecipe.ingredient_id),
        quantity_per_portion: Number(newRecipe.quantity_per_portion),
      });
      setNewRecipe((r) => ({ ...r, dish_name: '' }));
      showToast('success', 'Recipe rule saved.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Failed to save recipe.');
    }
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/holidays', {
        ...newHoliday,
        attendance_factor: Number(newHoliday.attendance_factor),
      });
      setNewHoliday({ holiday_date: '', name: '', attendance_factor: 0.55, notes: '' });
      showToast('success', 'Holiday added & weekly procurement recalculated.');
      loadAll();
    } catch (err) {
      showToast('error', err?.response?.data?.detail || 'Failed to add holiday.');
    }
  };

  const handleRecalculateProcurement = async (holFlag) => {
    setIncludeHolidays(holFlag);
    try {
      const { data } = await api.post('/api/procurement/calculate', {
        include_holidays: holFlag,
      });
      setProcurement(data);
    } catch {
      showToast('error', 'Failed to recalculate weekly procurement.');
    }
  };

  return (
    <Layout
      title="Inventory & Weekly Procurement"
      subtitle="Ingredient stock, recipe portion multipliers & holiday-aware weekly purchasing"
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

        {/* Low Stock Alert Strip */}
        {inventoryData.low_stock_alerts?.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-amber-200 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                <strong>{inventoryData.low_stock_alerts.length} Low-Stock Alert(s):</strong>{' '}
                {inventoryData.low_stock_alerts
                  .map((a) => `${a.name} (${a.available_quantity} ${a.unit})`)
                  .join(' • ')}
              </span>
            </div>
            <button
              onClick={() => setActiveTab('procurement')}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              View Purchase Plan
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {[
            { id: 'stock', label: 'Current Stock & Ingredients' },
            { id: 'recipes', label: 'Recipes & Portion Calculator' },
            { id: 'procurement', label: 'Weekly Holiday-Aware Procurement' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#0f172a] text-slate-300 border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: STOCK */}
        {activeTab === 'stock' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-400" />
                Ingredient Inventory
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Ingredient</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Available Stock</th>
                      <th className="py-2 pr-3">Threshold</th>
                      <th className="py-2 pr-3">Cost/Unit</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {inventoryData.items.map((item) => (
                      <tr key={item.ingredient_id} className="text-slate-200">
                        <td className="py-2.5 pr-3 font-semibold">
                          {item.name}
                          {item.is_low_stock && (
                            <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-300">
                              LOW
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-400 text-xs">{item.category}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              value={stockDrafts[item.ingredient_id] ?? item.available_quantity}
                              onChange={(e) =>
                                setStockDrafts((d) => ({
                                  ...d,
                                  [item.ingredient_id]: e.target.value,
                                }))
                              }
                              className="w-24 rounded-lg bg-[#080f1e] border border-slate-700 px-2.5 py-1 text-xs text-white"
                            />
                            <span className="text-xs text-slate-400">{item.unit}</span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-slate-400">
                          {item.reorder_threshold} {item.unit}
                        </td>
                        <td className="py-2.5 pr-3 text-xs">₹{item.unit_cost_inr}</td>
                        <td className="py-2.5">
                          <button
                            onClick={() => handleUpdateStock(item)}
                            className="px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                          >
                            Update
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <form
              onSubmit={handleAddIngredient}
              className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-3 h-fit"
            >
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                Add New Ingredient
              </h3>
              <input
                required
                placeholder="Ingredient Name (e.g. Curd)"
                value={newIng.name}
                onChange={(e) => setNewIng((i) => ({ ...i, name: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newIng.unit}
                  onChange={(e) => setNewIng((i) => ({ ...i, unit: e.target.value }))}
                  className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  <option value="kg">kg</option>
                  <option value="litres">litres</option>
                  <option value="pcs">pcs</option>
                  <option value="grams">grams</option>
                </select>
                <input
                  placeholder="Category"
                  value={newIng.category}
                  onChange={(e) => setNewIng((i) => ({ ...i, category: e.target.value }))}
                  className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400">Initial Qty</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={newIng.initial_stock}
                    onChange={(e) => setNewIng((i) => ({ ...i, initial_stock: e.target.value }))}
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-2.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Min Alert</label>
                  <input
                    type="number"
                    min="0"
                    value={newIng.reorder_threshold}
                    onChange={(e) =>
                      setNewIng((i) => ({ ...i, reorder_threshold: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-2.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">₹ / Unit</label>
                  <input
                    type="number"
                    min="0"
                    value={newIng.unit_cost_inr}
                    onChange={(e) => setNewIng((i) => ({ ...i, unit_cost_inr: e.target.value }))}
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-2.5 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Add Ingredient
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: RECIPES */}
        {activeTab === 'recipes' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <UtensilsCrossed className="w-5 h-5 text-blue-400" />
                  Recipe Requirement Calculator
                </h3>
                <div className="flex items-center gap-2">
                  <select
                    value={simMealType}
                    onChange={(e) => setSimMealType(e.target.value)}
                    className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-1.5 text-xs text-white"
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="snacks">Snacks</option>
                    <option value="dinner">Dinner</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    max="2000"
                    value={simPortions}
                    onChange={(e) => setSimPortions(e.target.value)}
                    className="w-24 rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-1.5 text-xs text-white"
                  />
                  <span className="text-xs text-slate-400">portions</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Dish</th>
                      <th className="py-2 pr-3">Ingredient</th>
                      <th className="py-2 pr-3">Per Portion</th>
                      <th className="py-2 pr-3">Need ({simPortions})</th>
                      <th className="py-2 pr-3">Stock</th>
                      <th className="py-2">Purchase Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {recipesData.portion_simulation?.map((row) => (
                      <tr key={row.ingredient_id} className="text-slate-200">
                        <td className="py-2.5 pr-3 text-xs text-slate-400">{row.dish_name}</td>
                        <td className="py-2.5 pr-3 font-semibold">{row.ingredient_name}</td>
                        <td className="py-2.5 pr-3">
                          {row.quantity_per_portion} {row.unit}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-emerald-300">
                          {row.needed_quantity} {row.unit}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.available_stock} {row.unit}
                        </td>
                        <td className="py-2.5 font-bold text-orange-300">
                          {row.purchase_quantity} {row.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <form
              onSubmit={handleAddRecipe}
              className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-3 h-fit"
            >
              <h3 className="text-base font-bold text-white">Add / Update Recipe Rule</h3>
              <select
                value={newRecipe.meal_type}
                onChange={(e) => setNewRecipe((r) => ({ ...r, meal_type: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="snacks">Snacks</option>
                <option value="dinner">Dinner</option>
              </select>
              <input
                required
                placeholder="Dish Name (e.g. Dal Tadka)"
                value={newRecipe.dish_name}
                onChange={(e) => setNewRecipe((r) => ({ ...r, dish_name: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <select
                value={newRecipe.ingredient_id}
                onChange={(e) => setNewRecipe((r) => ({ ...r, ingredient_id: e.target.value }))}
                className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                {inventoryData.items.map((i) => (
                  <option key={i.ingredient_id} value={i.ingredient_id}>
                    {i.name} ({i.unit})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.005"
                  min="0.001"
                  value={newRecipe.quantity_per_portion}
                  onChange={(e) =>
                    setNewRecipe((r) => ({ ...r, quantity_per_portion: e.target.value }))
                  }
                  className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                />
                <select
                  value={newRecipe.unit}
                  onChange={(e) => setNewRecipe((r) => ({ ...r, unit: e.target.value }))}
                  className="rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-sm text-white"
                >
                  <option value="kg">kg</option>
                  <option value="litres">litres</option>
                  <option value="pcs">pcs</option>
                  <option value="grams">grams</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Save Recipe Mapping
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: WEEKLY HOLIDAY-AWARE PROCUREMENT */}
        {activeTab === 'procurement' && procurement && (
          <div className="space-y-6">
            <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-emerald-400" />
                  Weekly Procurement Plan ({procurement.week_start_date} to {procurement.week_end_date})
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Separate from daily RSVP forecasting. Factors in upcoming menus, weekends, and
                  festival/holiday attendance drops.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300 bg-[#080f1e] px-3 py-2 rounded-xl border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeHolidays}
                    onChange={(e) => handleRecalculateProcurement(e.target.checked)}
                  />
                  Apply Holiday Adjustments
                </label>
                <a
                  href="/api/procurement/export"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                >
                  <Download className="w-4 h-4" />
                  Export Procurement CSV
                </a>
              </div>
            </div>

            {/* 7-day calendar strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {procurement.daily_plan?.map((d) => (
                <div
                  key={d.date}
                  className={`p-3.5 rounded-2xl border text-xs ${
                    d.label.startsWith('Holiday')
                      ? 'bg-orange-500/10 border-orange-500/40'
                      : 'bg-[#0f172a] border-slate-800'
                  }`}
                >
                  <div className="font-bold text-white">
                    {d.day_name} • {d.date.slice(5)}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{d.label}</div>
                  <div className="text-lg font-extrabold text-emerald-400 mt-2">
                    {d.total_day_portions}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    planned meals ({Math.round(d.attendance_factor * 100)}%)
                  </div>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              {/* Purchase List */}
              <div className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white">Purchase Recommendations</h4>
                  <span className="text-sm font-bold text-emerald-400">
                    Est. Purchase Cost: ₹{procurement.total_estimated_cost_inr?.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 pr-3">Ingredient</th>
                        <th className="py-2 pr-3">7-Day Need</th>
                        <th className="py-2 pr-3">In Stock</th>
                        <th className="py-2 pr-3">Buy Qty</th>
                        <th className="py-2">Est. Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {procurement.items?.map((item) => (
                        <tr key={item.ingredient_id} className="text-slate-200">
                          <td className="py-2.5 pr-3 font-semibold">{item.ingredient_name}</td>
                          <td className="py-2.5 pr-3">
                            {item.total_needed_qty} {item.unit}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-400">
                            {item.available_stock} {item.unit}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-orange-300">
                            {item.purchase_qty} {item.unit}
                          </td>
                          <td className="py-2.5">₹{item.estimated_cost_inr.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Holiday Calendar Manager */}
              <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 space-y-4 h-fit">
                <h4 className="font-bold text-white flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-orange-400" />
                  Holidays & Festivals
                </h4>
                <div className="space-y-2">
                  {holidays.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl bg-[#080f1e] border border-slate-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{h.name}</div>
                        <div className="text-slate-400">
                          {h.holiday_date} • Factor {Math.round(h.attendance_factor * 100)}%
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          await api.delete(`/api/holidays/${h.id}`);
                          loadAll();
                        }}
                        className="text-red-400 hover:text-red-300 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddHoliday} className="space-y-2.5 pt-3 border-t border-slate-800">
                  <div className="text-xs font-semibold text-slate-300">Add Holiday / Festival</div>
                  <input
                    type="date"
                    required
                    value={newHoliday.holiday_date}
                    onChange={(e) =>
                      setNewHoliday((h) => ({ ...h, holiday_date: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    placeholder="Holiday Name"
                    value={newHoliday.name}
                    onChange={(e) => setNewHoliday((h) => ({ ...h, name: e.target.value }))}
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    max="1.2"
                    value={newHoliday.attendance_factor}
                    onChange={(e) =>
                      setNewHoliday((h) => ({ ...h, attendance_factor: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Add Holiday & Recalculate
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
