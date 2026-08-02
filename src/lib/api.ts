import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where, orderBy, updateDoc, Timestamp } from "firebase/firestore";
import { db } from "./firebase";
import { format } from "date-fns";
import { ORGANIZATIONS } from "./constants";

const COLLECTION = "relatorio-operacional_daily_reports";
const LOCAL_STORAGE_KEY_PREFIX = "comandoweb_offline_relatorio-operacional_";
const SYNC_QUEUE_KEY = "comandoweb_sync_queue";

// Helpers for localStorage sync queue
function getSyncQueue(): any[] {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Error reading sync queue", e);
    return [];
  }
}

function setSyncQueue(queue: any[]) {
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch (e) {
    console.error("Error saving sync queue", e);
  }
}

function addToSyncQueue(item: { id: string; organization_id: string; reference_date: string; data: any; isNew: boolean }) {
  const queue = getSyncQueue();
  const existingIdx = queue.findIndex(
    q => q.organization_id === item.organization_id && q.reference_date === item.reference_date
  );
  if (existingIdx >= 0) {
    queue[existingIdx] = { ...queue[existingIdx], data: { ...queue[existingIdx].data, ...item.data }, updatedAt: Date.now() };
  } else {
    queue.push({ ...item, updatedAt: Date.now() });
  }
  setSyncQueue(queue);
}

function removeFromSyncQueue(organization_id: string, reference_date: string) {
  const queue = getSyncQueue().filter(
    q => !(q.organization_id === organization_id && q.reference_date === reference_date)
  );
  setSyncQueue(queue);
}

// Local draft storage
export function saveLocalDraft(organizationId: string, date: string, report: any, isSynced: boolean = false) {
  try {
    const key = `${LOCAL_STORAGE_KEY_PREFIX}${organizationId}_${date}`;
    const payload = {
      ...report,
      _local_updated_at: Date.now(),
      _is_synced: isSynced
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch (e) {
    console.error("Error saving local draft", e);
  }
}

export function getLocalDraft(organizationId: string, date: string) {
  try {
    const key = `${LOCAL_STORAGE_KEY_PREFIX}${organizationId}_${date}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error("Error getting local draft", e);
    return null;
  }
}

export function getSyncStatus() {
  const queue = getSyncQueue();
  return {
    isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
    pendingCount: queue.length,
    queue
  };
}

export async function syncPendingReports() {
  const queue = getSyncQueue();
  if (queue.length === 0) return { syncedCount: 0, remainingCount: 0 };

  let syncedCount = 0;
  const remainingQueue: any[] = [];

  for (const item of queue) {
    try {
      const ref = doc(db, COLLECTION, item.id);
      const payload = {
        ...item.data,
        updated_at: Timestamp.now()
      };
      
      if (item.isNew) {
        await setDoc(ref, { ...payload, created_at: Timestamp.now() });
      } else {
        await updateDoc(ref, payload);
      }

      // Mark locally as synced
      saveLocalDraft(item.organization_id, item.reference_date, { id: item.id, ...item.data }, true);
      syncedCount++;
    } catch (e) {
      console.warn("Failed to sync item offline:", item.id, e);
      remainingQueue.push(item);
    }
  }

  setSyncQueue(remainingQueue);
  return { syncedCount, remainingCount: remainingQueue.length };
}

// Listen for auto-sync when network comes back
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    console.log("Device is back online! Syncing pending reports...");
    syncPendingReports();
  });
}

export async function getDailyReport(organizationId: string, date: string) {
  const localDoc = getLocalDraft(organizationId, date);

  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      // Offline mode: return local doc
      return localDoc;
    }

    const q = query(
      collection(db, COLLECTION),
      where("organization_id", "==", organizationId),
      where("reference_date", "==", date)
    );
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      return localDoc || null;
    }

    // Find the latest updated document if multiple exist
    let bestDoc = snapshot.docs[0];
    let bestTime = bestDoc.data().updated_at?.toMillis ? bestDoc.data().updated_at.toMillis() : 0;

    for (let i = 1; i < snapshot.docs.length; i++) {
      const d = snapshot.docs[i];
      const data = d.data();
      const t = data.updated_at?.toMillis ? data.updated_at.toMillis() : 0;
      if (t > bestTime || (data.status === 'completed' && bestDoc.data().status !== 'completed')) {
        bestDoc = d;
        bestTime = t;
      }
    }

    const remoteData = { id: bestDoc.id, ...bestDoc.data() } as any;

    // Check if local draft is newer and unsynced
    if (localDoc && !localDoc._is_synced && localDoc._local_updated_at) {
      return { ...remoteData, ...localDoc };
    }

    // Save remote version to local cache
    saveLocalDraft(organizationId, date, remoteData, true);
    return remoteData;
  } catch (e) {
    console.warn("Firestore fetch failed, falling back to local draft", e);
    return localDoc || null;
  }
}

export async function getAllDailyReports(date: string) {
  let reportsMap: Record<string, any> = {};

  try {
    if (typeof navigator === "undefined" || navigator.onLine) {
      const q = query(
        collection(db, COLLECTION),
        where("reference_date", "==", date)
      );
      const snapshot = await getDocs(q);
      snapshot.docs.forEach(docSnap => {
        const data = docSnap.data();
        const orgId = data.organization_id;
        const newTime = data.updated_at?.toMillis ? data.updated_at.toMillis() : 0;
        const existing = reportsMap[orgId];

        if (!existing) {
          reportsMap[orgId] = { id: docSnap.id, ...data };
        } else {
          const existingTime = existing.updated_at?.toMillis ? existing.updated_at.toMillis() : 0;
          if (newTime >= existingTime || (data.status === 'completed' && existing.status !== 'completed')) {
            reportsMap[orgId] = { id: docSnap.id, ...data };
          }
        }
      });
    }
  } catch (e) {
    console.warn("Failed to fetch all daily reports from Firestore", e);
  }

  // Merge local offline drafts for all OBMs
  ORGANIZATIONS.forEach(org => {
    const localDoc = getLocalDraft(org.id, date);
    if (localDoc) {
      const existing = reportsMap[org.id];
      if (!existing || (!localDoc._is_synced && localDoc._local_updated_at)) {
        reportsMap[org.id] = { ...reportsMap[org.id], ...localDoc };
      }
    }
  });

  return Object.values(reportsMap);
}

export async function createDailyReport(data: any) {
  const newRef = doc(collection(db, COLLECTION));
  const docId = newRef.id;
  const payload = {
    ...data,
    id: docId
  };

  // Always save locally first
  saveLocalDraft(data.organization_id, data.reference_date, payload, false);

  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      addToSyncQueue({
        id: docId,
        organization_id: data.organization_id,
        reference_date: data.reference_date,
        data: payload,
        isNew: true
      });
      return { ...payload, _is_synced: false };
    }

    const firestorePayload = {
      ...payload,
      created_at: Timestamp.now(),
      updated_at: Timestamp.now()
    };
    await setDoc(newRef, firestorePayload);

    // Mark as synced locally
    saveLocalDraft(data.organization_id, data.reference_date, firestorePayload, true);
    removeFromSyncQueue(data.organization_id, data.reference_date);

    return { id: docId, ...firestorePayload, _is_synced: true };
  } catch (e) {
    console.warn("Firestore save failed, queued for offline sync:", e);
    addToSyncQueue({
      id: docId,
      organization_id: data.organization_id,
      reference_date: data.reference_date,
      data: payload,
      isNew: true
    });
    return { ...payload, _is_synced: false };
  }
}

export async function updateDailyReport(id: string, data: any) {
  const orgId = data.organization_id;
  const date = data.reference_date;

  // Always update local draft first
  const localDoc = (orgId && date) ? getLocalDraft(orgId, date) : null;
  const mergedLocal = { ...(localDoc || {}), ...data, id };
  
  if (orgId && date) {
    saveLocalDraft(orgId, date, mergedLocal, false);
  }

  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (orgId && date) {
        addToSyncQueue({
          id,
          organization_id: orgId,
          reference_date: date,
          data,
          isNew: !localDoc?.created_at
        });
      }
      return { ...mergedLocal, _is_synced: false };
    }

    const ref = doc(db, COLLECTION, id);
    const payload = {
      ...data,
      updated_at: Timestamp.now()
    };
    await setDoc(ref, payload, { merge: true });

    if (orgId && date) {
      saveLocalDraft(orgId, date, { ...mergedLocal, _is_synced: true }, true);
      removeFromSyncQueue(orgId, date);
    }

    return { ...mergedLocal, _is_synced: true };
  } catch (e) {
    console.warn("Firestore update failed, queued for offline sync:", e);
    if (orgId && date) {
      addToSyncQueue({
        id,
        organization_id: orgId,
        reference_date: date,
        data,
        isNew: false
      });
    }
    return { ...mergedLocal, _is_synced: false };
  }
}

export function getCurrentCycleDate() {
  const now = new Date();
  if (now.getHours() < 8) {
    now.setDate(now.getDate() - 1);
  }
  return format(now, "yyyy-MM-dd");
}

export function getTrafficLightStatus(report: any) {
  const now = new Date();
  const currentHour = now.getHours();
  
  if (!report) {
    return 'red';
  }
  
  if (report.status === 'completed' || report.status === 'verified') {
    return 'green';
  }
  
  if (report.status === 'in_progress') {
    return 'yellow';
  }
  
  return 'red';
}


export async function unregisterOnDuty(
  role: 'fiscal' | 'supervisor',
  date: string,
  orgId?: string
) {
  try {
    const q = query(
      collection(db, "comandoweb_on_duty_registry"),
      where("date", "==", date)
    );
    const snapshot = await getDocs(q);
    for (const d of snapshot.docs) {
      const data = d.data();
      if (data.role === role) {
        if (role === 'supervisor') {
          await deleteDoc(d.ref);
        } else if (role === 'fiscal') {
          if (!orgId || data.orgId === orgId || d.id.includes(orgId)) {
            await deleteDoc(d.ref);
          }
        }
      }
    }
  } catch (e) {
    console.error("Error unregistering on duty:", e);
  }
}

export async function registerOnDuty(
  userId: string,
  userName: string,
  role: 'fiscal' | 'supervisor',
  date: string,
  orgId?: string
) {
  try {
    // Remove quaisquer registros antigos dessa função para a mesma data/OBM antes de gravar
    await unregisterOnDuty(role, date, orgId);

    const docId = role === 'supervisor' 
      ? `supervisor_${date}` 
      : `fiscal_${orgId || 'geral'}_${date}`;

    const docRef = doc(db, "comandoweb_on_duty_registry", docId);
    await setDoc(docRef, {
      userId,
      userName,
      role,
      date,
      orgId: orgId || null,
      updatedAt: Date.now()
    });
  } catch (e) {
    console.error("Error registering on duty:", e);
  }
}

export async function getOnDutyPersonnel(date: string) {
  try {
    const q = query(
      collection(db, "comandoweb_on_duty_registry"),
      where("date", "==", date)
    );
    const snapshot = await getDocs(q);
    const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as any[];

    // Unicidade estrita:
    // 1. Apenas 1 Supervisor por data (o registro com updatedAt mais recente)
    // 2. Apenas 1 Fiscal por OBM por data (o registro com updatedAt mais recente)
    let bestSupervisor: any = null;
    const fiscalsByOrg: Record<string, any> = {};

    for (const item of docs) {
      if (item.role === 'supervisor') {
        if (!bestSupervisor || (item.updatedAt || 0) > (bestSupervisor.updatedAt || 0)) {
          bestSupervisor = item;
        }
      } else if (item.role === 'fiscal') {
        const orgKey = item.orgId || 'geral';
        if (!fiscalsByOrg[orgKey] || (item.updatedAt || 0) > (fiscalsByOrg[orgKey].updatedAt || 0)) {
          fiscalsByOrg[orgKey] = item;
        }
      }
    }

    const result: any[] = [];
    if (bestSupervisor) {
      result.push(bestSupervisor);
    }
    Object.values(fiscalsByOrg).forEach(f => result.push(f));

    return result;
  } catch (e) {
    console.error("Error fetching on duty personnel:", e);
    return [];
  }
}
