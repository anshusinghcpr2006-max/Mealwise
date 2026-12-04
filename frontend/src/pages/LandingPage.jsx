import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  ChefHat,
  CheckCircle2,
  HeartHandshake,
  LayoutDashboard,
  Package,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';

const WORKFLOW_STEPS = [
  { step: '01', title: 'Student Meal Booking', desc: 'YES / NO / UNSURE + Veg/Non-Veg before cutoff' },
  { step: '02', title: 'Demand Prediction', desc: 'Explainable D = C + (U × P) + S + B' },
  { step: '03', title: 'Kitchen Preparation', desc: 'Clear portion targets & recipe needs' },
  { step: '04', title: 'Actual Consumption', desc: 'Record served, surplus & shortages' },
  { step: '05', title: 'Waste & NGO Recovery', desc: 'Separate plate waste vs safe surplus' },
  { step: '06', title: 'Weekly Procurement', desc: 'Holiday-aware purchase planning' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#080f1e] text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-[#080f1e]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-950/50">
              <Utensils className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-xl tracking-tight text-white">MealWise</span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                PARALLAX 2026
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/kitchen"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition"
            >
              <ChefHat className="w-4 h-4 text-orange-400" />
              Kitchen Display
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition shadow-lg shadow-emerald-950/40"
            >
              Launch Live Demo
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-16 pb-14">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Explainable Hostel Food Demand & Zero-Waste Operations
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Cook the <span className="text-emerald-400">Right Quantity</span> Every Single Meal.
            </h1>
            <p className="text-lg text-slate-300 leading-relaxed max-w-2xl">
              MealWise doesn&apos;t just count meals. It predicts demand, plans preparation,
              manages resources, and helps prevent avoidable food waste across college hostels and
              institutional kitchens.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition"
              >
                Enter Demo Portal
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/warden"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-white font-semibold text-sm transition"
              >
                <LayoutDashboard className="w-4 h-4 text-blue-400" />
                Warden & Simulator
              </Link>
              <Link
                to="/student"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-white font-semibold text-sm transition"
              >
                <Utensils className="w-4 h-4 text-emerald-400" />
                Student Booking
              </Link>
            </div>
          </div>

          {/* Explainable Prediction Card */}
          <div className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <BrainCircuit className="w-4 h-4" />
                Explainable Prediction Engine
              </span>
              <span className="text-xs px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
                Live Lunch Example
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[#080f1e] border border-slate-800 font-mono text-sm text-emerald-300">
              D = C + (U × P) + S + B
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-slate-400 text-xs">Confirmed (C)</div>
                <div className="text-xl font-bold text-white">200 students</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-slate-400 text-xs">Unconfirmed (U × 60%)</div>
                <div className="text-xl font-bold text-blue-400">100 × 0.60 = 60</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-slate-400 text-xs">Available Staff (S)</div>
                <div className="text-xl font-bold text-white">20 meals</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-slate-400 text-xs">Safety Buffer (B)</div>
                <div className="text-xl font-bold text-orange-400">+10 portions</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/10 border border-emerald-500/40 flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-300 font-semibold uppercase">Kitchen Target</div>
                <div className="text-2xl font-extrabold text-white">PREPARE 290 PORTIONS</div>
              </div>
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            </div>
          </div>
        </div>
      </section>

      {/* End-to-End Workflow Strip */}
      <section className="max-w-7xl mx-auto px-6 py-10">
        <h2 className="text-lg font-bold text-white mb-5">Connected End-to-End Hostel Kitchen Workflow</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="p-4 rounded-2xl bg-[#0f172a] border border-slate-800/90 hover:border-emerald-500/40 transition"
            >
              <div className="text-xs font-bold text-emerald-400 mb-1">STEP {item.step}</div>
              <div className="font-semibold text-white text-sm mb-1">{item.title}</div>
              <div className="text-xs text-slate-400">{item.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Role Cards */}
      <section className="max-w-7xl mx-auto px-6 py-10 pb-20">
        <div className="grid md:grid-cols-3 gap-6">
          <Link
            to="/student"
            className="p-6 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-emerald-500/50 transition group"
          >
            <Utensils className="w-8 h-8 text-emerald-400 mb-4" />
            <h3 className="text-lg font-bold text-white group-hover:text-emerald-300">
              Student Meal Booking
            </h3>
            <p className="text-sm text-slate-400 mt-2">
              View daily Indian hostel menus, countdown cutoffs, select Veg/Non-Veg, and RSVP YES,
              NO, or UNSURE—even offline via PWA cache.
            </p>
          </Link>
          <Link
            to="/warden"
            className="p-6 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-blue-500/50 transition group"
          >
            <BarChart3 className="w-8 h-8 text-blue-400 mb-4" />
            <h3 className="text-lg font-bold text-white group-hover:text-blue-300">
              Warden Command & Simulator
            </h3>
            <p className="text-sm text-slate-400 mt-2">
              Run real-time What-If simulations, manage staff absences, upload validated CSV/Excel
              datasets, and track smart shortage/surplus alerts.
            </p>
          </Link>
          <Link
            to="/kitchen"
            className="p-6 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-orange-500/50 transition group"
          >
            <ChefHat className="w-8 h-8 text-orange-400 mb-4" />
            <h3 className="text-lg font-bold text-white group-hover:text-orange-300">
              Kitchen-First Display & Recovery
            </h3>
            <p className="text-sm text-slate-400 mt-2">
              Zero-clutter portion targets, exact recipe ingredient needs vs stock, actual outcome
              logging, and FSSAI-safe unserved surplus NGO recovery.
            </p>
          </Link>
        </div>

        <div className="mt-8 grid sm:grid-cols-3 gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#0f172a]/70 border border-slate-800/80">
            <Package className="w-4 h-4 text-emerald-400 shrink-0" />
            Holiday-aware weekly procurement & recipe engine
          </div>
          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#0f172a]/70 border border-slate-800/80">
            <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
            Plate leftovers strictly excluded from NGO donations
          </div>
          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#0f172a]/70 border border-slate-800/80">
            <HeartHandshake className="w-4 h-4 text-orange-400 shrink-0" />
            100% local SQLite + FastAPI + React PWA—no paid APIs
          </div>
        </div>
      </section>
    </div>
  );
}
