import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

// Load .env without external dependencies
function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'class.db.enc');

const VAULT_MAGIC = Buffer.from('CLDB1', 'ascii'); // 5-byte format header
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;

const DB_PASSPHRASE = process.env.DB_ENCRYPTION_KEY;
if (!DB_PASSPHRASE || DB_PASSPHRASE.length < 8) {
  throw new Error(
    'DB_ENCRYPTION_KEY must be set in .env (at least 8 characters) to unlock the encrypted SQLite database.'
  );
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function encryptBuffer(plainBuf, passphrase) {
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = crypto.scryptSync(passphrase, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([VAULT_MAGIC, salt, iv, authTag, encrypted]);
}

function decryptBuffer(vaultBuf, passphrase) {
  const headerLen = VAULT_MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;
  if (vaultBuf.length < headerLen) {
    throw new Error('Encrypted database file is corrupted or truncated.');
  }
  const magic = vaultBuf.subarray(0, VAULT_MAGIC.length);
  if (!magic.equals(VAULT_MAGIC)) {
    throw new Error('Invalid encrypted database format.');
  }
  let offset = VAULT_MAGIC.length;
  const salt = vaultBuf.subarray(offset, offset + SALT_LEN);
  offset += SALT_LEN;
  const iv = vaultBuf.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const authTag = vaultBuf.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const ciphertext = vaultBuf.subarray(offset);

  const key = crypto.scryptSync(passphrase, salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new Error('Failed to unlock database: invalid DB_ENCRYPTION_KEY or tampered file.');
  }
}

export const db = new DatabaseSync(':memory:');

// Unlock encrypted vault if it exists
if (fs.existsSync(DB_PATH)) {
  const vaultBytes = fs.readFileSync(DB_PATH);
  const sqliteBytes = decryptBuffer(vaultBytes, DB_PASSPHRASE);
  db.deserialize(sqliteBytes);
}

db.exec(`PRAGMA foreign_keys = ON;`);

export function saveDatabase() {
  const sqliteBytes = Buffer.from(db.serialize());
  const encryptedBytes = encryptBuffer(sqliteBytes, DB_PASSPHRASE);
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, encryptedBytes);
  fs.renameSync(tmpPath, DB_PATH);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// Create all tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('Administrator', 'Department Staff', 'Faculty', 'Viewer')),
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
    must_change_password INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS faculty (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    email TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rfid_credentials (
    id TEXT PRIMARY KEY,
    faculty_id TEXT NOT NULL,
    faculty_name TEXT NOT NULL,
    card_uid TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
    registered_date TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS classrooms (
    id TEXT PRIMARY KEY,
    room_name TEXT NOT NULL UNIQUE,
    building TEXT NOT NULL,
    room_number TEXT NOT NULL,
    classroom_type TEXT NOT NULL,
    iot_device_id TEXT NOT NULL,
    connection TEXT NOT NULL CHECK(connection IN ('CONNECTED', 'OFFLINE', 'WARNING')) DEFAULT 'CONNECTED',
    current_status TEXT NOT NULL CHECK(current_status IN ('ACTIVE', 'AVAILABLE', 'SCHEDULED')) DEFAULT 'AVAILABLE',
    current_faculty TEXT,
    current_subject TEXT,
    current_section TEXT,
    last_activity TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    program TEXT NOT NULL,
    year_level TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS class_schedules (
    id TEXT PRIMARY KEY,
    faculty_name TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    section_name TEXT NOT NULL,
    classroom TEXT NOT NULL,
    day TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS iot_devices (
    device_id TEXT PRIMARY KEY,
    mac_address TEXT NOT NULL,
    classroom TEXT NOT NULL,
    device_type TEXT NOT NULL DEFAULT 'ESP32 + RFID Reader',
    network_status TEXT NOT NULL CHECK(network_status IN ('CONNECTED', 'OFFLINE', 'WARNING')) DEFAULT 'CONNECTED',
    last_comm_seconds INTEGER NOT NULL DEFAULT 0,
    last_seen_at INTEGER,
    firmware TEXT NOT NULL DEFAULT 'v2.4.1',
    rssi INTEGER NOT NULL DEFAULT -55,
    synced INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS session_logs (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    time_in TEXT NOT NULL,
    time_out TEXT,
    faculty TEXT NOT NULL,
    classroom TEXT NOT NULL,
    subject TEXT NOT NULL,
    section TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'COMPLETED', 'SCHEDULED')) DEFAULT 'ACTIVE',
    synced INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS system_activity (
    id TEXT PRIMARY KEY,
    date_time TEXT NOT NULL,
    user TEXT NOT NULL,
    action TEXT NOT NULL,
    module TEXT NOT NULL,
    description TEXT NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount > 0) return false;

  // Keep only the default Administrator account so you can log in on a clean slate
  const now = new Date();
  const today = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}/${now.getFullYear()}`;
  db.prepare(
    `INSERT INTO users (id, full_name, username, email, password_hash, role, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'USR-001',
    'System Administrator',
    'admin',
    'admin@ksu.edu.ph',
    hashPassword('admin'),
    'Administrator',
    'ACTIVE',
    today
  );

  return true;
}

// Ensure must_change_password and last_seen_at columns exist on migrated vaults
const userColumns = db.prepare(`PRAGMA table_info("users")`).all().map((c) => c.name);
const deviceColumns = db.prepare(`PRAGMA table_info("iot_devices")`).all().map((c) => c.name);
let migratedSchema = false;
if (!userColumns.includes('must_change_password')) {
  db.exec(`ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0`);
  migratedSchema = true;
}
if (!deviceColumns.includes('last_seen_at')) {
  db.exec(`ALTER TABLE iot_devices ADD COLUMN last_seen_at INTEGER`);
  migratedSchema = true;
}

const seeded = seedIfEmpty();
if (seeded || migratedSchema || !fs.existsSync(DB_PATH)) {
  saveDatabase();
}
