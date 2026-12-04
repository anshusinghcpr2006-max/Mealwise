import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChefHat, LayoutDashboard, ShieldCheck, User, Utensils } from 'lucide-react';
import { api, demoLogin } from '../services/api';

export default function LoginPage() {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [loadingRole, setLoadingRole] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/api/students', { params: { limit: 350 } })
      .then((res) => {
        setStudents(res.data || []);
        if (res.data?.length) {
          // Pick student #250 by default or #1 so judges can see/test both booked & unbooked students
          setSelectedStudentId(String(res.data[0].id));
        }
      })
      .catch(() => setError('Unable to reach MealWise backend API. Ensure FastAPI is running on port 8000.'));
  }, []);

  const handleLogin = async (role) => {
    setError('');
    setLoadingRole(role);
    try {
      const sid = role === 'student' && selectedStudentId ? Number(selectedStudentId) : null;
      await demoLogin(role, sid);
      if (role === 'student') navigate('/student');
      else if (role === 'warden') navigate('/warden');
      else navigate('/kitchen');
    } catch (err) {
      setError(err?.response?.data?.detail || 'Demo login failed.');
    } finally {
      setLoadingRole('');
    }
  };

  return (
    <div className="min-h-screen bg-[#080f1e] text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-5xl w-full space-y-8">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            Demo Role Selection • 300-Student Nilgiri Hostel Dataset
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Choose Your MealWise Interface</h1>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
            Experience the full connected workflow across Student booking, Warden demand
            simulation, and Kitchen preparation.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm text-center">
            {error}
          </div>
        )}

        <div className="grid md:grid-cols-3 gap-6">
          {/* Student Role */}
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5 hover:border-emerald-500/50 transition">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Utensils className="w-6 h-6 text-emerald-400" />
              </div>
              <h2 className="text-xl font-bold text-white">Student Portal</h2>
              <p className="text-sm text-slate-400">
                Book daily meals, toggle Veg/Non-Veg, track cutoff timers, and view booking history.
              </p>

              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Demo Student Profile ({students.length} active)
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-xl bg-[#080f1e] border border-slate-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  {students.map((st, idx) => (
                    <option key={st.id} value={st.id}>
                      {st.roll_no} — {st.name} (Room {st.room_number})
                      {idx >= 240 ? ' [Unbooked for Lunch]' : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Tip: Pick NLG-245+ to test converting a non-responsive student into Confirmed!
                </p>
              </div>
            </div>

            <button
              onClick={() => handleLogin('student')}
              disabled={loadingRole === 'student'}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <User className="w-4 h-4" />
              {loadingRole === 'student' ? 'Signing in...' : 'Login as Student'}
            </button>
          </div>

          {/* Warden Role */}
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5 hover:border-blue-500/50 transition">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
                <LayoutDashboard className="w-6 h-6 text-blue-400" />
              </div>
              <h2 className="text-xl font-bold text-white">Warden / Admin</h2>
              <p className="text-sm text-slate-400">
                Inspect live response stats, run What-If demand simulations, manage menus, staff
                absences, CSV uploads, and waste analytics.
              </p>
              <div className="p-3 rounded-xl bg-[#080f1e] border border-slate-800 text-xs text-slate-300 space-y-1">
                <div>Account: Dr. Arvind Menon</div>
                <div className="text-slate-400">Hostel: Nilgiri Hostel (300 capacity)</div>
              </div>
            </div>

            <button
              onClick={() => handleLogin('warden')}
              disabled={loadingRole === 'warden'}
              className="w-full py-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-slate-950 font-bold text-sm transition cursor-pointer"
            >
              {loadingRole === 'warden' ? 'Signing in...' : 'Login as Warden / Admin'}
            </button>
          </div>

          {/* Kitchen Role */}
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5 hover:border-orange-500/50 transition">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
                <ChefHat className="w-6 h-6 text-orange-400" />
              </div>
              <h2 className="text-xl font-bold text-white">Kitchen Staff</h2>
              <p className="text-sm text-slate-400">
                Simple kitchen-first board: prominent portion target, veg/non-veg split, exact
                ingredient weights, and post-meal outcome recording.
              </p>
              <div className="p-3 rounded-xl bg-[#080f1e] border border-slate-800 text-xs text-slate-300 space-y-1">
                <div>Account: Rameshwar Rao (Head Chef)</div>
                <div className="text-slate-400">Shift Staff: 20 Normal Mess Staff</div>
              </div>
            </div>

            <button
              onClick={() => handleLogin('kitchen')}
              disabled={loadingRole === 'kitchen'}
              className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-sm transition cursor-pointer"
            >
              {loadingRole === 'kitchen' ? 'Signing in...' : 'Login as Kitchen Staff'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
