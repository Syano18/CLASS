import { db, saveDatabase } from './db.mjs';

function getServerId() {
  return String(process.env.SERVER_NODE_ID || 'CEIT-LOCAL-01').trim() || 'CEIT-LOCAL-01';
}
const LOCAL_SERVER_TIMEOUT_MS = 60_000;

let cloudOnline = false;
let lastSyncedAt = null;
let lastSyncError = null;
let syncing = false;
let localServerLastSeenAt = null;

function isCloudPortalOnlyMode() {
  return String(process.env.CLOUD_PORTAL_ONLY || '').toLowerCase() === 'true';
}

export function isSupabaseConfigured() {
  const url = String(process.env.SUPABASE_URL || '').trim();
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return Boolean(url.startsWith('http') && key.length > 20);
}

function getSupabaseBaseUrl() {
  return String(process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

function getSupabaseHeaders(extra = {}) {
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    ...extra,
  };
  // Legacy service_role keys are JWTs (eyJ...) and require Authorization: Bearer.
  // New sb_secret_... keys authenticate via the apikey header alone.
  if (!key.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function parseTimestampMs(val) {
  if (!val) return 0;
  const raw = String(val).trim();
  // SQLite datetime('now') produces "YYYY-MM-DD HH:MM:SS" in UTC without 'T'/'Z'
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw)
    ? `${raw.replace(' ', 'T')}Z`
    : raw;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

function toIsoTimestamp(val) {
  const ms = parseTimestampMs(val);
  return ms > 0 ? new Date(ms).toISOString() : new Date().toISOString();
}

async function fetchTable(tableName) {
  const baseUrl = getSupabaseBaseUrl();
  const res = await fetch(`${baseUrl}/rest/v1/${tableName}?select=*`, {
    method: 'GET',
    headers: getSupabaseHeaders(),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloud fetch "${tableName}" failed (${res.status}): ${text}`);
  }
  return res.json();
}

async function upsertTable(tableName, rows) {
  if (!rows || rows.length === 0) return;
  const baseUrl = getSupabaseBaseUrl();
  const res = await fetch(`${baseUrl}/rest/v1/${tableName}`, {
    method: 'POST',
    headers: getSupabaseHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(rows),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloud upsert "${tableName}" failed (${res.status}): ${text}`);
  }
}

/**
 * Pull remote rows created/updated from the online portal (Cloud -> On-Premise SQLite).
 * Uses Last-Write-Wins on updated_at so edits made outside campus sync down safely.
 */
async function pullCloudChanges() {
  let localChanged = false;

  // 1. Users
  const cloudUsers = await fetchTable('users');
  const getLocalUser = db.prepare(`SELECT id, updated_at FROM users WHERE id = ?`);
  const upsertLocalUser = db.prepare(`
    INSERT INTO users (id, full_name, username, email, password_hash, role, status, must_change_password, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      full_name = excluded.full_name,
      username = excluded.username,
      email = excluded.email,
      password_hash = excluded.password_hash,
      role = excluded.role,
      status = excluded.status,
      must_change_password = excluded.must_change_password,
      updated_at = excluded.updated_at
  `);
  for (const row of cloudUsers) {
    const local = getLocalUser.get(row.id);
    if (!local || parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      try {
        upsertLocalUser.run(
          row.id,
          row.full_name,
          row.username,
          row.email,
          row.password_hash,
          row.role,
          row.status,
          row.must_change_password ? 1 : 0,
          row.created_at,
          toIsoTimestamp(row.updated_at)
        );
        localChanged = true;
      } catch (e) {
        console.warn(`[Cloud Sync] Skipped user ${row.id}: ${e.message}`);
      }
    }
  }

  // 2. Faculty
  const cloudFaculty = await fetchTable('faculty');
  const getLocalFaculty = db.prepare(`SELECT id, updated_at FROM faculty WHERE id = ?`);
  const upsertLocalFaculty = db.prepare(`
    INSERT INTO faculty (id, name, department, email, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      department = excluded.department,
      email = excluded.email,
      status = excluded.status,
      updated_at = excluded.updated_at
  `);
  for (const row of cloudFaculty) {
    const local = getLocalFaculty.get(row.id);
    if (!local || parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      upsertLocalFaculty.run(
        row.id,
        row.name,
        row.department,
        row.email,
        row.status,
        toIsoTimestamp(row.updated_at)
      );
      localChanged = true;
    }
  }

  // 3. RFID Credentials (depends on faculty)
  const cloudRfid = await fetchTable('rfid_credentials');
  const getLocalRfid = db.prepare(`SELECT id, updated_at FROM rfid_credentials WHERE id = ?`);
  const upsertLocalRfid = db.prepare(`
    INSERT INTO rfid_credentials (id, faculty_id, faculty_name, card_uid, status, registered_date, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      faculty_id = excluded.faculty_id,
      faculty_name = excluded.faculty_name,
      card_uid = excluded.card_uid,
      status = excluded.status,
      registered_date = excluded.registered_date,
      updated_at = excluded.updated_at
  `);
  for (const row of cloudRfid) {
    const local = getLocalRfid.get(row.id);
    if (!local || parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      try {
        upsertLocalRfid.run(
          row.id,
          row.faculty_id,
          row.faculty_name,
          row.card_uid,
          row.status,
          row.registered_date,
          toIsoTimestamp(row.updated_at)
        );
        localChanged = true;
      } catch (e) {
        console.warn(`[Cloud Sync] Skipped RFID ${row.id}: ${e.message}`);
      }
    }
  }

  // 4. Classrooms (preserve active local hardware state if room is currently occupied)
  const cloudClassrooms = await fetchTable('classrooms');
  const getLocalClassroom = db.prepare(
    `SELECT id, current_status, updated_at FROM classrooms WHERE id = ?`
  );
  const insertLocalClassroom = db.prepare(`
    INSERT INTO classrooms (
      id, room_name, building, room_number, classroom_type, iot_device_id,
      connection, current_status, current_faculty, current_subject, current_section, last_activity, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateLocalClassroomMeta = db.prepare(`
    UPDATE classrooms
    SET room_name = ?, building = ?, room_number = ?, classroom_type = ?, iot_device_id = ?, updated_at = ?
    WHERE id = ?
  `);
  for (const row of cloudClassrooms) {
    const local = getLocalClassroom.get(row.id);
    if (!local) {
      try {
        insertLocalClassroom.run(
          row.id,
          row.room_name,
          row.building,
          row.room_number,
          row.classroom_type,
          row.iot_device_id,
          row.connection || 'OFFLINE',
          row.current_status || 'AVAILABLE',
          row.current_faculty ?? null,
          row.current_subject ?? null,
          row.current_section ?? null,
          row.last_activity ?? null,
          toIsoTimestamp(row.updated_at)
        );
        localChanged = true;
      } catch (e) {
        console.warn(`[Cloud Sync] Skipped classroom ${row.id}: ${e.message}`);
      }
    } else if (parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      updateLocalClassroomMeta.run(
        row.room_name,
        row.building,
        row.room_number,
        row.classroom_type,
        row.iot_device_id,
        toIsoTimestamp(row.updated_at),
        row.id
      );
      localChanged = true;
    }
  }

  // 5. Subjects
  const cloudSubjects = await fetchTable('subjects');
  const getLocalSubject = db.prepare(`SELECT id, updated_at FROM subjects WHERE id = ?`);
  const upsertLocalSubject = db.prepare(`
    INSERT INTO subjects (id, code, name, department, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      code = excluded.code,
      name = excluded.name,
      department = excluded.department,
      status = excluded.status,
      updated_at = excluded.updated_at
  `);
  for (const row of cloudSubjects) {
    const local = getLocalSubject.get(row.id);
    if (!local || parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      try {
        upsertLocalSubject.run(
          row.id,
          row.code,
          row.name,
          row.department,
          row.status,
          toIsoTimestamp(row.updated_at)
        );
        localChanged = true;
      } catch (e) {
        console.warn(`[Cloud Sync] Skipped subject ${row.id}: ${e.message}`);
      }
    }
  }

  // 6. Sections
  const cloudSections = await fetchTable('sections');
  const getLocalSection = db.prepare(`SELECT id, updated_at FROM sections WHERE id = ?`);
  const upsertLocalSection = db.prepare(`
    INSERT INTO sections (id, name, program, year_level, status, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      program = excluded.program,
      year_level = excluded.year_level,
      status = excluded.status,
      updated_at = excluded.updated_at
  `);
  for (const row of cloudSections) {
    const local = getLocalSection.get(row.id);
    if (!local || parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      try {
        upsertLocalSection.run(
          row.id,
          row.name,
          row.program,
          row.year_level,
          row.status,
          toIsoTimestamp(row.updated_at)
        );
        localChanged = true;
      } catch (e) {
        console.warn(`[Cloud Sync] Skipped section ${row.id}: ${e.message}`);
      }
    }
  }

  // 7. Class Schedules
  const cloudSchedules = await fetchTable('class_schedules');
  const getLocalSchedule = db.prepare(`SELECT id, updated_at FROM class_schedules WHERE id = ?`);
  const upsertLocalSchedule = db.prepare(`
    INSERT INTO class_schedules (id, faculty_name, subject_name, section_name, classroom, day, time_slot, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      faculty_name = excluded.faculty_name,
      subject_name = excluded.subject_name,
      section_name = excluded.section_name,
      classroom = excluded.classroom,
      day = excluded.day,
      time_slot = excluded.time_slot,
      updated_at = excluded.updated_at
  `);
  for (const row of cloudSchedules) {
    const local = getLocalSchedule.get(row.id);
    if (!local || parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      upsertLocalSchedule.run(
        row.id,
        row.faculty_name,
        row.subject_name,
        row.section_name,
        row.classroom,
        row.day,
        row.time_slot,
        toIsoTimestamp(row.updated_at)
      );
      localChanged = true;
    }
  }

  // 8. IoT Devices (pull newly registered devices from cloud, preserve local live telemetry)
  const cloudDevices = await fetchTable('iot_devices');
  const getLocalDevice = db.prepare(`SELECT device_id, updated_at FROM iot_devices WHERE device_id = ?`);
  const insertLocalDevice = db.prepare(`
    INSERT INTO iot_devices (
      device_id, mac_address, classroom, device_type, network_status,
      last_comm_seconds, last_seen_at, firmware, rssi, synced, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const updateLocalDeviceMeta = db.prepare(`
    UPDATE iot_devices
    SET mac_address = ?, classroom = ?, device_type = ?, firmware = ?, updated_at = ?
    WHERE device_id = ?
  `);
  for (const row of cloudDevices) {
    const local = getLocalDevice.get(row.device_id);
    if (!local) {
      insertLocalDevice.run(
        row.device_id,
        row.mac_address,
        row.classroom,
        row.device_type || 'ESP32 + RFID Reader',
        row.network_status || 'OFFLINE',
        row.last_comm_seconds ?? 0,
        row.last_seen_at ?? null,
        row.firmware || 'v2.4.1',
        row.rssi ?? -60,
        toIsoTimestamp(row.updated_at)
      );
      localChanged = true;
    } else if (parseTimestampMs(row.updated_at) > parseTimestampMs(local.updated_at)) {
      updateLocalDeviceMeta.run(
        row.mac_address,
        row.classroom,
        row.device_type || 'ESP32 + RFID Reader',
        row.firmware || 'v2.4.1',
        toIsoTimestamp(row.updated_at),
        row.device_id
      );
      localChanged = true;
    }
  }

  // 9. System Activity (pull online admin audit events)
  const cloudActivity = await fetchTable('system_activity');
  const insertActivity = db.prepare(`
    INSERT OR IGNORE INTO system_activity (id, date_time, user, action, module, description, synced)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  for (const row of cloudActivity) {
    const res = insertActivity.run(
      row.id,
      row.date_time,
      row.user,
      row.action,
      row.module,
      row.description
    );
    if (res.changes > 0) localChanged = true;
  }

  return localChanged;
}

export function getCloudSyncStatus() {
  const unsyncedLogs = db
    .prepare(`SELECT COUNT(*) AS count FROM session_logs WHERE synced = 0`)
    .get().count;
  const unsyncedActivity = db
    .prepare(`SELECT COUNT(*) AS count FROM system_activity WHERE synced = 0`)
    .get().count;
  const unsyncedDevices = db
    .prepare(`SELECT COUNT(*) AS count FROM iot_devices WHERE synced = 0`)
    .get().count;

  const configured = isSupabaseConfigured();
  const lastSeenMs = localServerLastSeenAt ? parseTimestampMs(localServerLastSeenAt) : 0;
  const heartbeatFresh = lastSeenMs > 0 && Date.now() - lastSeenMs <= LOCAL_SERVER_TIMEOUT_MS;
  const localServerReachable = configured ? Boolean(cloudOnline && heartbeatFresh) : true;

  return {
    serverId: getServerId(),
    configured,
    online: cloudOnline,
    syncing,
    lastSyncedAt,
    lastSyncError,
    unsyncedCount: unsyncedLogs + unsyncedActivity + unsyncedDevices,
    localServerReachable,
    localServerLastSeenAt,
  };
}

export async function runCloudSync() {
  if (!isSupabaseConfigured()) {
    cloudOnline = false;
    lastSyncError = 'Cloud sync not configured in .env';
    return getCloudSyncStatus();
  }
  if (syncing) return getCloudSyncStatus();

  syncing = true;
  try {
    // 1. Pull changes made online from Supabase -> Local SQLite (Cloud -> On-Premise)
    const pulledChanges = await pullCloudChanges();

    // 2. Push master tables from Local SQLite -> Supabase (On-Premise -> Cloud)
    const users = db
      .prepare(
        `SELECT id, full_name, username, email, password_hash, role, status,
                must_change_password, created_at, updated_at
         FROM users`
      )
      .all()
      .map((u) => ({
        ...u,
        must_change_password: Boolean(u.must_change_password),
        updated_at: toIsoTimestamp(u.updated_at),
      }));
    await upsertTable('users', users);

    const faculty = db
      .prepare(`SELECT id, name, department, email, status, updated_at FROM faculty`)
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    await upsertTable('faculty', faculty);

    const rfid = db
      .prepare(
        `SELECT id, faculty_id, faculty_name, card_uid, status, registered_date, updated_at
         FROM rfid_credentials`
      )
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    await upsertTable('rfid_credentials', rfid);

    const classrooms = db
      .prepare(
        `SELECT id, room_name, building, room_number, classroom_type, iot_device_id,
                connection, current_status, current_faculty, current_subject,
                current_section, last_activity, updated_at
         FROM classrooms`
      )
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    await upsertTable('classrooms', classrooms);

    const subjects = db
      .prepare(`SELECT id, code, name, department, status, updated_at FROM subjects`)
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    await upsertTable('subjects', subjects);

    const sections = db
      .prepare(`SELECT id, name, program, year_level, status, updated_at FROM sections`)
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    await upsertTable('sections', sections);

    const schedules = db
      .prepare(
        `SELECT id, faculty_name, subject_name, section_name, classroom, day, time_slot, updated_at
         FROM class_schedules`
      )
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    await upsertTable('class_schedules', schedules);

    // 3. Push unsynced hardware / telemetry rows (Store-and-Forward)
    const unsyncedDevices = db
      .prepare(
        `SELECT device_id, mac_address, classroom, device_type, network_status,
                last_comm_seconds, last_seen_at, firmware, rssi, updated_at
         FROM iot_devices WHERE synced = 0`
      )
      .all()
      .map((r) => ({ ...r, updated_at: toIsoTimestamp(r.updated_at) }));
    if (unsyncedDevices.length > 0) {
      await upsertTable('iot_devices', unsyncedDevices);
      db.prepare(`UPDATE iot_devices SET synced = 1 WHERE synced = 0`).run();
    }

    const unsyncedLogs = db
      .prepare(
        `SELECT id, date, time_in, time_out, faculty, classroom, subject, section, status
         FROM session_logs WHERE synced = 0`
      )
      .all();
    if (unsyncedLogs.length > 0) {
      await upsertTable('session_logs', unsyncedLogs);
      db.prepare(`UPDATE session_logs SET synced = 1 WHERE synced = 0`).run();
    }

    const unsyncedActivity = db
      .prepare(
        `SELECT id, date_time, user, action, module, description
         FROM system_activity WHERE synced = 0`
      )
      .all();
    if (unsyncedActivity.length > 0) {
      await upsertTable('system_activity', unsyncedActivity);
      db.prepare(`UPDATE system_activity SET synced = 1 WHERE synced = 0`).run();
    }

    // 4. Local server reachability heartbeat
    const serverId = getServerId();
    if (isCloudPortalOnlyMode()) {
      // Cloud-hosted portal reads the on-premise server's last heartbeat without overwriting it
      const rows = await fetchTable(`server_status`);
      const campusNode = Array.isArray(rows)
        ? rows.find((r) => r.server_id === serverId)
        : null;
      localServerLastSeenAt = campusNode?.last_seen_at || null;
    } else {
      const heartbeatIso = new Date().toISOString();
      await upsertTable('server_status', [
        {
          server_id: serverId,
          online: true,
          unsynced_count: 0,
          last_seen_at: heartbeatIso,
        },
      ]);
      localServerLastSeenAt = heartbeatIso;
    }

    if (
      pulledChanges ||
      unsyncedDevices.length > 0 ||
      unsyncedLogs.length > 0 ||
      unsyncedActivity.length > 0
    ) {
      saveDatabase();
    }

    cloudOnline = true;
    lastSyncedAt = new Date().toISOString();
    lastSyncError = null;
  } catch (err) {
    cloudOnline = false;
    lastSyncError = err instanceof Error ? err.message : 'Cloud sync failed';
    console.warn(`[Cloud Sync] Offline or error: ${lastSyncError}`);
  } finally {
    syncing = false;
  }

  return getCloudSyncStatus();
}

export function startCloudSyncScheduler() {
  const intervalSec = Math.max(10, Number(process.env.CLOUD_SYNC_INTERVAL_SECONDS || 20));
  if (isSupabaseConfigured()) {
    console.log(`[Cloud Sync] Supabase configured — two-way syncing every ${intervalSec}s`);
    runCloudSync();
  } else {
    console.log(
      '[Cloud Sync] Running in local-only mode (set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in .env to enable cloud sync)'
    );
  }
  setInterval(() => {
    if (isSupabaseConfigured()) {
      runCloudSync();
    }
  }, intervalSec * 1000);
}
