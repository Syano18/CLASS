-- =============================================================================
-- C.L.A.S.S. (Centralized Lock and Access Scheduling System)
-- Supabase (PostgreSQL) Cloud Schema
--
-- Instructions:
--   1. Open your Supabase project -> SQL Editor -> New Query
--   2. Paste this entire file and click "Run"
--   3. Copy your Project URL and Service Role Key into .env:
--        SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
--        SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Administrator', 'Department Staff', 'Faculty', 'Viewer')),
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faculty (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rfid_credentials (
  id TEXT PRIMARY KEY,
  faculty_id TEXT NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  faculty_name TEXT NOT NULL,
  card_uid TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
  registered_date TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY,
  room_name TEXT NOT NULL UNIQUE,
  building TEXT NOT NULL,
  room_number TEXT NOT NULL,
  classroom_type TEXT NOT NULL,
  iot_device_id TEXT NOT NULL,
  connection TEXT NOT NULL CHECK (connection IN ('CONNECTED', 'OFFLINE', 'WARNING')) DEFAULT 'OFFLINE',
  current_status TEXT NOT NULL CHECK (current_status IN ('ACTIVE', 'AVAILABLE', 'SCHEDULED')) DEFAULT 'AVAILABLE',
  current_faculty TEXT,
  current_subject TEXT,
  current_section TEXT,
  last_activity TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  program TEXT NOT NULL,
  year_level TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')) DEFAULT 'ACTIVE',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS class_schedules (
  id TEXT PRIMARY KEY,
  faculty_name TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  section_name TEXT NOT NULL,
  classroom TEXT NOT NULL,
  day TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS iot_devices (
  device_id TEXT PRIMARY KEY,
  mac_address TEXT NOT NULL,
  classroom TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'ESP32 + RFID Reader',
  network_status TEXT NOT NULL CHECK (network_status IN ('CONNECTED', 'OFFLINE', 'WARNING')) DEFAULT 'OFFLINE',
  last_comm_seconds INTEGER NOT NULL DEFAULT 0,
  last_seen_at BIGINT,
  firmware TEXT NOT NULL DEFAULT 'v2.4.1',
  rssi INTEGER NOT NULL DEFAULT -55,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'COMPLETED', 'SCHEDULED')) DEFAULT 'ACTIVE',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_activity (
  id TEXT PRIMARY KEY,
  date_time TEXT NOT NULL,
  "user" TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS server_status (
  server_id TEXT PRIMARY KEY,
  online BOOLEAN NOT NULL DEFAULT TRUE,
  unsynced_count INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- Lock down all tables with Row Level Security (removes the UNRESTRICTED badge).
-- Public/anon API requests are blocked by default, while the C.L.A.S.S. backend
-- (using SUPABASE_SERVICE_ROLE_KEY / Secret key) continues to sync normally.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfid_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iot_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_status ENABLE ROW LEVEL SECURITY;
