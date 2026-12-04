/**
 * IndexedDB offline cache and queued-record synchronization service for MealWise PWA.
 * Caches latest menu and kitchen recommendations, queues permitted student/kitchen records
 * when offline, and replays them automatically when connectivity returns.
 */

const DB_NAME = 'mealwise_offline_db';
const DB_VERSION = 1;
const CACHE_STORE = 'snapshots';
const QUEUE_STORE = 'pending_queue';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveSnapshot(key, data) {
  try {
    const db = await openDB();
    const tx = db.transaction(CACHE_STORE, 'readwrite');
    tx.objectStore(CACHE_STORE).put({
      key,
      data,
      savedAt: new Date().toISOString(),
    });
    return new Promise((resolve) => {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getSnapshot(key) {
  try {
    const db = await openDB();
    const tx = db.transaction(CACHE_STORE, 'readonly');
    const req = tx.objectStore(CACHE_STORE).get(key);
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function queueOfflineAction(actionType, endpoint, payload) {
  const db = await openDB();
  const tx = db.transaction(QUEUE_STORE, 'readwrite');
  const item = {
    actionType,
    endpoint,
    payload: { ...payload, source: 'offline_sync' },
    queuedAt: new Date().toISOString(),
  };
  const req = tx.objectStore(QUEUE_STORE).add(item);
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve({ ...item, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

export async function getPendingQueue() {
  try {
    const db = await openDB();
    const tx = db.transaction(QUEUE_STORE, 'readonly');
    const req = tx.objectStore(QUEUE_STORE).getAll();
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteQueuedItem(id) {
  const db = await openDB();
  const tx = db.transaction(QUEUE_STORE, 'readwrite');
  tx.objectStore(QUEUE_STORE).delete(id);
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

export async function syncPendingQueue(apiClient) {
  const items = await getPendingQueue();
  if (!items.length) return { synced: 0, remaining: 0 };

  let synced = 0;
  for (const item of items) {
    try {
      await apiClient.post(item.endpoint, item.payload);
      await deleteQueuedItem(item.id);
      synced += 1;
    } catch (err) {
      // Stop on network failure; drop permanently invalid 4xx payloads after inspection
      if (err?.response && err.response.status >= 400 && err.response.status < 500) {
        await deleteQueuedItem(item.id);
      } else {
        break;
      }
    }
  }
  const remaining = (await getPendingQueue()).length;
  return { synced, remaining };
}
