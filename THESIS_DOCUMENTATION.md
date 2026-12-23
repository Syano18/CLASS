# C.L.A.S.S.: Design and Development of a Centralized Lock and Access Scheduling System for Smart Classroom Management

**System Version:** `v1.0.0`  
**Researchers / Developers:**
1. ARIANNE FAITH BALITAYO MENRIJE
2. JOHN DAVID DELACRUZ DUMAGUING
3. GARIBERT DACPANO COLES II
4. ARLHENE BOLNOSEN TRINIDAD
5. KARYLLE CHARMIE RIVERA CEYNAS

---

## 1. What is C.L.A.S.S.? (System Overview)

**C.L.A.S.S.** (*Centralized Lock and Access Scheduling System*) is a smart classroom system that replaces manual classroom keys and paper attendance logbooks with **RFID cards** and an **online/offline web dashboard**.

Using a small Wi-Fi microchip (**ESP32**) and an **RFID card reader (RC522)** installed at each classroom door, teachers simply tap their RFID ID card to unlock the room and automatically record their **Time In** and **Time Out**.

### Why It Works Even Without Internet (Hybrid Setup)
- **Works Offline on Campus:** The classroom RFID readers talk directly to a **local campus server** over the school's local Wi-Fi. Even if the school loses its internet connection, teachers can still tap in, unlock classrooms, and log their classes without any interruption.
- **Automatic Cloud Sync When Online:** Whenever the campus server has internet, it automatically syncs records **both ways** with a **Cloud Database (Supabase)** every 20 seconds. This keeps a safe online backup and lets administrators monitor or add information even from outside the school.
- **Locked Local Database:** All local records are stored inside a single locked file (`data/class.db.enc`) protected by strong encryption so outsiders cannot open or tamper with it.
- **Automatic Emails:** When an administrator adds a new teacher or resets a password, the system automatically emails them a temporary username and password.

---

## 2. How the System Works (System Architecture)

```mermaid
flowchart LR
    A["Teacher taps RFID Card"] --> B["RFID Reader + ESP32 at Door"]
    B -- "Local School Wi-Fi" --> C["Local Campus Server"]
    C <--> D["Locked Local Database (Encrypted File)"]
    C <-- "Auto Two-Way Sync (When Internet is Available)" --> G["Cloud Database (Online Backup)"]
    C -- "Auto Email (SMTP)" --> E["Teacher's Email (Temp Login)"]
    C <--> F["C.L.A.S.S. Website (Admin & Faculty)"]
```

### Step-by-Step: What Happens When a Teacher Taps Their Card
1. **Card Scan:** The teacher taps their RFID card on the classroom reader. The ESP32 reads the card's unique code and sends it to the local campus server over Wi-Fi.
2. **Safety Checks:** The server checks four things automatically:
   - Is this RFID card registered and **Active**?
   - Is this ESP32 device registered in the system?
   - Did the teacher accidentally tap twice too quickly? *(The system waits 30 seconds before accepting another tap from the same card so an accidental double-tap does not immediately sign them out.)*
   - Is another teacher currently using this room? *(If yes, access is denied so no one can interrupt an ongoing class.)*
3. **Time In (Starting a Class):** If the room is available, the server checks the teacher's class schedule to automatically fill in the **Subject** and **Section**, starts a new **ACTIVE** session log, marks the classroom as **ACTIVE**, and tells the ESP32 to **unlock the door** (green light + 1 beep).
4. **Time Out (Ending a Class):** When the same teacher taps again after class, the server records their **Time Out**, marks the session **COMPLETED**, sets the classroom back to **AVAILABLE**, and gives the confirmation signal.
5. **Denied Tap:** If an unregistered card is tapped, or another teacher taps while the room is occupied, the system blocks entry and the ESP32 flashes the **red light** with **2 beeps**.
6. **Automatic Device Check (Heartbeat):** Every 15 seconds, each ESP32 sends a quick "I'm alive" signal to the server along with its Wi-Fi signal strength. If a device stops responding for 45 seconds, the website automatically marks it **OFFLINE**.
7. **Cloud Sync & Server Reachability:** Every 20 seconds, the local server uploads any new logs to the cloud and downloads any changes made online. It also sends a heartbeat to the cloud—if the local campus server goes offline for more than 60 seconds, the top bar warns the Admin (**`Local Server: Unreachable`**) so they know any new edits will automatically sync once the campus server reconnects.

---

## 3. Hardware Components & Wiring

### Parts Used
| Part | Name / Model | What It Does |
| --- | --- | --- |
| Main Board | **ESP32 DevKit V1** | Mini computer with built-in Wi-Fi that controls the reader, lock, and lights |
| Card Reader | **RFID-RC522 (13.56 MHz)** | Reads the teacher's contactless RFID card |
| Door Lock *(Optional)* | **5V Relay + 12V Solenoid Lock** | Physically unlocks the door for 3 seconds when access is granted |
| Indicators *(Optional)* | **Green LED, Red LED, Buzzer** | Shows green + 1 beep for Allowed, red + 2 beeps for Denied |

### Wiring Guide (Connecting the Parts to the ESP32)
| Component Pin | ESP32 Pin | Reminder |
| --- | --- | --- |
| RFID `3.3V` | `3V3` | Use **3.3V only** (do not connect to 5V or it can damage the reader) |
| RFID `GND` | `GND` | Ground wire |
| RFID `SDA (SS)` | `D5` | Card reader data select |
| RFID `SCK` | `D18` | Clock signal |
| RFID `MOSI` | `D23` | Data out |
| RFID `MISO` | `D19` | Data in |
| RFID `RST` | `D22` | Reset pin (`IRQ` is not used) |
| Relay `IN` | `D26` | Unlocks door for 3 seconds when granted |
| Green LED | `D25` | Lights up on Access Granted |
| Red LED | `D27` | Lights up on Access Denied / Wi-Fi error |
| Buzzer | `D14` | 1 short beep = Granted, 2 beeps = Denied |

**ESP32 Program File:** `esp32/class_rfid_node.ino`

---

## 4. Tools & Technologies Used (In Plain Terms)

| Part of the System | Tool Used | What It Does |
| --- | --- | --- |
| Website Design (Frontend) | **React 19 + TypeScript + Tailwind CSS** | Builds the clean, mobile-friendly dashboard and pages users see in the browser |
| Local Server (Backend) | **Node.js (v24)** | The "brain" running on the campus PC that talks to the ESP32s, database, and website |
| Local Database | **SQLite** (locked with **AES-256-GCM**) | Portable database saved inside one encrypted file (`data/class.db.enc`) |
| Cloud Database | **Supabase (PostgreSQL)** | Online mirror of the database for cloud backup and remote access |
| Automatic Emails | **SMTP (Gmail)** | Sends temporary login accounts and password resets to teachers' emails |

---

## 5. How Data Is Organized (Database Tables)

The system organizes all information into **10 local tables** (plus **1 cloud status table** for checking if the campus server is online):

```mermaid
erDiagram
    FACULTY ||--o{ RFID_CREDENTIALS : "owns"
    CLASSROOMS ||--|| IOT_DEVICES : "uses"
    FACULTY ||--o{ CLASS_SCHEDULES : "assigned to"
    CLASSROOMS ||--o{ CLASS_SCHEDULES : "scheduled in"
    CLASSROOMS ||--o{ SESSION_LOGS : "records"
```

1. **`users`** — Login accounts for Admins, Staff, Faculty, and Viewers (with encrypted passwords).
2. **`faculty`** — List of teachers (ID, full name, department, email, and active/inactive status).
3. **`rfid_credentials`** — Connects each teacher to their unique RFID card number.
4. **`classrooms`** — List of rooms, building names, assigned ESP32 device, and who is currently inside.
5. **`iot_devices`** — List of registered ESP32 devices, their MAC addresses, Wi-Fi signal strength, and last online time.
6. **`subjects`** — List of school subjects (code, title, department).
7. **`sections`** — List of student sections (name, program, year level).
8. **`class_schedules`** — Links a teacher, subject, section, classroom, day, and start/end time.
9. **`session_logs`** — History of every classroom Time In and Time Out (with a marker showing whether it has synced to the cloud).
10. **`system_activity`** — History log of important actions (new accounts, RFID scans, denied taps, edits).
11. **`server_status`** *(Cloud only)* — Tracks whether the local campus server is online and when it last checked in.

---

## 6. Main Features of the Website (System Modules)

### Overview
- **Dashboard:** Shows a quick live summary—how many classes are active right now, today's total sessions, available rooms, registered teachers, connected ESP32 devices, and a live table of ongoing classes that refreshes automatically every 5 seconds.
- **Live Classroom Status:** Displays every classroom as a live card showing if it is **ACTIVE** or **AVAILABLE**, who is teaching, what subject/section is inside, and whether the door's ESP32 is connected. Admins/Staff can also manually **End Session** if a teacher forgets to tap out.

### Monitoring
- **Session Logs:** Shows the full history of classroom attendance. Users can search, filter by status, click **View** to see full session details, **Export CSV** (for Excel), or click **Print** to print a clean official KSU report.

### Management
- **Faculty:** Add, edit, or search teachers. Adding a teacher **automatically creates their Faculty portal account** and emails them a temporary username and password.
- **RFID Credentials:** Register RFID cards to teachers, hide/show card numbers for privacy, and activate or deactivate lost cards with a confirmation popup.
- **Classrooms:** Register rooms and link them to an existing ESP32 device from the IoT Devices list. Room occupancy and connection status update automatically from hardware.
- **Subjects & Sections:** Add, edit, and search subjects and student sections across all university departments.
- **Class Schedules:** Manage class schedules with Start Time and End Time pickers. *(Faculty accounts can view schedules but cannot edit them.)*

### System
- **IoT Devices:** Register ESP32 door units by MAC address, check if each unit is **CONNECTED** or **OFFLINE**, and view Wi-Fi signal strength (`Excellent`, `Good`, `Fair`).
- **Reports:** Filter session logs by Date Range, Faculty, Classroom, or Status, then **Export CSV** or **Print**. The printed copy automatically removes website menus and shows a clean **Kalinga State University — C.L.A.S.S.** letterhead, page numbers (`Page X of Y`), and *Prepared by / Noted by* signature lines.
- **System Activity & Notification Bell:** Records all system events and updates the top-bar notification bell (the unread badge clears automatically once opened).
- **Users:** Create portal accounts (temporary credentials are emailed automatically) and let **Administrators** reset forgotten passwords.
- **Database Viewer (Hidden Standalone URL `/database`):** Removed from the regular sidebar for extra security. Accessible only by manually typing `/database` in the browser and entering the separate **Database Vault Password** (`DB_VIEWER_PASSWORD`), with a **Lock Vault** button to re-lock it anytime.
- **Top-Bar Server & Cloud Status:** Shows Administrators whether the local campus server is **Reachable**, **Unreachable**, or in **Local Mode**, how many records are waiting to sync, and includes a **Sync Now** button.

---

## 7. How the System Protects Data (Security Features)

1. **Different Access Levels (Role-Based Access):**
   - **Administrator:** Full control over all pages, including Users, Password Resets, and Database Viewer.
   - **Department Staff:** Can manage schedules, rooms, and sessions.
   - **Faculty:** Can **only** see the **Dashboard**, **Live Classroom Status**, and read-only **Class Schedules**.
   - **Viewer:** Read-only viewing access.
2. **Passwords Are Never Stored in Plain Text:** Every password is scrambled using a strong one-way encryption method (`scrypt`) with a unique random key per user.
3. **Locked Local Database File:** Even if someone copies the database file (`data/class.db.enc`) onto a flash drive, they cannot read it because it is encrypted with **AES-256-GCM** and requires the server's secret key.
4. **Forced Password Change on First Login:** When a new teacher or user logs in with their emailed temporary credentials, the system requires them to immediately choose their own permanent username and strong password (at least 8 characters) before entering the portal.
5. **Cloud Database Protection (Row Level Security):** All 11 tables in the cloud database are locked down so outsiders cannot access them directly—only the authorized C.L.A.S.S. server can read or write data.
6. **Physical Door Safeguards:**
   - **Occupied-Room Protection:** Blocks another teacher's card if a class is already active inside.
   - **Anti-Double-Tap Cooldown (30 seconds):** Prevents accidental double-taps from immediately signing the teacher out.

---

## 8. Quick Setup Guide

1. **Install project packages:**
   ```powershell
   npm install
   ```
2. **Configure the `.env` settings file:**
   - `DB_ENCRYPTION_KEY` — Secret password that locks/unlocks the local database file.
   - `DB_VIEWER_PASSWORD` — Password required to open the standalone `/database` inspector page.
   - `PORT` — Local server port (`3001`).
   - `SCAN_COOLDOWN_SECONDS` — Anti-double-tap wait time (`30` seconds).
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Email account settings for sending temporary logins.
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — Cloud database link and secret key *(leave blank to run offline/local only)*.
   - `SERVER_NODE_ID` — Name of the campus server (e.g., `CEIT-LOCAL-01`).
3. **Set up Cloud Tables *(Optional — for online sync)*:**
   - Copy and run `supabase/schema.sql` in the cloud SQL Editor to create all 11 locked tables.
4. **Run the system:**
   ```powershell
   npm run dev
   ```
   - Open the website at `http://localhost:5173` (Default Admin login: `admin` / `admin`).
5. **Upload Code to ESP32 (`esp32/class_rfid_node.ino`):**
   - Open in Arduino IDE, set your Wi-Fi name/password, the campus PC's local IP address, and the `DEVICE_ID`, then upload to the ESP32 board.

---

## 9. Quick Thesis Defense Q&A (Easy Answers for Presenters)

- **Q: What happens if the school loses internet?**  
  **A:** The classrooms keep working normally. The ESP32 door readers connect to our local campus server over local Wi-Fi, so teachers can still tap in and unlock rooms. All logs are saved locally and automatically upload to the cloud once the internet comes back.

- **Q: What if someone steals the local database file from the computer?**  
  **A:** They won't be able to read it. The file (`data/class.db.enc`) is automatically encrypted using AES-256-GCM and can only be unlocked by our server using the secret key.

- **Q: What if another teacher taps their RFID card while a class is still ongoing?**  
  **A:** The system checks if the room is currently occupied. If another teacher is already inside, access is denied (red light and two beeps) so classes cannot be interrupted.

- **Q: What if a teacher accidentally taps their card twice when entering?**  
  **A:** We built a 30-second anti-double-tap cooldown. If the same card is tapped again within 30 seconds, the system ignores the duplicate tap so the teacher isn't accidentally timed out.

- **Q: How do teachers get their website accounts?**  
  **A:** As soon as the Admin registers a teacher in the Faculty page, the system automatically creates their Faculty account and emails them a temporary username and password. On their first login, they are required to set their own permanent username and password.

- **Q: Can an Admin add or check records from outside the school?**  
  **A:** Yes. Because the system syncs two-way with the cloud database, Admins can view synced records or add new data remotely. If the campus server happens to be offline, the top bar clearly shows **`Local Server: Unreachable`** and automatically syncs the updates once the campus server reconnects.
