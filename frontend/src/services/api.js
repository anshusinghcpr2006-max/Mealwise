import axios from 'axios';
import {
  getSnapshot,
  queueOfflineAction,
  saveSnapshot,
  syncPendingQueue,
} from './offlineSync';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

export function getStoredSession() {
  try {
    const raw = localStorage.getItem('mealwise_session');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  localStorage.setItem('mealwise_session', JSON.stringify(session));
}

export function clearStoredSession() {
  localStorage.removeItem('mealwise_session');
}

export async function demoLogin(role, studentId = null) {
  const { data } = await api.post('/api/auth/demo-login', {
    role,
    student_id: studentId,
  });
  setStoredSession(data);
  return data;
}

export async function fetchTodaysMealsWithCache(studentId) {
  const cacheKey = `meals_today_${studentId || 'all'}`;
  try {
    const { data } = await api.get('/api/meals/today', {
      params: studentId ? { student_id: studentId } : {},
    });
    await saveSnapshot(cacheKey, data);
    return { data, fromCache: false, savedAt: null };
  } catch (err) {
    const cached = await getSnapshot(cacheKey);
    if (cached) {
      return { data: cached.data, fromCache: true, savedAt: cached.savedAt };
    }
    throw err;
  }
}

export async function submitMealResponseOfflineSafe(payload) {
  if (!navigator.onLine) {
    const queued = await queueOfflineAction('meal_response', '/api/responses', payload);
    return { queued: true, offlineItem: queued };
  }
  try {
    const { data } = await api.post('/api/responses', payload);
    return { queued: false, data };
  } catch (err) {
    if (!err.response) {
      const queued = await queueOfflineAction('meal_response', '/api/responses', payload);
      return { queued: true, offlineItem: queued };
    }
    throw err;
  }
}

export async function fetchKitchenWithCache(mealTypeOrId = {}) {
  const cacheKey = `kitchen_${mealTypeOrId.meal_type || mealTypeOrId.meal_id || 'default'}`;
  try {
    const { data } = await api.get('/api/kitchen/dashboard', { params: mealTypeOrId });
    await saveSnapshot(cacheKey, data);
    return { data, fromCache: false, savedAt: null };
  } catch (err) {
    const cached = await getSnapshot(cacheKey);
    if (cached) {
      return { data: cached.data, fromCache: true, savedAt: cached.savedAt };
    }
    throw err;
  }
}

export async function submitMealRecordOfflineSafe(payload) {
  if (!navigator.onLine) {
    const queued = await queueOfflineAction('meal_record', '/api/meal-records', payload);
    return { queued: true, offlineItem: queued };
  }
  try {
    const { data } = await api.post('/api/meal-records', payload);
    return { queued: false, data };
  } catch (err) {
    if (!err.response) {
      const queued = await queueOfflineAction('meal_record', '/api/meal-records', payload);
      return { queued: true, offlineItem: queued };
    }
    throw err;
  }
}

export async function flushOfflineQueue() {
  return syncPendingQueue(api);
}
