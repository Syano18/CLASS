import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';
import { db, DB_PATH, hashPassword, saveDatabase, verifyPassword } from './db.mjs';
import { sendFacultyCredentialsEmail, sendPasswordResetEmail } from './mailer.mjs';
import { getCloudSyncStatus, runCloudSync, startCloudSyncScheduler } from './cloudSync.mjs';

function nextSequentialId(tableName, prefix) {
  const rows = db.prepare(`SELECT id FROM "${tableName}"`).all();
  let maxNum = 0;
  for (const r of rows) {
    const str = String(r.id || '');
    if (str.startsWith(prefix)) {
      const n = parseInt(str.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

function generateTempPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function generateTempUsername(email, fullName) {
  let base = '';
  if (email && email.includes('@')) {
    base = email.split('@')[0].toLowerCase();
  } else {
    base = String(fullName || 'user')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 10);
  }
  base = base.replace(/[^a-z0-9]/g, '').slice(0, 10) || 'user';

  let candidate = '';
  do {
    const suffix = String(crypto.randomInt(1000, 9999));
    candidate = `tmp_${base}_${suffix}`;
  } while (db.prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?)`).get(candidate));

  return candidate;
}

const PORT = Number(process.env.PORT || 3001);
const HEARTBEAT_TIMEOUT_MS = 45_000; // Mark device OFFLINE if no heartbeat for 45 seconds
const SCAN_COOLDOWN_MS = Number(process.env.SCAN_COOLDOWN_SECONDS || 30) * 1000;
const DB_VIEWER_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const lastHeartbeatByDevice = new Map();
const lastScanByDeviceCard = new Map();
const dbViewerTokens = new Map();

function verifyDbViewerPassword(input) {
  const expected = String(
    process.env.DB_VIEWER_PASSWORD || process.env.DB_ENCRYPTION_KEY || ''
  ).trim();
  const actual = String(input || '');
  if (!expected || !actual) return false;
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isValidDbViewerToken(req) {
  const token = String(req.headers['x-db-token'] || '').trim();
  if (!token) return false;
  const expiresAt = dbViewerTokens.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    dbViewerTokens.delete(token);
    return false;
  }
  return true;
}

function formatNow() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yyyy = now.getFullYear();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${mm}/${dd}/${yyyy} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

function formatTodayDate() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function formatCurrentTime() {
  const now = new Date();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

function logActivity(user, action, moduleName, description) {
  const id = `ACT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  db.prepare(
    `INSERT INTO system_activity (id, date_time, user, action, module, description, synced)
     VALUES (?, ?, ?, ?, ?, ?, 0)`
  ).run(id, formatNow(), user, action, moduleName, description);
}

function getBootstrapData() {
  const faculty = db
    .prepare(`SELECT id, name, department, email, status FROM faculty ORDER BY id ASC`)
    .all();

  const rfidCredentials = db
    .prepare(
      `SELECT id, faculty_id AS facultyId, faculty_name AS facultyName, card_uid AS cardUid,
              status, registered_date AS registeredDate
       FROM rfid_credentials ORDER BY id ASC`
    )
    .all();

  const rawIotDevices = db
    .prepare(
      `SELECT device_id AS deviceId, mac_address AS macAddress, classroom,
              device_type AS deviceType, network_status AS networkStatus,
              last_comm_seconds AS lastCommSeconds, last_seen_at AS lastSeenAt,
              firmware, rssi
       FROM iot_devices ORDER BY device_id ASC`
    )
    .all();

  const nowMs = Date.now();
  const liveStatusByDevice = new Map();

  const iotDevices = rawIotDevices.map((dev) => {
    const key = String(dev.deviceId).toUpperCase();
    const lastTs = lastHeartbeatByDevice.get(key) ?? dev.lastSeenAt ?? null;
    const elapsedSec = lastTs !== null ? Math.max(0, Math.floor((nowMs - lastTs) / 1000)) : -1;
    const isOnline = Boolean(lastTs !== null && nowMs - lastTs <= HEARTBEAT_TIMEOUT_MS);
    const networkStatus = isOnline ? 'CONNECTED' : 'OFFLINE';
    liveStatusByDevice.set(key, networkStatus);
    return {
      deviceId: dev.deviceId,
      macAddress: dev.macAddress,
      classroom: dev.classroom,
      deviceType: dev.deviceType,
      networkStatus,
      lastCommSeconds: elapsedSec,
      firmware: dev.firmware,
      rssi: dev.rssi,
    };
  });

  const classrooms = db
    .prepare(
      `SELECT id, room_name AS roomName, building, room_number AS roomNumber,
              classroom_type AS classroomType, iot_device_id AS iotDeviceId,
              connection, current_status AS currentStatus,
              current_faculty AS currentFaculty, current_subject AS currentSubject,
              current_section AS currentSection, last_activity AS lastActivity
       FROM classrooms ORDER BY id ASC`
    )
    .all()
    .map((c) => ({
      ...c,
      connection: liveStatusByDevice.get(String(c.iotDeviceId).toUpperCase()) ?? 'OFFLINE',
    }));

  const liveRooms = classrooms.map((c) => ({
    classroom: c.roomName,
    iotDeviceId: c.iotDeviceId,
    connection: c.connection,
    status: c.currentStatus,
    faculty: c.currentFaculty || undefined,
    subject: c.currentSubject || undefined,
    section: c.currentSection || undefined,
    startTime: c.currentStatus === 'ACTIVE' ? c.lastActivity || undefined : undefined,
  }));

  const subjects = db
    .prepare(`SELECT id, code, name, department, status FROM subjects ORDER BY id ASC`)
    .all();

  const sections = db
    .prepare(
      `SELECT id, name, program, year_level AS yearLevel, status FROM sections ORDER BY id ASC`
    )
    .all();

  const schedules = db
    .prepare(
      `SELECT id, faculty_name AS facultyName, subject_name AS subjectName,
              section_name AS sectionName, classroom, day, time_slot AS timeSlot
       FROM class_schedules ORDER BY id ASC`
    )
    .all();

  const sessionLogs = db
    .prepare(
      `SELECT id, date, time_in AS timeIn, time_out AS timeOut, faculty,
              classroom, subject, section, status
       FROM session_logs ORDER BY rowid DESC`
    )
    .all();

  const users = db
    .prepare(
      `SELECT id, full_name AS fullName, username, email, role, status, created_at AS createdAt
       FROM users ORDER BY id ASC`
    )
    .all();

  const systemActivity = db
    .prepare(
      `SELECT id, date_time AS dateTime, user, action, module, description
       FROM system_activity ORDER BY rowid DESC LIMIT 100`
    )
    .all();

  const unsyncedLogs = db
    .prepare(`SELECT COUNT(*) AS count FROM session_logs WHERE synced = 0`)
    .get().count;

  return {
    faculty,
    rfidCredentials,
    classrooms,
    liveRooms,
    subjects,
    sections,
    schedules,
    iotDevices,
    sessionLogs,
    users,
    systemActivity,
    serverStatus: getCloudSyncStatus(),
  };
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function sendJson(res, statusCode, payload, shouldPersist = false) {
  if (shouldPersist && statusCode >= 200 && statusCode < 300) {
    saveDatabase();
  }
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (!req.url) return sendJson(res, 400, { error: 'Missing URL' });

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-db-token',
    });
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;
  const method = req.method || 'GET';
  const respond = (statusCode, payload) =>
    sendJson(res, statusCode, payload, MUTATING_METHODS.has(method) && pathname !== '/api/auth/login');

  try {
    // Health & Bootstrap
    if (method === 'GET' && pathname === '/api/health') {
      return respond(200, {
        ok: true,
        database: 'SQLite (AES-256-GCM Encrypted)',
        encrypted: true,
        dbPath: DB_PATH,
      });
    }

    if (method === 'GET' && pathname === '/api/bootstrap') {
      return respond(200, getBootstrapData());
    }

    // Database Viewer Password Unlock / Lock
    if (method === 'POST' && pathname === '/api/db/unlock') {
      const { password } = await readBody(req);
      if (!verifyDbViewerPassword(password)) {
        return sendJson(res, 401, { error: 'Incorrect database password.' });
      }
      const token = crypto.randomBytes(32).toString('hex');
      dbViewerTokens.set(token, Date.now() + DB_VIEWER_TOKEN_TTL_MS);
      return sendJson(res, 200, { ok: true, token });
    }

    if (method === 'POST' && pathname === '/api/db/lock') {
      const token = String(req.headers['x-db-token'] || '').trim();
      if (token) dbViewerTokens.delete(token);
      return sendJson(res, 200, { ok: true });
    }

    // Encrypted Database Viewer endpoints (password-protected, table-whitelisted)
    if (method === 'GET' && pathname === '/api/db/tables') {
      if (!isValidDbViewerToken(req)) {
        return sendJson(res, 401, { error: 'Database vault is locked. Please enter the password.' });
      }
      const tableNames = db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
        )
        .all()
        .map((r) => r.name);

      const tables = tableNames.map((name) => ({
        name,
        rowCount: db.prepare(`SELECT COUNT(*) AS count FROM "${name}"`).get().count,
      }));

      return respond(200, {
        encrypted: true,
        algorithm: 'AES-256-GCM',
        vaultFile: 'data/class.db.enc',
        tables,
      });
    }

    if (method === 'GET' && pathname.startsWith('/api/db/table/')) {
      if (!isValidDbViewerToken(req)) {
        return sendJson(res, 401, { error: 'Database vault is locked. Please enter the password.' });
      }
      const tableName = decodeURIComponent(pathname.replace('/api/db/table/', ''));
      const allowed = db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
        )
        .all()
        .map((r) => r.name);

      if (!allowed.includes(tableName)) {
        return sendJson(res, 404, { error: 'Table not found' });
      }

      const columns = db
        .prepare(`PRAGMA table_info("${tableName}")`)
        .all()
        .map((c) => ({ name: c.name, type: c.type, pk: Boolean(c.pk) }));

      const rows = db.prepare(`SELECT * FROM "${tableName}"`).all();
      return respond(200, { table: tableName, columns, rows });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/db/table/')) {
      if (!isValidDbViewerToken(req)) {
        return sendJson(res, 401, { error: 'Database vault is locked. Please enter the password.' });
      }
      const rest = pathname.replace('/api/db/table/', '');
      const slashIdx = rest.indexOf('/');
      if (slashIdx === -1) {
        return sendJson(res, 400, { error: 'Missing primary key value' });
      }
      const tableName = decodeURIComponent(rest.slice(0, slashIdx));
      const pkValue = decodeURIComponent(rest.slice(slashIdx + 1));

      const allowed = db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
        )
        .all()
        .map((r) => r.name);

      if (!allowed.includes(tableName)) {
        return sendJson(res, 404, { error: 'Table not found' });
      }

      if (tableName === 'users' && pkValue === 'USR-001') {
        return sendJson(res, 400, { error: 'Cannot delete the default Administrator account.' });
      }

      const pkCol = db
        .prepare(`PRAGMA table_info("${tableName}")`)
        .all()
        .find((c) => c.pk);

      if (!pkCol) {
        return sendJson(res, 400, { error: 'Table has no primary key' });
      }

      db.prepare(`DELETE FROM "${tableName}" WHERE "${pkCol.name}" = ?`).run(pkValue);
      return respond(200, { ok: true, table: tableName, deletedId: pkValue });
    }

    if (method === 'GET' && pathname === '/api/server/status') {
      return respond(200, getCloudSyncStatus());
    }

    if (method === 'POST' && pathname === '/api/cloud/sync') {
      const status = await runCloudSync();
      return sendJson(res, 200, status);
    }

    // Auth Login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const { username, password } = await readBody(req);
      const user = db
        .prepare(`SELECT * FROM users WHERE LOWER(username) = LOWER(?) AND status = 'ACTIVE'`)
        .get(String(username || '').trim());

      if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid username or password.' });
      }
      return respond(200, {
        user: {
          id: user.id,
          name: user.full_name,
          email: user.email,
          username: user.username,
          role: user.role,
          mustChangePassword: Boolean(user.must_change_password),
        },
      });
    }

    // Force First-Login Username & Password Change
    if (method === 'POST' && pathname === '/api/auth/change-password') {
      const { userId, currentPassword, newUsername, newPassword } = await readBody(req);
      const user = db.prepare(`SELECT * FROM users WHERE id = ? AND status = 'ACTIVE'`).get(String(userId || ''));
      if (!user) {
        return sendJson(res, 404, { error: 'User account not found.' });
      }
      if (!verifyPassword(String(currentPassword || ''), user.password_hash)) {
        return sendJson(res, 401, { error: 'Temporary password is incorrect.' });
      }
      const normalizedUsername = String(newUsername || '').trim().toLowerCase();
      if (normalizedUsername.length < 3 || !/^[a-z0-9._-]+$/.test(normalizedUsername)) {
        return sendJson(res, 400, {
          error: 'New username must be at least 3 characters (letters, numbers, ".", "_", or "-").',
        });
      }
      if (normalizedUsername === user.username.toLowerCase()) {
        return sendJson(res, 400, {
          error: 'New username must be different from your temporary username.',
        });
      }
      const existingOwner = db
        .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?`)
        .get(normalizedUsername, user.id);
      if (existingOwner) {
        return sendJson(res, 409, { error: 'That username is already taken. Please choose another.' });
      }

      const nextPwd = String(newPassword || '');
      if (nextPwd.length < 8) {
        return sendJson(res, 400, { error: 'New password must be at least 8 characters long.' });
      }
      if (nextPwd === String(currentPassword || '')) {
        return sendJson(res, 400, { error: 'New password must be different from your temporary password.' });
      }
      db.prepare(
        `UPDATE users SET username = ?, password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`
      ).run(normalizedUsername, hashPassword(nextPwd), user.id);
      logActivity(
        normalizedUsername,
        'USER UPDATED',
        'Users',
        `First-login credentials updated by ${user.full_name} (@${normalizedUsername}).`
      );
      return respond(200, { ok: true, username: normalizedUsername });
    }

    // Faculty CRUD (ALWAYS auto-creates Faculty portal account + emails temporary credentials via SMTP)
    if (method === 'POST' && pathname === '/api/faculty') {
      const body = await readBody(req);
      const id = body.id?.trim() || nextSequentialId('faculty', 'KSU-FAC-');
      db.prepare(
        `INSERT INTO faculty (id, name, department, email, status) VALUES (?, ?, ?, ?, ?)`
      ).run(id, body.name, body.department, body.email, body.status || 'ACTIVE');
      logActivity('admin', 'FACULTY ADDED', 'Faculty', `New faculty registered: ${id} (${body.name}).`);

      // Always auto-generate temporary username & temporary password
      const userId = nextSequentialId('users', 'USR-');
      const tempUsername = generateTempUsername(body.email, body.name);
      const tempPassword = generateTempPassword(10);

      db.prepare(
        `INSERT INTO users (id, full_name, username, email, password_hash, role, status, must_change_password, created_at)
         VALUES (?, ?, ?, ?, ?, 'Faculty', ?, 1, ?)`
      ).run(
        userId,
        body.name,
        tempUsername,
        body.email,
        hashPassword(tempPassword),
        body.status || 'ACTIVE',
        formatTodayDate()
      );
      logActivity(
        'admin',
        'USER ADDED',
        'Users',
        `Auto-created Faculty portal account ${userId} (@${tempUsername}) with temporary credentials for ${body.name}.`
      );

      const mailResult = await sendFacultyCredentialsEmail({
        fullName: body.name,
        email: body.email,
        username: tempUsername,
        tempPassword,
        role: 'Faculty',
      });

      if (!mailResult.sent) {
        console.log(
          `[SMTP Notice] Could not email ${body.email} (${mailResult.reason}). Temp credentials -> username: ${tempUsername} | password: ${tempPassword}`
        );
      }

      return respond(201, {
        id,
        ...body,
        account: {
          userId,
          username: tempUsername,
          tempPassword,
          emailSent: mailResult.sent,
          emailError: mailResult.reason || null,
        },
      });
    }

    if (method === 'PUT' && pathname.startsWith('/api/faculty/')) {
      const id = decodeURIComponent(pathname.replace('/api/faculty/', ''));
      const body = await readBody(req);
      db.prepare(
        `UPDATE faculty SET name = ?, department = ?, email = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(body.name, body.department, body.email, body.status, id);
      logActivity('admin', 'FACULTY UPDATED', 'Faculty', `Faculty info updated for ${id} (${body.name}).`);
      return respond(200, { id, ...body });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/faculty/')) {
      const id = decodeURIComponent(pathname.replace('/api/faculty/', ''));
      const existing = db.prepare(`SELECT name FROM faculty WHERE id = ?`).get(id);
      db.prepare(`DELETE FROM faculty WHERE id = ?`).run(id);
      if (existing) {
        logActivity('admin', 'FACULTY UPDATED', 'Faculty', `Deleted faculty record ${id} (${existing.name}).`);
      }
      return respond(200, { ok: true });
    }

    // RFID Credentials
    if (method === 'POST' && pathname === '/api/rfid') {
      const body = await readBody(req);
      const id = nextSequentialId('rfid_credentials', 'RFID-');
      const registeredDate = formatTodayDate();
      db.prepare(
        `INSERT INTO rfid_credentials (id, faculty_id, faculty_name, card_uid, status, registered_date)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, body.facultyId, body.facultyName, body.cardUid, body.status || 'ACTIVE', registeredDate);
      logActivity(
        'admin',
        'RFID REGISTERED',
        'RFID Credentials',
        `New RFID credential ${id} assigned to ${body.facultyId} (${body.facultyName}).`
      );
      return respond(201, { id, registeredDate, ...body });
    }

    if (method === 'PATCH' && pathname.match(/^\/api\/rfid\/[^/]+\/toggle$/)) {
      const id = decodeURIComponent(pathname.split('/')[3]);
      const existing = db.prepare(`SELECT * FROM rfid_credentials WHERE id = ?`).get(id);
      if (!existing) return sendJson(res, 404, { error: 'RFID credential not found' });
      const nextStatus = existing.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      db.prepare(
        `UPDATE rfid_credentials SET status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(nextStatus, id);
      logActivity(
        'admin',
        nextStatus === 'INACTIVE' ? 'RFID DEACTIVATED' : 'RFID REGISTERED',
        'RFID Credentials',
        `RFID credential ${id} set to ${nextStatus} for ${existing.faculty_name}.`
      );
      return respond(200, { id, status: nextStatus });
    }

    // Classrooms CRUD
    if (method === 'POST' && pathname === '/api/classrooms') {
      const body = await readBody(req);
      const id = body.id?.trim() || nextSequentialId('classrooms', 'CLS-');
      db.prepare(
        `INSERT INTO classrooms (id, room_name, building, room_number, classroom_type, iot_device_id, connection, current_status, current_faculty, current_subject, current_section, last_activity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        body.roomName,
        body.building,
        body.roomNumber,
        body.classroomType,
        body.iotDeviceId,
        'OFFLINE',
        body.currentStatus || 'AVAILABLE',
        body.currentFaculty || null,
        body.currentSubject || null,
        body.currentSection || null,
        body.lastActivity || null
      );

      // Link the registered IoT device to this classroom
      db.prepare(
        `UPDATE iot_devices SET classroom = ?, updated_at = datetime('now') WHERE UPPER(device_id) = UPPER(?)`
      ).run(body.roomName, body.iotDeviceId);

      logActivity('admin', 'CLASSROOM ADDED', 'Classrooms', `Added classroom ${body.roomName} linked to ${body.iotDeviceId}.`);
      return respond(201, { id, ...body });
    }

    if (method === 'PUT' && pathname.startsWith('/api/classrooms/')) {
      const id = decodeURIComponent(pathname.replace('/api/classrooms/', ''));
      const body = await readBody(req);
      db.prepare(
        `UPDATE classrooms
         SET room_name = ?, building = ?, room_number = ?, classroom_type = ?, iot_device_id = ?,
             current_status = ?, current_faculty = ?, current_subject = ?,
             current_section = ?, last_activity = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        body.roomName,
        body.building,
        body.roomNumber,
        body.classroomType,
        body.iotDeviceId,
        body.currentStatus,
        body.currentFaculty || null,
        body.currentSubject || null,
        body.currentSection || null,
        body.lastActivity || null,
        id
      );
      db.prepare(
        `UPDATE iot_devices SET classroom = ?, updated_at = datetime('now') WHERE UPPER(device_id) = UPPER(?)`
      ).run(body.roomName, body.iotDeviceId);
      logActivity('admin', 'CLASSROOM ADDED', 'Classrooms', `Updated classroom ${body.roomName} (${id}).`);
      return respond(200, { id, ...body });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/classrooms/')) {
      const id = decodeURIComponent(pathname.replace('/api/classrooms/', ''));
      db.prepare(`DELETE FROM classrooms WHERE id = ?`).run(id);
      return respond(200, { ok: true });
    }

    // Subjects CRUD
    if (method === 'POST' && pathname === '/api/subjects') {
      const body = await readBody(req);
      const id = `SUB-${Date.now()}`;
      db.prepare(
        `INSERT INTO subjects (id, code, name, department, status) VALUES (?, ?, ?, ?, ?)`
      ).run(id, body.code, body.name, body.department, body.status || 'ACTIVE');
      logActivity('admin', 'SUBJECT UPDATED', 'Subjects', `Added subject ${body.code} (${body.name}).`);
      return respond(201, { id, ...body });
    }

    if (method === 'PUT' && pathname.startsWith('/api/subjects/')) {
      const id = decodeURIComponent(pathname.replace('/api/subjects/', ''));
      const body = await readBody(req);
      db.prepare(
        `UPDATE subjects SET code = ?, name = ?, department = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(body.code, body.name, body.department, body.status, id);
      logActivity('admin', 'SUBJECT UPDATED', 'Subjects', `Updated subject ${body.code} (${body.name}).`);
      return respond(200, { id, ...body });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/subjects/')) {
      const id = decodeURIComponent(pathname.replace('/api/subjects/', ''));
      db.prepare(`DELETE FROM subjects WHERE id = ?`).run(id);
      return respond(200, { ok: true });
    }

    // Sections CRUD
    if (method === 'POST' && pathname === '/api/sections') {
      const body = await readBody(req);
      const id = `SEC-${Date.now()}`;
      db.prepare(
        `INSERT INTO sections (id, name, program, year_level, status) VALUES (?, ?, ?, ?, ?)`
      ).run(id, body.name, body.program, body.yearLevel, body.status || 'ACTIVE');
      logActivity('admin', 'SECTION UPDATED', 'Sections', `Added section ${body.name}.`);
      return respond(201, { id, ...body });
    }

    if (method === 'PUT' && pathname.startsWith('/api/sections/')) {
      const id = decodeURIComponent(pathname.replace('/api/sections/', ''));
      const body = await readBody(req);
      db.prepare(
        `UPDATE sections SET name = ?, program = ?, year_level = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(body.name, body.program, body.yearLevel, body.status, id);
      logActivity('admin', 'SECTION UPDATED', 'Sections', `Updated section ${body.name}.`);
      return respond(200, { id, ...body });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/sections/')) {
      const id = decodeURIComponent(pathname.replace('/api/sections/', ''));
      db.prepare(`DELETE FROM sections WHERE id = ?`).run(id);
      return respond(200, { ok: true });
    }

    // Class Schedules CRUD
    if (method === 'POST' && pathname === '/api/schedules') {
      const body = await readBody(req);
      const id = `SCH-${Date.now()}`;
      db.prepare(
        `INSERT INTO class_schedules (id, faculty_name, subject_name, section_name, classroom, day, time_slot)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, body.facultyName, body.subjectName, body.sectionName, body.classroom, body.day, body.timeSlot);
      logActivity('admin', 'SCHEDULE ADDED', 'Class Schedules', `New class schedule added for ${body.facultyName} (${body.subjectName}).`);
      return respond(201, { id, ...body });
    }

    if (method === 'PUT' && pathname.startsWith('/api/schedules/')) {
      const id = decodeURIComponent(pathname.replace('/api/schedules/', ''));
      const body = await readBody(req);
      db.prepare(
        `UPDATE class_schedules
         SET faculty_name = ?, subject_name = ?, section_name = ?, classroom = ?, day = ?, time_slot = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(body.facultyName, body.subjectName, body.sectionName, body.classroom, body.day, body.timeSlot, id);
      logActivity('admin', 'SCHEDULE ADDED', 'Class Schedules', `Class schedule updated for ${body.facultyName} (${body.subjectName}).`);
      return respond(200, { id, ...body });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/schedules/')) {
      const id = decodeURIComponent(pathname.replace('/api/schedules/', ''));
      db.prepare(`DELETE FROM class_schedules WHERE id = ?`).run(id);
      return respond(200, { ok: true });
    }

    // IoT Devices CRUD
    if (method === 'POST' && pathname === '/api/iot-devices') {
      const body = await readBody(req);
      db.prepare(
        `INSERT INTO iot_devices (device_id, mac_address, classroom, device_type, network_status, last_comm_seconds, firmware, rssi, synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
      ).run(
        body.deviceId,
        body.macAddress,
        body.classroom,
        body.deviceType || 'ESP32 + RFID Reader',
        'OFFLINE',
        0,
        body.firmware || 'v2.4.1',
        body.rssi ?? -55
      );
      logActivity('admin', 'DEVICE ONLINE', 'IoT Devices', `Registered ESP32 device ${body.deviceId} (${body.macAddress}) for ${body.classroom}.`);
      return respond(201, body);
    }

    if (method === 'PUT' && pathname.startsWith('/api/iot-devices/')) {
      const deviceId = decodeURIComponent(pathname.replace('/api/iot-devices/', ''));
      const body = await readBody(req);
      db.prepare(
        `UPDATE iot_devices
         SET mac_address = ?, classroom = ?, device_type = ?, network_status = ?, firmware = ?, updated_at = datetime('now')
         WHERE device_id = ?`
      ).run(body.macAddress, body.classroom, body.deviceType, body.networkStatus, body.firmware, deviceId);
      logActivity('admin', 'DEVICE ONLINE', 'IoT Devices', `Updated IoT device ${deviceId} (${body.classroom}).`);
      return respond(200, { ...body, deviceId });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/iot-devices/')) {
      const deviceId = decodeURIComponent(pathname.replace('/api/iot-devices/', ''));
      db.prepare(`DELETE FROM iot_devices WHERE device_id = ?`).run(deviceId);
      logActivity('admin', 'DEVICE ONLINE', 'IoT Devices', `Deleted IoT device ${deviceId}.`);
      return respond(200, { ok: true });
    }

    // Users CRUD (auto-generates temporary username & password + emails via SMTP)
    if (method === 'POST' && pathname === '/api/users') {
      const body = await readBody(req);
      const id = nextSequentialId('users', 'USR-');
      const createdAt = formatTodayDate();
      const tempUsername = generateTempUsername(body.email, body.fullName);
      const tempPassword = generateTempPassword(10);
      const role = body.role || 'Department Staff';

      db.prepare(
        `INSERT INTO users (id, full_name, username, email, password_hash, role, status, must_change_password, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(
        id,
        body.fullName,
        tempUsername,
        body.email,
        hashPassword(tempPassword),
        role,
        body.status || 'ACTIVE',
        createdAt
      );
      logActivity(
        'admin',
        'USER ADDED',
        'Users',
        `Created ${role} account ${id} (@${tempUsername}) with temporary credentials.`
      );

      const mailResult = await sendFacultyCredentialsEmail({
        fullName: body.fullName,
        email: body.email,
        username: tempUsername,
        tempPassword,
        role,
      });

      if (!mailResult.sent) {
        console.log(
          `[SMTP Notice] Could not email ${body.email} (${mailResult.reason}). Temp credentials -> username: ${tempUsername} | password: ${tempPassword}`
        );
      }

      return respond(201, {
        id,
        fullName: body.fullName,
        username: tempUsername,
        email: body.email,
        role,
        status: body.status || 'ACTIVE',
        createdAt,
        account: {
          userId: id,
          username: tempUsername,
          tempPassword,
          emailSent: mailResult.sent,
          emailError: mailResult.reason || null,
        },
      });
    }

    if (method === 'POST' && pathname.match(/^\/api\/users\/[^/]+\/reset-password$/)) {
      const id = decodeURIComponent(pathname.split('/')[3]);
      const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
      if (!user) {
        return sendJson(res, 404, { error: 'User account not found.' });
      }
      const tempPassword = generateTempPassword(10);
      db.prepare(
        `UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?`
      ).run(hashPassword(tempPassword), id);
      logActivity(
        'admin',
        'USER UPDATED',
        'Users',
        `Administrator reset password for ${id} (@${user.username}).`
      );

      const mailResult = await sendPasswordResetEmail({
        fullName: user.full_name,
        email: user.email,
        username: user.username,
        tempPassword,
      });

      if (!mailResult.sent) {
        console.log(
          `[SMTP Notice] Could not email password reset to ${user.email} (${mailResult.reason}). Temp password for @${user.username}: ${tempPassword}`
        );
      }

      return respond(200, {
        ok: true,
        account: {
          userId: id,
          username: user.username,
          tempPassword,
          emailSent: mailResult.sent,
          emailError: mailResult.reason || null,
        },
      });
    }

    if (method === 'PUT' && pathname.startsWith('/api/users/')) {
      const id = decodeURIComponent(pathname.replace('/api/users/', ''));
      const body = await readBody(req);
      if (body.password) {
        db.prepare(
          `UPDATE users SET full_name = ?, username = ?, email = ?, password_hash = ?, role = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(body.fullName, body.username, body.email, hashPassword(body.password), body.role, body.status, id);
      } else {
        db.prepare(
          `UPDATE users SET full_name = ?, username = ?, email = ?, role = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(body.fullName, body.username, body.email, body.role, body.status, id);
      }
      logActivity('admin', 'USER UPDATED', 'Users', `Updated user account ${id} (${body.username}).`);
      return respond(200, { id, ...body });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/users/')) {
      const id = decodeURIComponent(pathname.replace('/api/users/', ''));
      const existing = db.prepare(`SELECT username FROM users WHERE id = ?`).get(id);
      db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
      if (existing) {
        logActivity('admin', 'USER UPDATED', 'Users', `Deleted user account ${id} (${existing.username}).`);
      }
      return respond(200, { ok: true });
    }

    // ESP32 RFID Scan Endpoint (Works 100% offline on school LAN)
    if (method === 'POST' && pathname === '/api/esp32/scan') {
      const { deviceId, cardUid } = await readBody(req);
      const normalizedUid = String(cardUid || '').trim().toUpperCase();
      const normalizedDevice = String(deviceId || '').trim().toUpperCase();

      const cred = db
        .prepare(`SELECT * FROM rfid_credentials WHERE UPPER(card_uid) = ? AND status = 'ACTIVE'`)
        .get(normalizedUid);
      if (!cred) {
        return sendJson(res, 403, { access: 'DENY', reason: 'Unauthorized or inactive RFID card' });
      }

      const device = db.prepare(`SELECT * FROM iot_devices WHERE UPPER(device_id) = ?`).get(normalizedDevice);
      if (!device) {
        return sendJson(res, 404, { access: 'DENY', reason: 'Unregistered ESP32 device' });
      }

      // Scanning proves the ESP32 is live
      const scanTs = Date.now();
      lastHeartbeatByDevice.set(normalizedDevice, scanTs);
      db.prepare(
        `UPDATE iot_devices SET network_status = 'CONNECTED', last_comm_seconds = 0, last_seen_at = ?, updated_at = datetime('now') WHERE UPPER(device_id) = ?`
      ).run(scanTs, normalizedDevice);

      // Anti-double-tap cooldown per device + card
      const scanKey = `${normalizedDevice}:${normalizedUid}`;
      const prevScanTs = lastScanByDeviceCard.get(scanKey);
      if (prevScanTs && scanTs - prevScanTs < SCAN_COOLDOWN_MS) {
        const remainingSeconds = Math.ceil((SCAN_COOLDOWN_MS - (scanTs - prevScanTs)) / 1000);
        return sendJson(res, 429, {
          access: 'COOLDOWN',
          remainingSeconds,
          reason: `Duplicate tap ignored. Please wait ${remainingSeconds}s before tapping again.`,
        });
      }

      // Resolve classroom from classrooms table first (authoritative), fallback to device.classroom
      const linkedClassroom = db
        .prepare(`SELECT room_name FROM classrooms WHERE UPPER(iot_device_id) = ? LIMIT 1`)
        .get(normalizedDevice);
      const classroomName = linkedClassroom ? linkedClassroom.room_name : device.classroom;

      if (linkedClassroom && device.classroom !== linkedClassroom.room_name) {
        db.prepare(`UPDATE iot_devices SET classroom = ? WHERE UPPER(device_id) = ?`).run(
          linkedClassroom.room_name,
          normalizedDevice
        );
      }

      const nowTime = formatCurrentTime();
      const today = formatTodayDate();

      // Check if ANY session is currently ACTIVE in this classroom
      const activeSession = db
        .prepare(
          `SELECT * FROM session_logs WHERE UPPER(classroom) = UPPER(?) AND status = 'ACTIVE' LIMIT 1`
        )
        .get(classroomName);

      if (activeSession) {
        // Different teacher tapped while room is occupied -> DENY access
        if (String(activeSession.faculty).toLowerCase() !== String(cred.faculty_name).toLowerCase()) {
          logActivity(
            'System',
            'SESSION CREATED',
            'Access Control',
            `Denied RFID tap by ${cred.faculty_name} in ${classroomName} — room is currently occupied by ${activeSession.faculty}.`
          );
          return sendJson(res, 409, {
            access: 'DENY',
            reason: `Classroom ${classroomName} is currently occupied by ${activeSession.faculty}.`,
          });
        }

        // Same teacher tapped -> Time Out and free the room
        db.prepare(
          `UPDATE session_logs SET time_out = ?, status = 'COMPLETED', synced = 0, updated_at = datetime('now') WHERE id = ?`
        ).run(nowTime, activeSession.id);
        db.prepare(
          `UPDATE classrooms SET current_status = 'AVAILABLE', current_faculty = NULL, current_subject = NULL, current_section = NULL, last_activity = ? WHERE UPPER(room_name) = UPPER(?)`
        ).run(nowTime, classroomName);
        logActivity('System', 'SESSION COMPLETED', 'Session Logs', `Session in ${classroomName} completed by ${cred.faculty_name}.`);
        lastScanByDeviceCard.set(scanKey, scanTs);
        return respond(200, {
          access: 'ALLOW',
          action: 'TIME_OUT',
          faculty: cred.faculty_name,
          classroom: classroomName,
          timeOut: nowTime,
        });
      }

      // Otherwise create a new ACTIVE session -> Time In
      const sched =
        db
          .prepare(`SELECT * FROM class_schedules WHERE UPPER(classroom) = UPPER(?) AND LOWER(faculty_name) = LOWER(?) LIMIT 1`)
          .get(classroomName, cred.faculty_name) ||
        db
          .prepare(`SELECT * FROM class_schedules WHERE LOWER(faculty_name) = LOWER(?) LIMIT 1`)
          .get(cred.faculty_name);
      const subjectName = sched ? sched.subject_name : 'Scheduled Class';
      const sectionName = sched ? sched.section_name : 'General';
      const logId = nextSequentialId('session_logs', 'LOG-');

      db.prepare(
        `INSERT INTO session_logs (id, date, time_in, time_out, faculty, classroom, subject, section, status, synced)
         VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'ACTIVE', 0)`
      ).run(logId, today, nowTime, cred.faculty_name, classroomName, subjectName, sectionName);

      db.prepare(
        `UPDATE classrooms SET current_status = 'ACTIVE', current_faculty = ?, current_subject = ?, current_section = ?, last_activity = ? WHERE room_name = ?`
      ).run(cred.faculty_name, subjectName, sectionName, nowTime, classroomName);

      logActivity('System', 'SESSION CREATED', 'Session Logs', `New classroom session recorded in ${classroomName} by ${cred.faculty_name}.`);
      lastScanByDeviceCard.set(scanKey, scanTs);
      return respond(200, {
        access: 'ALLOW',
        action: 'TIME_IN',
        logId,
        faculty: cred.faculty_name,
        classroom: classroomName,
        subject: subjectName,
        section: sectionName,
        timeIn: nowTime,
      });
    }

    // Admin Force-End Active Room Session
    if (method === 'POST' && pathname === '/api/sessions/end-room') {
      const { classroom } = await readBody(req);
      const room = String(classroom || '').trim();
      if (!room) return sendJson(res, 400, { error: 'Missing classroom name' });
      const nowTime = formatCurrentTime();
      db.prepare(
        `UPDATE session_logs SET time_out = ?, status = 'COMPLETED', synced = 0, updated_at = datetime('now')
         WHERE UPPER(classroom) = UPPER(?) AND status = 'ACTIVE'`
      ).run(nowTime, room);
      db.prepare(
        `UPDATE classrooms SET current_status = 'AVAILABLE', current_faculty = NULL, current_subject = NULL, current_section = NULL, last_activity = ?
         WHERE UPPER(room_name) = UPPER(?)`
      ).run(nowTime, room);
      logActivity('admin', 'SESSION COMPLETED', 'Live Classroom Status', `Administrator ended active session in ${room}.`);
      return respond(200, { ok: true, classroom: room, timeOut: nowTime });
    }

    // ESP32 Heartbeat Endpoint
    if (method === 'POST' && pathname === '/api/esp32/heartbeat') {
      const { deviceId, rssi, firmware } = await readBody(req);
      const normalizedDevice = String(deviceId || '').trim().toUpperCase();
      const beatTs = Date.now();
      lastHeartbeatByDevice.set(normalizedDevice, beatTs);
      db.prepare(
        `UPDATE iot_devices
         SET network_status = 'CONNECTED', last_comm_seconds = 0, last_seen_at = ?,
             rssi = COALESCE(?, rssi), firmware = COALESCE(?, firmware),
             synced = 0, updated_at = datetime('now')
         WHERE UPPER(device_id) = ?`
      ).run(beatTs, rssi ?? null, firmware ?? null, normalizedDevice);
      db.prepare(
        `UPDATE classrooms SET connection = 'CONNECTED', updated_at = datetime('now') WHERE UPPER(iot_device_id) = ?`
      ).run(normalizedDevice);
      return respond(200, { ok: true, deviceId: normalizedDevice, status: 'CONNECTED' });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[API Error]', err);
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`C.L.A.S.S. Local SQLite Backend running at http://localhost:${PORT} (LAN accessible on 0.0.0.0:${PORT})`);
  console.log(`SQLite database file: ${DB_PATH}`);
  startCloudSyncScheduler();
});
