import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import StudentDashboard from './pages/StudentDashboard';
import WardenDashboard from './pages/WardenDashboard';
import KitchenDashboard from './pages/KitchenDashboard';
import InventoryDashboard from './pages/InventoryDashboard';
import AnalyticsDashboard from './pages/AnalyticsDashboard';
import SurplusDashboard from './pages/SurplusDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/student" element={<StudentDashboard />} />
        <Route path="/warden" element={<WardenDashboard />} />
        <Route path="/kitchen" element={<KitchenDashboard />} />
        <Route path="/inventory" element={<InventoryDashboard />} />
        <Route path="/analytics" element={<AnalyticsDashboard />} />
        <Route path="/surplus" element={<SurplusDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
