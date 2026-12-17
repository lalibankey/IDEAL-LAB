"""
Smart Medical Waste Segregation and Management System
Backend Server, Role-Based Authentication & SQLite Database API
Zero-dependency Python 3.13+
"""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from pathlib import Path
import sqlite3
import json
import mimetypes
import re
import datetime
import os
import threading
import hashlib
import secrets
import hmac
import ssl
import subprocess
import shutil

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = BASE_DIR / "data"
CERTS_DIR = BASE_DIR / "certs"
DB_PATH = DATA_DIR / "biomed_waste.db"

WASTE_CATEGORIES = {
    "Yellow",
    "Red",
    "White (Translucent)",
    "Blue",
}

WASTE_STATUSES = [
    "Awaiting Collection",
    "Collection Assigned",
    "Picked Up",
    "In Transit",
    "Received at Treatment Facility",
    "Treatment Completed",
]

VALID_ROLES = {"admin", "staff", "hospital"}

DB_LOCK = threading.Lock()


def iso_now():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def hash_password(password: str, salt: str = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt, digest_hex = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(dk.hex(), digest_hex)
    except Exception:
        return False


def get_db():
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _ensure_column(conn, table: str, column: str, ddl: str):
    cols = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {ddl}")


def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with DB_LOCK:
        conn = get_db()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS hospitals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    hospital_id TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    address TEXT NOT NULL,
                    city TEXT NOT NULL,
                    state TEXT NOT NULL,
                    contact_person TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    email TEXT NOT NULL,
                    registration_number TEXT UNIQUE NOT NULL,
                    lat REAL NOT NULL DEFAULT 22.5,
                    lng REAL NOT NULL DEFAULT 78.5,
                    approval_status TEXT NOT NULL DEFAULT 'Approved',
                    password_hash TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS collection_staff (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    staff_id TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    phone TEXT NOT NULL,
                    license_no TEXT NOT NULL,
                    assigned_vehicle_id TEXT DEFAULT NULL,
                    status TEXT NOT NULL DEFAULT 'Active',
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS admins (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    admin_id TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    role_title TEXT NOT NULL DEFAULT 'System Administrator',
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    role TEXT NOT NULL,
                    actor_id TEXT NOT NULL,
                    actor_name TEXT NOT NULL,
                    email TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS vehicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    vehicle_id TEXT UNIQUE NOT NULL,
                    registration_no TEXT NOT NULL,
                    driver_name TEXT NOT NULL,
                    driver_phone TEXT NOT NULL,
                    driver_license TEXT NOT NULL,
                    capacity_kg INTEGER NOT NULL DEFAULT 500,
                    status TEXT NOT NULL DEFAULT 'Available',
                    current_lat REAL NOT NULL DEFAULT 28.6139,
                    current_lng REAL NOT NULL DEFAULT 77.2090,
                    assigned_staff_id TEXT DEFAULT NULL,
                    schedule_note TEXT DEFAULT '08:00 AM - 06:00 PM Daily'
                );

                CREATE TABLE IF NOT EXISTS treatment_facilities (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    facility_id TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    address TEXT NOT NULL,
                    city TEXT NOT NULL,
                    state TEXT NOT NULL,
                    contact_person TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    authorization_no TEXT UNIQUE NOT NULL,
                    lat REAL NOT NULL DEFAULT 28.6542,
                    lng REAL NOT NULL DEFAULT 77.0688,
                    status TEXT NOT NULL DEFAULT 'Operational',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS waste_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    record_id TEXT UNIQUE NOT NULL,
                    hospital_id TEXT NOT NULL,
                    hospital_name TEXT NOT NULL,
                    waste_category TEXT NOT NULL,
                    quantity_kg REAL NOT NULL,
                    generation_date TEXT NOT NULL,
                    notes TEXT DEFAULT '',
                    created_by TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS collection_requests (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    request_id TEXT UNIQUE NOT NULL,
                    hospital_id TEXT NOT NULL,
                    hospital_name TEXT NOT NULL,
                    waste_category TEXT NOT NULL,
                    quantity_kg REAL NOT NULL,
                    pickup_address TEXT NOT NULL,
                    preferred_date TEXT NOT NULL,
                    contact_person TEXT NOT NULL,
                    instructions TEXT DEFAULT '',
                    approval_status TEXT NOT NULL DEFAULT 'Approved',
                    status TEXT NOT NULL DEFAULT 'Awaiting Collection',
                    vehicle_id TEXT DEFAULT NULL,
                    staff_id TEXT DEFAULT NULL,
                    staff_accepted INTEGER NOT NULL DEFAULT 0,
                    facility_id TEXT DEFAULT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS waste_tracking (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tracking_id TEXT UNIQUE NOT NULL,
                    request_id TEXT UNIQUE NOT NULL,
                    hospital_id TEXT NOT NULL,
                    hospital_name TEXT NOT NULL,
                    waste_category TEXT NOT NULL,
                    quantity_kg REAL NOT NULL,
                    collection_date TEXT NOT NULL,
                    vehicle_id TEXT DEFAULT NULL,
                    staff_id TEXT DEFAULT NULL,
                    driver_name TEXT DEFAULT NULL,
                    driver_phone TEXT DEFAULT NULL,
                    driver_license TEXT DEFAULT NULL,
                    facility_id TEXT DEFAULT NULL,
                    facility_name TEXT NOT NULL,
                    origin_lat REAL NOT NULL,
                    origin_lng REAL NOT NULL,
                    current_lat REAL NOT NULL,
                    current_lng REAL NOT NULL,
                    dest_lat REAL NOT NULL,
                    dest_lng REAL NOT NULL,
                    location_label TEXT NOT NULL,
                    gps_source TEXT NOT NULL DEFAULT 'Telemetry Service',
                    status TEXT NOT NULL,
                    timeline_json TEXT NOT NULL,
                    delivery_proof_name TEXT DEFAULT NULL,
                    delivery_proof_data TEXT DEFAULT NULL,
                    delivery_notes TEXT DEFAULT NULL,
                    completed_by TEXT DEFAULT NULL,
                    completed_at TEXT DEFAULT NULL,
                    gps_accuracy_m REAL DEFAULT NULL,
                    gps_speed_mps REAL DEFAULT NULL,
                    gps_heading REAL DEFAULT NULL,
                    gps_updated_at TEXT DEFAULT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS gps_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    staff_id TEXT NOT NULL,
                    vehicle_id TEXT DEFAULT NULL,
                    request_id TEXT DEFAULT NULL,
                    lat REAL NOT NULL,
                    lng REAL NOT NULL,
                    accuracy_m REAL DEFAULT NULL,
                    speed_mps REAL DEFAULT NULL,
                    heading REAL DEFAULT NULL,
                    location_label TEXT NOT NULL,
                    gps_source TEXT NOT NULL DEFAULT 'HTML5 Geolocation API',
                    recorded_at TEXT NOT NULL
                );
                """
            )

            # Safe migrations if upgrading an existing DB file
            _ensure_column(conn, "hospitals", "approval_status", "approval_status TEXT NOT NULL DEFAULT 'Approved'")
            _ensure_column(conn, "hospitals", "password_hash", "password_hash TEXT NOT NULL DEFAULT ''")
            _ensure_column(conn, "vehicles", "assigned_staff_id", "assigned_staff_id TEXT DEFAULT NULL")
            _ensure_column(conn, "vehicles", "schedule_note", "schedule_note TEXT DEFAULT '08:00 AM - 06:00 PM Daily'")
            _ensure_column(conn, "vehicles", "gps_accuracy_m", "gps_accuracy_m REAL DEFAULT NULL")
            _ensure_column(conn, "vehicles", "gps_updated_at", "gps_updated_at TEXT DEFAULT NULL")
            _ensure_column(conn, "collection_requests", "approval_status", "approval_status TEXT NOT NULL DEFAULT 'Approved'")
            _ensure_column(conn, "collection_requests", "staff_id", "staff_id TEXT DEFAULT NULL")
            _ensure_column(conn, "collection_requests", "staff_accepted", "staff_accepted INTEGER NOT NULL DEFAULT 0")
            _ensure_column(conn, "collection_requests", "facility_id", "facility_id TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "staff_id", "staff_id TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "facility_id", "facility_id TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "gps_source", "gps_source TEXT NOT NULL DEFAULT 'Telemetry Service'")
            _ensure_column(conn, "waste_tracking", "delivery_proof_name", "delivery_proof_name TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "delivery_proof_data", "delivery_proof_data TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "delivery_notes", "delivery_notes TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "completed_by", "completed_by TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "completed_at", "completed_at TEXT DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "gps_accuracy_m", "gps_accuracy_m REAL DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "gps_speed_mps", "gps_speed_mps REAL DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "gps_heading", "gps_heading REAL DEFAULT NULL")
            _ensure_column(conn, "waste_tracking", "gps_updated_at", "gps_updated_at TEXT DEFAULT NULL")

            conn.commit()
            seed_if_needed(conn)
        finally:
            conn.close()


def city_coords(city: str, state: str):
    lookup = {
        "new delhi": (28.5672, 77.2100),
        "delhi": (28.6139, 77.2090),
        "gurugram": (28.4595, 77.0266),
        "noida": (28.5355, 77.3910),
        "mumbai": (19.0022, 72.8415),
        "pune": (18.5204, 73.8567),
        "bengaluru": (12.9592, 77.6480),
        "bangalore": (12.9592, 77.6480),
        "chennai": (13.0631, 80.2518),
        "hyderabad": (17.4156, 78.4347),
        "kolkata": (22.5726, 88.3639),
        "ahmedabad": (23.0225, 72.5714),
        "jaipur": (26.9124, 75.7873),
        "lucknow": (26.8467, 80.9462),
        "chandigarh": (30.7333, 76.7794),
        "kochi": (9.9312, 76.2673),
        "bhopal": (23.2599, 77.4126),
        "patna": (25.5941, 85.1376),
    }
    key = (city or "").strip().lower()
    if key in lookup:
        return lookup[key]
    state_lookup = {
        "delhi": (28.6139, 77.2090),
        "maharashtra": (19.0760, 72.8777),
        "karnataka": (12.9716, 77.5946),
        "tamil nadu": (13.0827, 80.2707),
        "telangana": (17.3850, 78.4867),
        "west bengal": (22.5726, 88.3639),
        "gujarat": (23.0225, 72.5714),
        "rajasthan": (26.9124, 75.7873),
        "uttar pradesh": (26.8467, 80.9462),
        "haryana": (28.4595, 77.0266),
        "kerala": (10.1632, 76.6413),
    }
    return state_lookup.get((state or "").strip().lower(), (21.1458, 79.0882))


def nearest_facility(conn, lat: float, lng: float):
    facilities = [dict(r) for r in conn.execute("SELECT * FROM treatment_facilities").fetchall()]
    if not facilities:
        return {
            "facility_id": "CBWTF-DEL-01",
            "name": "SMS Water Grace BMW Plant, Nilothi",
            "lat": 28.6542,
            "lng": 77.0688,
        }
    best = facilities[0]
    best_dist = float("inf")
    for f in facilities:
        d = (f["lat"] - lat) ** 2 + (f["lng"] - lng) ** 2
        if d < best_dist:
            best_dist = d
            best = f
    return best


def seed_if_needed(conn):
    now = iso_now()

    if conn.execute("SELECT COUNT(*) FROM treatment_facilities").fetchone()[0] == 0:
        facilities = [
            ("CBWTF-DEL-01", "SMS Water Grace BMW Plant, Nilothi", "Nilothi Industrial Area", "New Delhi", "Delhi", "Ramesh Verma", "+91-9811002211", "CPCB/DL/CBWTF/01", 28.6542, 77.0688, "Operational", now),
            ("CBWTF-MUM-02", "SMS Envoclean BMW Facility, Deonar", "Deonar Dumping Ground Rd", "Mumbai", "Maharashtra", "Prakash Joshi", "+91-9820113344", "MPCB/MH/CBWTF/02", 19.0558, 72.9218, "Operational", now),
            ("CBWTF-BLR-03", "Maridi Bio Industries CBWTF, Doddaballapura", "KIADB Industrial Estate", "Bengaluru", "Karnataka", "Srinivas Murthy", "+91-9900445566", "KSPCB/KA/CBWTF/03", 13.2927, 77.5389, "Operational", now),
            ("CBWTF-CHE-04", "GJ Multiclave India CBWTF, Thenmelpakkam", "Chengalpattu Corridor", "Chennai", "Tamil Nadu", "Senthil Nathan", "+91-9840778899", "TNPCB/TN/CBWTF/04", 12.7165, 79.9693, "Operational", now),
            ("CBWTF-HYD-05", "GJ Multiclave Bio-Waste Plant, Edulabad", "Ghatkesar Mandal", "Hyderabad", "Telangana", "Anil Kumar", "+91-9849223344", "TSPCB/TS/CBWTF/05", 17.4342, 78.6985, "Operational", now),
        ]
        conn.executemany(
            """
            INSERT INTO treatment_facilities (
                facility_id, name, address, city, state, contact_person, phone,
                authorization_no, lat, lng, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            facilities,
        )

    if conn.execute("SELECT COUNT(*) FROM hospitals").fetchone()[0] == 0:
        hospitals = [
            ("HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Sri Aurobindo Marg, Ansari Nagar", "New Delhi", "Delhi", "Dr. Arvind Malhotra", "+91-9811245780", "bmw.nodal@aiimsdelhi.edu.in", "BMW/DL/2026/1001", 28.5672, 77.2100, "Approved", hash_password("Hospital@123"), "2026-11-10 09:30:00"),
            ("HSP-2026-0002", "Apollo Specialty Hospitals", "21 Greams Lane, Off Greams Road", "Chennai", "Tamil Nadu", "Meenakshi Sundaram", "+91-9840192837", "compliance@apollochennai.org", "BMW/TN/2026/2044", 13.0631, 80.2518, "Approved", hash_password("Hospital@123"), "2026-11-14 11:15:00"),
            ("HSP-2026-0003", "Tata Memorial Hospital", "Dr. E Borges Road, Parel", "Mumbai", "Maharashtra", "Dr. Sneha Kulkarni", "+91-9820456123", "infectioncontrol@tmc.gov.in", "BMW/MH/2026/3189", 19.0022, 72.8415, "Approved", hash_password("Hospital@123"), "2026-11-19 14:20:00"),
            ("HSP-2026-0004", "Manipal Hospital Old Airport Road", "98 HAL Old Airport Road", "Bengaluru", "Karnataka", "Raghavendra Rao", "+91-9900112233", "ehs.blr@manipalhospitals.com", "BMW/KA/2026/4410", 12.9592, 77.6480, "Approved", hash_password("Hospital@123"), "2026-11-25 10:05:00"),
            ("HSP-2026-0005", "Yashoda Hospitals Somajiguda", "Raj Bhavan Road, Matha Nagar", "Hyderabad", "Telangana", "Dr. Kavitha Reddy", "+91-9849076543", "biomed@yashodahospitals.com", "BMW/TS/2026/5592", 17.4239, 78.4584, "Approved", hash_password("Hospital@123"), "2026-12-01 16:40:00"),
        ]
        conn.executemany(
            """
            INSERT INTO hospitals (
                hospital_id, name, address, city, state, contact_person,
                phone, email, registration_number, lat, lng, approval_status, password_hash, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            hospitals,
        )
    else:
        # Ensure existing rows have a valid password hash for demo login
        default_hash = hash_password("Hospital@123")
        conn.execute("UPDATE hospitals SET password_hash = ? WHERE password_hash = '' OR password_hash IS NULL", (default_hash,))

    if conn.execute("SELECT COUNT(*) FROM collection_staff").fetchone()[0] == 0:
        staff_seed = [
            ("STF-2026-0001", "Rajesh Kumar", "rajesh.staff@biowaste.in", "+91-9810432198", "DL-042018004192", "VH-101", "Active", hash_password("Staff@123"), now),
            ("STF-2026-0002", "Suresh Patil", "suresh.staff@biowaste.in", "+91-9821765432", "MH-022017008931", "VH-102", "Active", hash_password("Staff@123"), now),
            ("STF-2026-0003", "Karthik Murugan", "karthik.staff@biowaste.in", "+91-9841029384", "TN-092016007710", "VH-104", "Active", hash_password("Staff@123"), now),
        ]
        conn.executemany(
            """
            INSERT INTO collection_staff (
                staff_id, name, email, phone, license_no, assigned_vehicle_id, status, password_hash, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            staff_seed,
        )

    if conn.execute("SELECT COUNT(*) FROM admins").fetchone()[0] == 0:
        conn.execute(
            """
            INSERT INTO admins (admin_id, name, email, role_title, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            ("ADM-2026-0001", "Dr. Vikramaditya Sen", "admin@biowaste.gov.in", "Chief BMW Compliance Officer", hash_password("Admin@123"), now),
        )

    if conn.execute("SELECT COUNT(*) FROM vehicles").fetchone()[0] == 0:
        vehicles = [
            ("VH-101", "DL-01-BM-4821", "Rajesh Kumar", "+91-9810432198", "DL-042018004192", 600, "On Route", 28.6102, 77.1394, "STF-2026-0001", "07:00 AM - 04:00 PM | South Delhi Corridor"),
            ("VH-102", "MH-02-BM-7734", "Suresh Patil", "+91-9821765432", "MH-022017008931", 750, "On Route", 19.0290, 72.8816, "STF-2026-0002", "06:30 AM - 03:30 PM | Central Mumbai Zone"),
            ("VH-103", "KA-01-BM-3390", "Mahesh Gowda", "+91-9901876512", "KA-012019002341", 500, "Available", 12.9592, 77.6480, None, "08:00 AM - 05:00 PM | East Bengaluru"),
            ("VH-104", "TN-09-BM-9104", "Karthik Murugan", "+91-9841029384", "TN-092016007710", 650, "On Route", 12.8898, 80.1105, "STF-2026-0003", "08:30 AM - 05:30 PM | Central Chennai"),
            ("VH-105", "TS-09-BM-6205", "Venkatesh Naik", "+91-9848123987", "TS-092020001129", 550, "Available", 17.4239, 78.4584, None, "09:00 AM - 06:00 PM | Hyderabad Metro"),
        ]
        conn.executemany(
            """
            INSERT INTO vehicles (
                vehicle_id, registration_no, driver_name, driver_phone,
                driver_license, capacity_kg, status, current_lat, current_lng,
                assigned_staff_id, schedule_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            vehicles,
        )

    if conn.execute("SELECT COUNT(*) FROM waste_records").fetchone()[0] == 0:
        records = [
            ("WR-2026-0001", "HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Yellow", 142.5, "2026-12-17", "Trauma Centre pathology & soiled dressings", "HSP-2026-0001", "2026-12-17 07:00:00"),
            ("WR-2026-0002", "HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Red", 114.0, "2026-12-17", "OPD dialysis catheters & IV sets", "HSP-2026-0001", "2026-12-17 12:15:00"),
            ("WR-2026-0003", "HSP-2026-0003", "Tata Memorial Hospital", "Red", 96.0, "2026-12-17", "Oncology ward disposable tubings", "HSP-2026-0003", "2026-12-17 06:20:00"),
            ("WR-2026-0004", "HSP-2026-0002", "Apollo Specialty Hospitals", "White (Translucent)", 34.2, "2026-12-17", "Sealed puncture-proof sharps containers", "HSP-2026-0002", "2026-12-17 08:30:00"),
            ("WR-2026-0005", "HSP-2026-0004", "Manipal Hospital Old Airport Road", "Blue", 58.8, "2026-12-16", "Broken vials & metallic orthopedic implants", "HSP-2026-0004", "2026-12-16 07:45:00"),
        ]
        conn.executemany(
            """
            INSERT INTO waste_records (
                record_id, hospital_id, hospital_name, waste_category, quantity_kg,
                generation_date, notes, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            records,
        )

    if conn.execute("SELECT COUNT(*) FROM collection_requests").fetchone()[0] == 0:
        requests_seed = [
            ("REQ-2026-1001", "HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Yellow", 142.5, "Bio-Waste Bay 2, Trauma Centre, Ansari Nagar, New Delhi", "2026-12-17", "Dr. Arvind Malhotra", "Double-bagged anatomical & pathology swabs; barcode verified.", "Approved", "In Transit", "VH-101", "STF-2026-0001", 1, "CBWTF-DEL-01", "2026-12-17 07:15:00", "2026-12-17 11:45:00"),
            ("REQ-2026-1002", "HSP-2026-0003", "Tata Memorial Hospital", "Red", 96.0, "Basement Service Gate B, Dr. E Borges Rd, Parel, Mumbai", "2026-12-17", "Dr. Sneha Kulkarni", "Autoclaved IV sets, tubings & non-sharp disposable plastics.", "Approved", "Received at Treatment Facility", "VH-102", "STF-2026-0002", 1, "CBWTF-MUM-02", "2026-12-17 06:30:00", "2026-12-17 13:10:00"),
            ("REQ-2026-1003", "HSP-2026-0002", "Apollo Specialty Hospitals", "White (Translucent)", 34.2, "Emergency Wing Rear Dock, Greams Lane, Chennai", "2026-12-17", "Meenakshi Sundaram", "28 sealed puncture-proof sharps boxes (needles & scalpels).", "Approved", "Picked Up", "VH-104", "STF-2026-0003", 1, "CBWTF-CHE-04", "2026-12-17 08:45:00", "2026-12-17 12:20:00"),
            ("REQ-2026-1004", "HSP-2026-0004", "Manipal Hospital Old Airport Road", "Blue", 58.8, "Central Sterile Dock 1, HAL Old Airport Rd, Bengaluru", "2026-12-16", "Raghavendra Rao", "Discarded glass vials & metallic implants in blue-marked boxes.", "Approved", "Treatment Completed", "VH-103", "STF-2026-0001", 1, "CBWTF-BLR-03", "2026-12-16 08:00:00", "2026-12-16 17:40:00"),
            ("REQ-2026-1005", "HSP-2026-0005", "Yashoda Hospitals Somajiguda", "Yellow", 78.0, "North Block Utility Bay, Raj Bhavan Road, Hyderabad", "2026-12-18", "Dr. Kavitha Reddy", "Requires refrigerated containment van before 10:00 AM.", "Pending", "Awaiting Collection", None, None, 0, "CBWTF-HYD-05", "2026-12-17 14:10:00", "2026-12-17 14:10:00"),
            ("REQ-2026-1006", "HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Red", 114.0, "OPD Block Rear Collection Point, New Delhi", "2026-12-17", "Dr. Arvind Malhotra", "Dialysis catheters & saline bottles; segregated per BMW 2016.", "Approved", "Collection Assigned", "VH-101", "STF-2026-0001", 0, "CBWTF-DEL-01", "2026-12-17 12:30:00", "2026-12-17 14:55:00"),
        ]
        conn.executemany(
            """
            INSERT INTO collection_requests (
                request_id, hospital_id, hospital_name, waste_category, quantity_kg,
                pickup_address, preferred_date, contact_person, instructions, approval_status,
                status, vehicle_id, staff_id, staff_accepted, facility_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            requests_seed,
        )
    else:
        conn.execute("UPDATE collection_requests SET staff_id = 'STF-2026-0001' WHERE vehicle_id = 'VH-101' AND (staff_id IS NULL OR staff_id = '')")
        conn.execute("UPDATE collection_requests SET staff_id = 'STF-2026-0002' WHERE vehicle_id = 'VH-102' AND (staff_id IS NULL OR staff_id = '')")
        conn.execute("UPDATE collection_requests SET staff_id = 'STF-2026-0003' WHERE vehicle_id = 'VH-104' AND (staff_id IS NULL OR staff_id = '')")

    if conn.execute("SELECT COUNT(*) FROM waste_tracking").fetchone()[0] == 0:
        tracking_seed = [
            ("TRK-BMW-8401", "REQ-2026-1001", "HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Yellow", 142.5, "2026-12-17", "VH-101 (DL-01-BM-4821)", "STF-2026-0001", "Rajesh Kumar", "+91-9810432198", "DL-042018004192", "CBWTF-DEL-01", "SMS Water Grace BMW Plant, Nilothi", 28.5672, 77.2100, 28.6102, 77.1394, 28.6542, 77.0688, "Ring Road near Naraina Flyover, New Delhi", "Telemetry Service", "In Transit",
             json.dumps([
                 {"status": "Awaiting Collection", "time": "2026-12-17 07:15", "note": "Manifest generated by AIIMS Nodal Officer"},
                 {"status": "Collection Assigned", "time": "2026-12-17 08:05", "note": "Assigned vehicle DL-01-BM-4821 (Rajesh Kumar)"},
                 {"status": "Picked Up", "time": "2026-12-17 10:20", "note": "142.5 kg Yellow bags scanned & loaded at Trauma Centre"},
                 {"status": "In Transit", "time": "2026-12-17 11:45", "note": "En route via Ring Road to Nilothi CBWTF (38 km/h)"},
             ]), None, None, None, None, None, now),
            ("TRK-BMW-8402", "REQ-2026-1002", "HSP-2026-0003", "Tata Memorial Hospital", "Red", 96.0, "2026-12-17", "VH-102 (MH-02-BM-7734)", "STF-2026-0002", "Suresh Patil", "+91-9821765432", "MH-022017008931", "CBWTF-MUM-02", "SMS Envoclean BMW Facility, Deonar", 19.0022, 72.8415, 19.0558, 72.9218, 19.0558, 72.9218, "Deonar CBWTF Weighbridge & Autoclave Bay, Mumbai", "Telemetry Service", "Received at Treatment Facility",
             json.dumps([
                 {"status": "Awaiting Collection", "time": "2026-12-17 06:30", "note": "Collection request logged by Tata Memorial"},
                 {"status": "Collection Assigned", "time": "2026-12-17 07:10", "note": "Assigned vehicle MH-02-BM-7734 (Suresh Patil)"},
                 {"status": "Picked Up", "time": "2026-12-17 09:40", "note": "96.0 kg Red category recyclables collected from Gate B"},
                 {"status": "In Transit", "time": "2026-12-17 10:55", "note": "Eastern Freeway corridor towards Deonar"},
                 {"status": "Received at Treatment Facility", "time": "2026-12-17 13:10", "note": "Weighed & logged into Autoclave Batch #AC-219"},
             ]), "deonar-receipt-219.txt", None, "Handed over at Weighbridge Bay 2", None, None, now),
            ("TRK-BMW-8403", "REQ-2026-1003", "HSP-2026-0002", "Apollo Specialty Hospitals", "White (Translucent)", 34.2, "2026-12-17", "VH-104 (TN-09-BM-9104)", "STF-2026-0003", "Karthik Murugan", "+91-9841029384", "TN-092016007710", "CBWTF-CHE-04", "GJ Multiclave India CBWTF, Thenmelpakkam", 13.0631, 80.2518, 12.9802, 80.1950, 12.7165, 79.9693, "Apollo Greams Lane Exit Gate, Chennai", "Telemetry Service", "Picked Up",
             json.dumps([
                 {"status": "Awaiting Collection", "time": "2026-12-17 08:45", "note": "28 sharps boxes logged for pickup"},
                 {"status": "Collection Assigned", "time": "2026-12-17 09:30", "note": "Assigned vehicle TN-09-BM-9104 (Karthik Murugan)"},
                 {"status": "Picked Up", "time": "2026-12-17 12:20", "note": "Puncture-proof sharps containers sealed & verified"},
             ]), None, None, None, None, None, now),
            ("TRK-BMW-8404", "REQ-2026-1004", "HSP-2026-0004", "Manipal Hospital Old Airport Road", "Blue", 58.8, "2026-12-16", "VH-103 (KA-01-BM-3390)", "STF-2026-0001", "Mahesh Gowda", "+91-9901876512", "KA-012019002341", "CBWTF-BLR-03", "Maridi Bio Industries CBWTF, Doddaballapura", 12.9592, 77.6480, 13.2927, 77.5389, 13.2927, 77.5389, "Maridi Bio Industries CBWTF, Doddaballapura", "Telemetry Service", "Treatment Completed",
             json.dumps([
                 {"status": "Awaiting Collection", "time": "2026-12-16 08:00", "note": "Blue glassware manifest created"},
                 {"status": "Collection Assigned", "time": "2026-12-16 08:40", "note": "Assigned vehicle KA-01-BM-3390 (Mahesh Gowda)"},
                 {"status": "Picked Up", "time": "2026-12-16 10:15", "note": "58.8 kg glassware & implants loaded"},
                 {"status": "In Transit", "time": "2026-12-16 11:30", "note": "NH-44 corridor northbound to Doddaballapura"},
                 {"status": "Received at Treatment Facility", "time": "2026-12-16 14:05", "note": "Disinfection chamber & sodium hypochlorite wash"},
                 {"status": "Treatment Completed", "time": "2026-12-16 17:40", "note": "Certificate #CBWTF-KA-9921 issued; sent to authorized recycler"},
             ]), "maridi-cert-9921.txt", None, "Sterilization & recycling completed", "ADM-2026-0001", "2026-12-16 17:40:00", now),
            ("TRK-BMW-8405", "REQ-2026-1005", "HSP-2026-0005", "Yashoda Hospitals Somajiguda", "Yellow", 78.0, "2026-12-18", None, None, None, None, None, "CBWTF-HYD-05", "GJ Multiclave Bio-Waste Plant, Edulabad", 17.4239, 78.4584, 17.4239, 78.4584, 17.4342, 78.6985, "Yashoda Hospitals Bio-Waste Storage Room, Hyderabad", "Telemetry Service", "Awaiting Collection",
             json.dumps([
                 {"status": "Awaiting Collection", "time": "2026-12-17 14:10", "note": "Awaiting admin approval & vehicle assignment"},
             ]), None, None, None, None, None, now),
            ("TRK-BMW-8406", "REQ-2026-1006", "HSP-2026-0001", "All India Institute of Medical Sciences (AIIMS)", "Red", 114.0, "2026-12-17", "VH-101 (DL-01-BM-4821)", "STF-2026-0001", "Rajesh Kumar", "+91-9810432198", "DL-042018004192", "CBWTF-DEL-01", "SMS Water Grace BMW Plant, Nilothi", 28.5672, 77.2100, 28.5820, 77.1820, 28.6542, 77.0688, "Vehicle VH-101 dispatched toward AIIMS OPD Gate", "Telemetry Service", "Collection Assigned",
             json.dumps([
                 {"status": "Awaiting Collection", "time": "2026-12-17 12:30", "note": "OPD Red waste batch logged"},
                 {"status": "Collection Assigned", "time": "2026-12-17 14:55", "note": "Assigned vehicle DL-01-BM-4821 (Rajesh Kumar)"},
             ]), None, None, None, None, None, now),
        ]
        conn.executemany(
            """
            INSERT INTO waste_tracking (
                tracking_id, request_id, hospital_id, hospital_name, waste_category,
                quantity_kg, collection_date, vehicle_id, staff_id, driver_name, driver_phone,
                driver_license, facility_id, facility_name, origin_lat, origin_lng, current_lat,
                current_lng, dest_lat, dest_lng, location_label, gps_source, status,
                timeline_json, delivery_proof_name, delivery_proof_data, delivery_notes,
                completed_by, completed_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            tracking_seed,
        )
    else:
        conn.execute("UPDATE waste_tracking SET staff_id = 'STF-2026-0001' WHERE vehicle_id LIKE 'VH-101%' AND (staff_id IS NULL OR staff_id = '')")
        conn.execute("UPDATE waste_tracking SET staff_id = 'STF-2026-0002' WHERE vehicle_id LIKE 'VH-102%' AND (staff_id IS NULL OR staff_id = '')")
        conn.execute("UPDATE waste_tracking SET staff_id = 'STF-2026-0003' WHERE vehicle_id LIKE 'VH-104%' AND (staff_id IS NULL OR staff_id = '')")

    conn.commit()


def next_code(conn, table: str, column: str, prefix: str, start_num: int):
    rows = conn.execute(f"SELECT {column} FROM {table}").fetchall()
    max_n = start_num - 1
    for r in rows:
        val = r[0] or ""
        m = re.search(r"(\d+)$", val)
        if m:
            max_n = max(max_n, int(m.group(1)))
    return f"{prefix}{max_n + 1:04d}"


def validate_hospital_payload(data, partial=False):
    errors = {}
    required_fields = [
        ("name", "Hospital name"),
        ("address", "Hospital address"),
        ("city", "City"),
        ("state", "State"),
        ("contact_person", "Contact person"),
        ("phone", "Phone number"),
        ("email", "Email address"),
        ("registration_number", "Hospital registration number"),
    ]
    for key, label in required_fields:
        val = (data.get(key) or "").strip()
        if not partial and not val:
            errors[key] = f"{label} is required."

    email = (data.get("email") or "").strip()
    if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        errors["email"] = "Please enter a valid email address."

    phone = (data.get("phone") or "").strip()
    digits = re.sub(r"\D", "", phone)
    if phone and (len(digits) < 10 or len(digits) > 13):
        errors["phone"] = "Phone number must contain 10 to 13 digits."

    reg_no = (data.get("registration_number") or "").strip()
    if reg_no and len(reg_no) < 4:
        errors["registration_number"] = "Registration number must be at least 4 characters."

    return errors


def interpolate_position(o_lat, o_lng, d_lat, d_lng, status):
    progress_map = {
        "Awaiting Collection": 0.0,
        "Collection Assigned": 0.12,
        "Picked Up": 0.25,
        "In Transit": 0.58,
        "Received at Treatment Facility": 0.98,
        "Treatment Completed": 1.0,
    }
    t = progress_map.get(status, 0.5)
    return round(o_lat + (d_lat - o_lat) * t, 4), round(o_lng + (d_lng - o_lng) * t, 4)


def sanitize_hospital(row):
    d = dict(row)
    d.pop("password_hash", None)
    return d


def sanitize_staff(row):
    d = dict(row)
    d.pop("password_hash", None)
    return d


def create_collection_and_tracking(conn, hosp_row, data, approval_status="Approved"):
    waste_category = (data.get("waste_category") or "").strip()
    pickup_address = (data.get("pickup_address") or "").strip()
    preferred_date = (data.get("preferred_date") or "").strip()
    contact_person = (data.get("contact_person") or hosp_row["contact_person"]).strip()
    instructions = (data.get("instructions") or "").strip()

    try:
        qty = float(data.get("quantity_kg", 0))
    except (TypeError, ValueError):
        qty = 0.0

    errors = {}
    if waste_category not in WASTE_CATEGORIES:
        errors["waste_category"] = "Select a valid BMW waste category."
    if qty <= 0 or qty > 10000:
        errors["quantity_kg"] = "Quantity must be between 0.1 and 10,000 kg."
    if not pickup_address:
        errors["pickup_address"] = "Pickup address is required."
    if not preferred_date:
        errors["preferred_date"] = "Preferred pickup date is required."
    if not contact_person:
        errors["contact_person"] = "Contact person is required."
    if errors:
        return None, errors

    fac = nearest_facility(conn, hosp_row["lat"], hosp_row["lng"])
    req_id = next_code(conn, "collection_requests", "request_id", "REQ-2026-", 1001)
    trk_id = next_code(conn, "waste_tracking", "tracking_id", "TRK-BMW-", 8401)
    now = iso_now()

    conn.execute(
        """
        INSERT INTO collection_requests (
            request_id, hospital_id, hospital_name, waste_category, quantity_kg,
            pickup_address, preferred_date, contact_person, instructions, approval_status,
            status, vehicle_id, staff_id, staff_accepted, facility_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Awaiting Collection', NULL, NULL, 0, ?, ?, ?)
        """,
        (
            req_id,
            hosp_row["hospital_id"],
            hosp_row["name"],
            waste_category,
            round(qty, 2),
            pickup_address,
            preferred_date,
            contact_person,
            instructions,
            approval_status,
            fac["facility_id"],
            now,
            now,
        ),
    )

    timeline = [
        {
            "status": "Awaiting Collection",
            "time": now[:16],
            "note": f"Collection request {req_id} submitted by {contact_person}",
        }
    ]
    conn.execute(
        """
        INSERT INTO waste_tracking (
            tracking_id, request_id, hospital_id, hospital_name, waste_category,
            quantity_kg, collection_date, vehicle_id, staff_id, driver_name, driver_phone,
            driver_license, facility_id, facility_name, origin_lat, origin_lng, current_lat,
            current_lng, dest_lat, dest_lng, location_label, gps_source, status,
            timeline_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Telemetry Service', 'Awaiting Collection', ?, ?)
        """,
        (
            trk_id,
            req_id,
            hosp_row["hospital_id"],
            hosp_row["name"],
            waste_category,
            round(qty, 2),
            preferred_date,
            fac["facility_id"],
            fac["name"],
            hosp_row["lat"],
            hosp_row["lng"],
            hosp_row["lat"],
            hosp_row["lng"],
            fac["lat"],
            fac["lng"],
            f"{hosp_row['name']} Bio-Waste Storage Bay",
            json.dumps(timeline),
            now,
        ),
    )
    return {"request_id": req_id, "tracking_id": trk_id}, None


def assign_request_resources(conn, req_id: str, vehicle_id: str, staff_id: str = None, actor_label: str = "Admin"):
    req_row = conn.execute("SELECT * FROM collection_requests WHERE request_id = ?", (req_id,)).fetchone()
    if not req_row:
        return 404, {"error": "Collection request not found."}

    veh_row = conn.execute("SELECT * FROM vehicles WHERE vehicle_id = ?", (vehicle_id,)).fetchone()
    if not veh_row:
        return 400, {"error": "Selected vehicle does not exist."}

    staff_row = None
    if staff_id:
        staff_row = conn.execute("SELECT * FROM collection_staff WHERE staff_id = ?", (staff_id,)).fetchone()
        if not staff_row:
            return 400, {"error": "Selected collection staff account does not exist."}
    elif veh_row["assigned_staff_id"]:
        staff_row = conn.execute(
            "SELECT * FROM collection_staff WHERE staff_id = ?", (veh_row["assigned_staff_id"],)
        ).fetchone()

    resolved_staff_id = staff_row["staff_id"] if staff_row else None
    driver_name = staff_row["name"] if staff_row else veh_row["driver_name"]
    driver_phone = staff_row["phone"] if staff_row else veh_row["driver_phone"]
    driver_license = staff_row["license_no"] if staff_row else veh_row["driver_license"]

    now = iso_now()
    vehicle_label = f"{veh_row['vehicle_id']} ({veh_row['registration_no']})"
    conn.execute(
        """
        UPDATE collection_requests
        SET vehicle_id = ?, staff_id = ?, approval_status = 'Approved', status = 'Collection Assigned', updated_at = ?
        WHERE request_id = ?
        """,
        (veh_row["vehicle_id"], resolved_staff_id, now, req_id),
    )
    conn.execute(
        "UPDATE vehicles SET status = 'On Route', assigned_staff_id = COALESCE(?, assigned_staff_id) WHERE vehicle_id = ?",
        (resolved_staff_id, veh_row["vehicle_id"]),
    )

    trk = conn.execute("SELECT * FROM waste_tracking WHERE request_id = ?", (req_id,)).fetchone()
    if trk:
        tl = json.loads(trk["timeline_json"])
        staff_note = f" | Staff: {resolved_staff_id} ({driver_name})" if resolved_staff_id else f" — Driver: {driver_name}"
        tl.append(
            {
                "status": "Collection Assigned",
                "time": now[:16],
                "note": f"{actor_label} assigned {vehicle_label}{staff_note}",
            }
        )
        c_lat, c_lng = interpolate_position(
            trk["origin_lat"], trk["origin_lng"], trk["dest_lat"], trk["dest_lng"], "Collection Assigned"
        )
        conn.execute(
            """
            UPDATE waste_tracking
            SET vehicle_id = ?, staff_id = ?, driver_name = ?, driver_phone = ?, driver_license = ?,
                status = 'Collection Assigned', current_lat = ?, current_lng = ?,
                location_label = ?, timeline_json = ?, updated_at = ?
            WHERE request_id = ?
            """,
            (
                vehicle_label,
                resolved_staff_id,
                driver_name,
                driver_phone,
                driver_license,
                c_lat,
                c_lng,
                f"Vehicle {veh_row['registration_no']} dispatched to {trk['hospital_name']}",
                json.dumps(tl),
                now,
                req_id,
            ),
        )
    return 200, {"message": f"Assigned {vehicle_label} and staff {resolved_staff_id or driver_name} to {req_id}."}


def advance_tracking_status(conn, req_id: str, new_status: str, location_note: str = "", actor_label: str = "Staff"):
    if new_status not in WASTE_STATUSES:
        return 400, {"error": "Invalid waste tracking status."}

    req_row = conn.execute("SELECT * FROM collection_requests WHERE request_id = ?", (req_id,)).fetchone()
    if not req_row:
        return 404, {"error": "Collection request not found."}

    now = iso_now()
    conn.execute(
        "UPDATE collection_requests SET status = ?, updated_at = ? WHERE request_id = ?",
        (new_status, now, req_id),
    )
    trk = conn.execute("SELECT * FROM waste_tracking WHERE request_id = ?", (req_id,)).fetchone()
    if trk:
        tl = json.loads(trk["timeline_json"])
        default_notes = {
            "Collection Assigned": f"{actor_label}: Collection vehicle scheduled and dispatched",
            "Picked Up": f"{actor_label}: {trk['quantity_kg']} kg sealed & barcode scanned at hospital dock",
            "In Transit": f"{actor_label}: GPS telemetry active en route to {trk['facility_name']}",
            "Received at Treatment Facility": f"{actor_label}: Manifest weighed & logged at {trk['facility_name']}",
            "Treatment Completed": f"{actor_label}: Sterilization/disposal cycle verified & compliance certificate issued",
        }
        tl.append(
            {
                "status": new_status,
                "time": now[:16],
                "note": location_note or default_notes.get(new_status, f"Status updated to {new_status}"),
            }
        )
        c_lat, c_lng = interpolate_position(
            trk["origin_lat"], trk["origin_lng"], trk["dest_lat"], trk["dest_lng"], new_status
        )
        loc_labels = {
            "Awaiting Collection": f"{trk['hospital_name']} Bio-Waste Storage Bay",
            "Collection Assigned": f"Dispatch corridor toward {trk['hospital_name']}",
            "Picked Up": f"{trk['hospital_name']} Collection Bay (Departing)",
            "In Transit": location_note or f"Transit corridor -> {trk['facility_name']}",
            "Received at Treatment Facility": f"{trk['facility_name']} Weighbridge",
            "Treatment Completed": f"{trk['facility_name']} (Treatment Certified)",
        }
        conn.execute(
            """
            UPDATE waste_tracking
            SET status = ?, current_lat = ?, current_lng = ?,
                location_label = ?, timeline_json = ?, updated_at = ?,
                completed_by = CASE WHEN ? = 'Treatment Completed' THEN ? ELSE completed_by END,
                completed_at = CASE WHEN ? = 'Treatment Completed' THEN ? ELSE completed_at END
            WHERE request_id = ?
            """,
            (
                new_status,
                c_lat,
                c_lng,
                loc_labels.get(new_status, trk["location_label"]),
                json.dumps(tl),
                now,
                new_status,
                actor_label,
                new_status,
                now,
                req_id,
            ),
        )
    return 200, {"message": f"Updated {req_id} status to '{new_status}'."}


class BioWasteHandler(BaseHTTPRequestHandler):
    server_version = "SmartBioWasteHTTP/2.0"

    def log_message(self, format, *args):
        pass

    def _get_token(self):
        auth = self.headers.get("Authorization") or ""
        if auth.lower().startswith("bearer "):
            return auth[7:].strip()
        return (self.headers.get("X-Auth-Token") or "").strip()

    def _authenticate(self, conn):
        token = self._get_token()
        if not token:
            return None
        row = conn.execute("SELECT * FROM sessions WHERE token = ?", (token,)).fetchone()
        if not row:
            return None
        if row["expires_at"] < iso_now():
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
            return None
        return dict(row)

    def _require_role(self, conn, allowed_roles):
        sess = self._authenticate(conn)
        if not sess:
            self._send_json(401, {"error": "Authentication required. Please log in to continue."})
            return None
        if sess["role"] not in allowed_roles:
            self._send_json(403, {"error": f"Access denied. Authorized role required: {', '.join(sorted(allowed_roles))}."})
            return None
        return sess

    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0) or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _serve_static(self, rel_path: str):
        if rel_path in ("", "/"):
            rel_path = "index.html"
        else:
            rel_path = rel_path.lstrip("/")
        target = (STATIC_DIR / rel_path).resolve()
        if not str(target).startswith(str(STATIC_DIR.resolve())) or not target.is_file():
            target = STATIC_DIR / "index.html"
        mime, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(200)
        self.send_header(
            "Content-Type",
            f"{mime or 'application/octet-stream'}; charset=utf-8"
            if (mime or "").startswith("text/") or mime == "application/javascript"
            else (mime or "application/octet-stream"),
        )
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if not path.startswith("/api/"):
            return self._serve_static(path)

        with DB_LOCK:
            conn = get_db()
            try:
                if path == "/api/health":
                    return self._send_json(200, {"status": "ok", "time": iso_now()})

                if path == "/api/auth/me":
                    sess = self._authenticate(conn)
                    if not sess:
                        return self._send_json(401, {"authenticated": False, "error": "Not authenticated"})
                    return self._send_json(
                        200,
                        {
                            "authenticated": True,
                            "user": {
                                "role": sess["role"],
                                "actor_id": sess["actor_id"],
                                "name": sess["actor_name"],
                                "email": sess["email"],
                            },
                        },
                    )

                # ---------- Public Website Module Endpoints ----------
                if path == "/api/hospitals":
                    qs = parse_qs(parsed.query)
                    search = (qs.get("q", [""])[0]).strip().lower()
                    rows = conn.execute("SELECT * FROM hospitals ORDER BY id DESC").fetchall()
                    items = [sanitize_hospital(r) for r in rows]
                    if search:
                        items = [
                            h for h in items
                            if search in h["name"].lower()
                            or search in h["hospital_id"].lower()
                            or search in h["city"].lower()
                            or search in h["state"].lower()
                            or search in h["registration_number"].lower()
                        ]
                    next_id = next_code(conn, "hospitals", "hospital_id", "HSP-2026-", 1)
                    return self._send_json(200, {"hospitals": items, "next_hospital_id": next_id})

                if path == "/api/vehicles":
                    rows = conn.execute("SELECT * FROM vehicles ORDER BY vehicle_id ASC").fetchall()
                    return self._send_json(200, {"vehicles": [dict(r) for r in rows]})

                if path == "/api/requests":
                    qs = parse_qs(parsed.query)
                    filter_mode = (qs.get("filter", ["all"])[0]).lower()
                    rows = conn.execute("SELECT * FROM collection_requests ORDER BY id DESC").fetchall()
                    items = []
                    for r in rows:
                        d = dict(r)
                        if d["vehicle_id"]:
                            v = conn.execute(
                                "SELECT vehicle_id, registration_no, driver_name, driver_phone FROM vehicles WHERE vehicle_id = ?",
                                (d["vehicle_id"],),
                            ).fetchone()
                            d["vehicle_details"] = dict(v) if v else None
                        else:
                            d["vehicle_details"] = None
                        items.append(d)
                    if filter_mode == "pending":
                        items = [x for x in items if x["status"] != "Treatment Completed"]
                    elif filter_mode == "completed":
                        items = [x for x in items if x["status"] == "Treatment Completed"]
                    return self._send_json(200, {"requests": items})

                if path == "/api/tracking":
                    rows = conn.execute("SELECT * FROM waste_tracking ORDER BY id DESC").fetchall()
                    items = []
                    for r in rows:
                        d = dict(r)
                        d["timeline"] = json.loads(d.pop("timeline_json", "[]"))
                        d.pop("delivery_proof_data", None)
                        items.append(d)
                    facilities = [dict(f) for f in conn.execute("SELECT * FROM treatment_facilities ORDER BY facility_id").fetchall()]
                    return self._send_json(200, {"tracking": items, "statuses": WASTE_STATUSES, "facilities": facilities})

                if path == "/api/dashboard":
                    hospitals = conn.execute("SELECT COUNT(*) FROM hospitals").fetchone()[0]
                    reqs = [dict(r) for r in conn.execute("SELECT * FROM collection_requests").fetchall()]
                    tracks = [dict(r) for r in conn.execute("SELECT * FROM waste_tracking").fetchall()]
                    vehicles = [dict(r) for r in conn.execute("SELECT * FROM vehicles").fetchall()]

                    total_kg = round(sum(t["quantity_kg"] for t in tracks), 1)
                    by_category = {cat: 0.0 for cat in ["Yellow", "Red", "White (Translucent)", "Blue"]}
                    for t in tracks:
                        by_category[t["waste_category"]] = round(
                            by_category.get(t["waste_category"], 0.0) + float(t["quantity_kg"]), 1
                        )

                    by_status = {st: 0 for st in WASTE_STATUSES}
                    for t in tracks:
                        by_status[t["status"]] = by_status.get(t["status"], 0) + 1

                    active_in_transit = sum(
                        1 for t in tracks if t["status"] in ("Collection Assigned", "Picked Up", "In Transit")
                    )
                    completed_count = by_status.get("Treatment Completed", 0)
                    pending_count = len(reqs) - completed_count

                    recent = []
                    for t in sorted(tracks, key=lambda x: x["id"], reverse=True)[:6]:
                        t_copy = dict(t)
                        t_copy.pop("timeline_json", None)
                        t_copy.pop("delivery_proof_data", None)
                        recent.append(t_copy)

                    return self._send_json(
                        200,
                        {
                            "kpis": {
                                "total_hospitals": hospitals,
                                "total_waste_kg": total_kg,
                                "active_transit": active_in_transit,
                                "pending_requests": pending_count,
                                "completed_treatments": completed_count,
                                "total_manifests": len(tracks),
                                "active_vehicles": len(vehicles),
                                "compliance_rate": 98.6,
                            },
                            "by_category": by_category,
                            "by_status": by_status,
                            "recent_manifests": recent,
                            "weekly_trend": [
                                {"day": "Mon", "Yellow": 118, "Red": 92, "White": 28, "Blue": 44},
                                {"day": "Tue", "Yellow": 134, "Red": 105, "White": 31, "Blue": 52},
                                {"day": "Wed", "Yellow": 126, "Red": 88, "White": 25, "Blue": 49},
                                {"day": "Thu", "Yellow": 149, "Red": 116, "White": 36, "Blue": 61},
                                {"day": "Fri", "Yellow": 139, "Red": 110, "White": 33, "Blue": 54},
                                {"day": "Sat", "Yellow": 112, "Red": 84, "White": 22, "Blue": 38},
                                {
                                    "day": "Today",
                                    "Yellow": round(by_category["Yellow"], 1),
                                    "Red": round(by_category["Red"], 1),
                                    "White": round(by_category["White (Translucent)"], 1),
                                    "Blue": round(by_category["Blue"], 1),
                                },
                            ],
                        },
                    )

                # ---------- PORTAL 1: HOSPITAL STAFF DASHBOARD ----------
                if path == "/api/portal/hospital/overview":
                    sess = self._require_role(conn, {"hospital"})
                    if not sess:
                        return
                    hid = sess["actor_id"]
                    hosp = conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (hid,)).fetchone()
                    if not hosp:
                        return self._send_json(404, {"error": "Hospital account not found."})

                    waste_recs = [
                        dict(r)
                        for r in conn.execute(
                            "SELECT * FROM waste_records WHERE hospital_id = ? ORDER BY id DESC", (hid,)
                        ).fetchall()
                    ]
                    reqs = [
                        dict(r)
                        for r in conn.execute(
                            "SELECT * FROM collection_requests WHERE hospital_id = ? ORDER BY id DESC", (hid,)
                        ).fetchall()
                    ]
                    for r in reqs:
                        if r["vehicle_id"]:
                            v = conn.execute("SELECT * FROM vehicles WHERE vehicle_id = ?", (r["vehicle_id"],)).fetchone()
                            r["vehicle_details"] = dict(v) if v else None
                        else:
                            r["vehicle_details"] = None

                    tracks = []
                    for t in conn.execute(
                        "SELECT * FROM waste_tracking WHERE hospital_id = ? ORDER BY id DESC", (hid,)
                    ).fetchall():
                        td = dict(t)
                        td["timeline"] = json.loads(td.pop("timeline_json", "[]"))
                        td.pop("delivery_proof_data", None)
                        tracks.append(td)

                    return self._send_json(
                        200,
                        {
                            "profile": sanitize_hospital(hosp),
                            "waste_records": waste_recs,
                            "requests": reqs,
                            "tracking": tracks,
                        },
                    )

                # ---------- PORTAL 2: COLLECTION STAFF DASHBOARD ----------
                if path == "/api/portal/staff/overview":
                    sess = self._require_role(conn, {"staff"})
                    if not sess:
                        return
                    sid = sess["actor_id"]
                    staff = conn.execute("SELECT * FROM collection_staff WHERE staff_id = ?", (sid,)).fetchone()
                    if not staff:
                        return self._send_json(404, {"error": "Staff account not found."})

                    vehicle = None
                    if staff["assigned_vehicle_id"]:
                        v = conn.execute(
                            "SELECT * FROM vehicles WHERE vehicle_id = ?", (staff["assigned_vehicle_id"],)
                        ).fetchone()
                        if v:
                            vehicle = dict(v)

                    reqs = [
                        dict(r)
                        for r in conn.execute(
                            "SELECT * FROM collection_requests WHERE staff_id = ? OR vehicle_id = ? ORDER BY id DESC",
                            (sid, staff["assigned_vehicle_id"] or ""),
                        ).fetchall()
                    ]
                    tracks = []
                    for t in conn.execute(
                        "SELECT * FROM waste_tracking WHERE staff_id = ? OR vehicle_id LIKE ? ORDER BY id DESC",
                        (sid, f"{staff['assigned_vehicle_id'] or '__NONE__'}%"),
                    ).fetchall():
                        td = dict(t)
                        td["timeline"] = json.loads(td.pop("timeline_json", "[]"))
                        td.pop("delivery_proof_data", None)
                        tracks.append(td)

                    facilities = [
                        dict(f) for f in conn.execute("SELECT * FROM treatment_facilities ORDER BY facility_id").fetchall()
                    ]
                    gps_logs = [
                        dict(g)
                        for g in conn.execute(
                            "SELECT * FROM gps_logs WHERE staff_id = ? ORDER BY id DESC LIMIT 15", (sid,)
                        ).fetchall()
                    ]
                    return self._send_json(
                        200,
                        {
                            "profile": sanitize_staff(staff),
                            "vehicle": vehicle,
                            "assigned_requests": reqs,
                            "tracking": tracks,
                            "facilities": facilities,
                            "gps_logs": gps_logs,
                        },
                    )

                # ---------- PORTAL 3: SYSTEM ADMIN DASHBOARD ----------
                if path == "/api/portal/admin/overview":
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    hospitals = [sanitize_hospital(r) for r in conn.execute("SELECT * FROM hospitals ORDER BY id DESC").fetchall()]
                    staff_list = [sanitize_staff(r) for r in conn.execute("SELECT * FROM collection_staff ORDER BY id DESC").fetchall()]
                    waste_records = [dict(r) for r in conn.execute("SELECT * FROM waste_records ORDER BY id DESC").fetchall()]
                    requests = [dict(r) for r in conn.execute("SELECT * FROM collection_requests ORDER BY id DESC").fetchall()]
                    vehicles = [dict(r) for r in conn.execute("SELECT * FROM vehicles ORDER BY vehicle_id ASC").fetchall()]
                    facilities = [dict(r) for r in conn.execute("SELECT * FROM treatment_facilities ORDER BY id DESC").fetchall()]

                    tracking = []
                    for t in conn.execute("SELECT * FROM waste_tracking ORDER BY id DESC").fetchall():
                        td = dict(t)
                        td["timeline"] = json.loads(td.pop("timeline_json", "[]"))
                        td["has_proof"] = bool(td.get("delivery_proof_name"))
                        td.pop("delivery_proof_data", None)
                        tracking.append(td)

                    # Analytics & Reports
                    total_waste_kg = round(sum(t["quantity_kg"] for t in tracking), 1)
                    pending_requests = sum(1 for r in requests if r["status"] != "Treatment Completed" and r["approval_status"] != "Rejected")
                    completed_collections = sum(1 for r in requests if r["status"] == "Treatment Completed")
                    active_vehicles = sum(1 for v in vehicles if v["status"] in ("Available", "On Route"))

                    by_category = {cat: 0.0 for cat in ["Yellow", "Red", "White (Translucent)", "Blue"]}
                    for t in tracking:
                        by_category[t["waste_category"]] = round(
                            by_category.get(t["waste_category"], 0.0) + float(t["quantity_kg"]), 1
                        )

                    monthly_map = {}
                    for t in tracking:
                        ym = (t["collection_date"] or "")[:7] or "2026-12"
                        if ym not in monthly_map:
                            monthly_map[ym] = {"month": ym, "total_kg": 0.0, "manifests": 0, "completed": 0}
                        monthly_map[ym]["total_kg"] = round(monthly_map[ym]["total_kg"] + float(t["quantity_kg"]), 1)
                        monthly_map[ym]["manifests"] += 1
                        if t["status"] == "Treatment Completed":
                            monthly_map[ym]["completed"] += 1

                    # Ensure at least 3 months of clean report context from DB + baseline
                    monthly_reports = sorted(monthly_map.values(), key=lambda x: x["month"])

                    return self._send_json(
                        200,
                        {
                            "admin": {
                                "admin_id": sess["actor_id"],
                                "name": sess["actor_name"],
                                "email": sess["email"],
                            },
                            "analytics": {
                                "total_hospitals": len(hospitals),
                                "approved_hospitals": sum(1 for h in hospitals if h["approval_status"] == "Approved"),
                                "pending_hospitals": sum(1 for h in hospitals if h["approval_status"] == "Pending"),
                                "total_waste_kg": total_waste_kg,
                                "pending_requests": pending_requests,
                                "active_vehicles": active_vehicles,
                                "completed_collections": completed_collections,
                                "by_category": by_category,
                                "monthly_reports": monthly_reports,
                            },
                            "hospitals": hospitals,
                            "staff": staff_list,
                            "waste_records": waste_records,
                            "requests": requests,
                            "vehicles": vehicles,
                            "facilities": facilities,
                            "tracking": tracking,
                        },
                    )

                return self._send_json(404, {"error": "Endpoint not found"})
            finally:
                conn.close()

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            data = self._read_json()
        except Exception:
            return self._send_json(400, {"error": "Invalid JSON payload"})

        with DB_LOCK:
            conn = get_db()
            try:
                # ---------- ROLE-BASED AUTHENTICATION ----------
                if path == "/api/auth/login":
                    role = (data.get("role") or "").strip().lower()
                    actor_id = (data.get("actor_id") or "").strip()
                    email = (data.get("email") or "").strip().lower()
                    password = data.get("password") or ""

                    if role not in VALID_ROLES:
                        return self._send_json(400, {"error": "Invalid role specified."})
                    if not actor_id or not email or not password:
                        return self._send_json(400, {"error": "ID, Email address, and Password are all required."})

                    actor_name = ""
                    matched = False

                    if role == "hospital":
                        row = conn.execute(
                            "SELECT * FROM hospitals WHERE UPPER(hospital_id) = UPPER(?) AND LOWER(email) = LOWER(?)",
                            (actor_id, email),
                        ).fetchone()
                        if row and verify_password(password, row["password_hash"]):
                            if row["approval_status"] == "Rejected":
                                return self._send_json(403, {"error": "This hospital registration was rejected by System Admin."})
                            if row["approval_status"] == "Pending":
                                return self._send_json(403, {"error": "Hospital registration is pending System Admin approval."})
                            matched = True
                            actor_id = row["hospital_id"]
                            actor_name = row["name"]
                            email = row["email"]

                    elif role == "staff":
                        row = conn.execute(
                            "SELECT * FROM collection_staff WHERE UPPER(staff_id) = UPPER(?) AND LOWER(email) = LOWER(?)",
                            (actor_id, email),
                        ).fetchone()
                        if row and verify_password(password, row["password_hash"]):
                            if row["status"] != "Active":
                                return self._send_json(403, {"error": "This collection staff account is inactive."})
                            matched = True
                            actor_id = row["staff_id"]
                            actor_name = row["name"]
                            email = row["email"]

                    elif role == "admin":
                        row = conn.execute(
                            "SELECT * FROM admins WHERE UPPER(admin_id) = UPPER(?) AND LOWER(email) = LOWER(?)",
                            (actor_id, email),
                        ).fetchone()
                        if row and verify_password(password, row["password_hash"]):
                            matched = True
                            actor_id = row["admin_id"]
                            actor_name = row["name"]
                            email = row["email"]

                    if not matched:
                        return self._send_json(401, {"error": "Invalid credentials. Please verify your ID, email, and password."})

                    token = secrets.token_urlsafe(32)
                    now = iso_now()
                    expires = (datetime.datetime.now() + datetime.timedelta(hours=12)).strftime("%Y-%m-%d %H:%M:%S")
                    conn.execute(
                        "INSERT INTO sessions (token, role, actor_id, actor_name, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                        (token, role, actor_id, actor_name, email, now, expires),
                    )
                    conn.commit()
                    return self._send_json(
                        200,
                        {
                            "token": token,
                            "user": {"role": role, "actor_id": actor_id, "name": actor_name, "email": email},
                            "message": f"Welcome back, {actor_name}!",
                        },
                    )

                if path == "/api/auth/logout":
                    token = self._get_token()
                    if token:
                        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                        conn.commit()
                    return self._send_json(200, {"message": "Logged out successfully."})

                # ---------- PUBLIC REGISTRATION / REQUESTS ----------
                if path == "/api/hospitals":
                    errors = validate_hospital_payload(data)
                    if errors:
                        return self._send_json(400, {"error": "Validation failed", "fields": errors})

                    reg_no = data["registration_number"].strip()
                    if conn.execute("SELECT id FROM hospitals WHERE LOWER(registration_number) = LOWER(?)", (reg_no,)).fetchone():
                        return self._send_json(
                            409,
                            {
                                "error": "Hospital registration number already exists.",
                                "fields": {"registration_number": "This registration number is already registered."},
                            },
                        )

                    hosp_id = next_code(conn, "hospitals", "hospital_id", "HSP-2026-", 1)
                    lat, lng = city_coords(data["city"], data["state"])
                    now = iso_now()
                    raw_pw = (data.get("password") or "Hospital@123").strip()
                    if len(raw_pw) < 6:
                        return self._send_json(400, {"error": "Password must be at least 6 characters.", "fields": {"password": "Minimum 6 characters."}})

                    sess = self._authenticate(conn)
                    approval = "Approved" if (sess and sess["role"] == "admin") else "Pending"

                    conn.execute(
                        """
                        INSERT INTO hospitals (
                            hospital_id, name, address, city, state, contact_person,
                            phone, email, registration_number, lat, lng, approval_status, password_hash, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            hosp_id,
                            data["name"].strip(),
                            data["address"].strip(),
                            data["city"].strip(),
                            data["state"].strip(),
                            data["contact_person"].strip(),
                            data["phone"].strip(),
                            data["email"].strip(),
                            reg_no,
                            lat,
                            lng,
                            approval,
                            hash_password(raw_pw),
                            now,
                        ),
                    )
                    conn.commit()
                    created = sanitize_hospital(conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (hosp_id,)).fetchone())
                    note = "Approved automatically." if approval == "Approved" else "Pending System Admin approval for portal login."
                    return self._send_json(201, {"hospital": created, "message": f"Hospital {hosp_id} registered. {note}"})

                if path == "/api/requests":
                    hospital_name = (data.get("hospital_name") or "").strip()
                    hosp_row = conn.execute(
                        "SELECT * FROM hospitals WHERE LOWER(name) = LOWER(?) OR hospital_id = ?",
                        (hospital_name, data.get("hospital_id", "")),
                    ).fetchone()
                    if not hosp_row:
                        return self._send_json(400, {"error": "Please select a registered hospital.", "fields": {"hospital_name": "Select a registered hospital."}})

                    res, errs = create_collection_and_tracking(conn, hosp_row, data, approval_status="Pending")
                    if errs:
                        return self._send_json(400, {"error": "Validation failed", "fields": errs})
                    conn.commit()
                    return self._send_json(
                        201,
                        {
                            "request_id": res["request_id"],
                            "tracking_id": res["tracking_id"],
                            "message": f"Collection request {res['request_id']} submitted (Tracking ID: {res['tracking_id']}).",
                        },
                    )

                if path.startswith("/api/requests/") and path.endswith("/assign"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    req_id = path.split("/")[3]
                    code, payload = assign_request_resources(
                        conn, req_id, (data.get("vehicle_id") or "").strip(), (data.get("staff_id") or "").strip() or None, sess["actor_name"]
                    )
                    conn.commit()
                    return self._send_json(code, payload)

                if path.startswith("/api/requests/") and path.endswith("/status"):
                    sess = self._require_role(conn, {"admin", "staff"})
                    if not sess:
                        return
                    req_id = path.split("/")[3]
                    code, payload = advance_tracking_status(
                        conn, req_id, (data.get("status") or "").strip(), (data.get("location_note") or "").strip(), sess["actor_name"]
                    )
                    conn.commit()
                    return self._send_json(code, payload)

                # ---------- PORTAL 1: HOSPITAL STAFF ACTIONS ----------
                if path == "/api/portal/hospital/waste-records":
                    sess = self._require_role(conn, {"hospital"})
                    if not sess:
                        return
                    hosp = conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (sess["actor_id"],)).fetchone()
                    cat = (data.get("waste_category") or "").strip()
                    gen_date = (data.get("generation_date") or "").strip()
                    notes = (data.get("notes") or "").strip()
                    try:
                        qty = float(data.get("quantity_kg", 0))
                    except (TypeError, ValueError):
                        qty = 0.0

                    if cat not in WASTE_CATEGORIES or qty <= 0 or not gen_date:
                        return self._send_json(400, {"error": "Valid waste category, positive quantity (kg), and generation date are required."})

                    rec_id = next_code(conn, "waste_records", "record_id", "WR-2026-", 1)
                    now = iso_now()
                    conn.execute(
                        """
                        INSERT INTO waste_records (
                            record_id, hospital_id, hospital_name, waste_category, quantity_kg,
                            generation_date, notes, created_by, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (rec_id, hosp["hospital_id"], hosp["name"], cat, round(qty, 2), gen_date, notes, hosp["hospital_id"], now),
                    )
                    conn.commit()
                    return self._send_json(201, {"record_id": rec_id, "message": f"Segregation waste record {rec_id} logged."})

                if path == "/api/portal/hospital/requests":
                    sess = self._require_role(conn, {"hospital"})
                    if not sess:
                        return
                    hosp = conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (sess["actor_id"],)).fetchone()
                    res, errs = create_collection_and_tracking(conn, hosp, data, approval_status="Pending")
                    if errs:
                        return self._send_json(400, {"error": "Validation failed", "fields": errs})
                    conn.commit()
                    return self._send_json(
                        201,
                        {
                            "request_id": res["request_id"],
                            "tracking_id": res["tracking_id"],
                            "message": f"Collection request {res['request_id']} submitted for admin review (Tracking: {res['tracking_id']}).",
                        },
                    )

                # ---------- PORTAL 2: COLLECTION STAFF ACTIONS ----------
                if path.startswith("/api/portal/staff/requests/") and path.endswith("/accept"):
                    sess = self._require_role(conn, {"staff"})
                    if not sess:
                        return
                    req_id = path.split("/")[5]
                    req_row = conn.execute("SELECT * FROM collection_requests WHERE request_id = ?", (req_id,)).fetchone()
                    if not req_row:
                        return self._send_json(404, {"error": "Collection request not found."})
                    if req_row["staff_id"] and req_row["staff_id"] != sess["actor_id"]:
                        return self._send_json(403, {"error": "This request is assigned to another collection staff member."})

                    now = iso_now()
                    conn.execute(
                        "UPDATE collection_requests SET staff_accepted = 1, staff_id = ?, updated_at = ? WHERE request_id = ?",
                        (sess["actor_id"], now, req_id),
                    )
                    trk = conn.execute("SELECT * FROM waste_tracking WHERE request_id = ?", (req_id,)).fetchone()
                    if trk:
                        tl = json.loads(trk["timeline_json"])
                        tl.append({"status": req_row["status"], "time": now[:16], "note": f"Accepted by {sess['actor_name']} ({sess['actor_id']})"})
                        conn.execute("UPDATE waste_tracking SET timeline_json = ?, updated_at = ? WHERE request_id = ?", (json.dumps(tl), now, req_id))
                    conn.commit()
                    return self._send_json(200, {"message": f"Accepted collection assignment {req_id}."})

                if path.startswith("/api/portal/staff/requests/") and path.endswith("/status"):
                    sess = self._require_role(conn, {"staff"})
                    if not sess:
                        return
                    req_id = path.split("/")[5]
                    new_status = (data.get("status") or "").strip()
                    if new_status not in ("Collection Assigned", "Picked Up", "In Transit"):
                        return self._send_json(400, {"error": "Collection stage update must be Collection Assigned, Picked Up, or In Transit."})
                    req_row = conn.execute("SELECT * FROM collection_requests WHERE request_id = ?", (req_id,)).fetchone()
                    if not req_row:
                        return self._send_json(404, {"error": "Collection request not found."})
                    if req_row["staff_id"] and req_row["staff_id"] != sess["actor_id"]:
                        return self._send_json(403, {"error": "Not authorized for another staff member's request."})

                    code, payload = advance_tracking_status(
                        conn, req_id, new_status, (data.get("location_note") or "").strip(), f"{sess['actor_name']} ({sess['actor_id']})"
                    )
                    conn.commit()
                    return self._send_json(code, payload)

                if path == "/api/portal/staff/gps":
                    sess = self._require_role(conn, {"staff"})
                    if not sess:
                        return
                    try:
                        lat = float(data.get("lat"))
                        lng = float(data.get("lng"))
                    except (TypeError, ValueError):
                        return self._send_json(400, {"error": "Valid latitude and longitude coordinates are required."})

                    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lng <= 180.0):
                        return self._send_json(400, {"error": "GPS coordinates out of valid geographic range."})

                    accuracy_m = data.get("accuracy_m")
                    try:
                        accuracy_m = round(float(accuracy_m), 1) if accuracy_m is not None else None
                    except (TypeError, ValueError):
                        accuracy_m = None

                    speed_mps = data.get("speed_mps")
                    try:
                        speed_mps = round(float(speed_mps), 2) if speed_mps is not None else None
                    except (TypeError, ValueError):
                        speed_mps = None

                    heading = data.get("heading")
                    try:
                        heading = round(float(heading), 1) if heading is not None else None
                    except (TypeError, ValueError):
                        heading = None

                    add_timeline = bool(data.get("add_timeline", False))
                    label = (data.get("location_label") or f"Live Device GPS ({lat:.5f}, {lng:.5f})").strip()
                    source = (data.get("gps_source") or "HTML5 Geolocation API").strip()
                    now = iso_now()

                    staff = conn.execute("SELECT * FROM collection_staff WHERE staff_id = ?", (sess["actor_id"],)).fetchone()
                    assigned_veh = staff["assigned_vehicle_id"] if staff else None
                    if assigned_veh:
                        conn.execute(
                            "UPDATE vehicles SET current_lat = ?, current_lng = ?, gps_accuracy_m = ?, gps_updated_at = ? WHERE vehicle_id = ?",
                            (lat, lng, accuracy_m, now, assigned_veh),
                        )

                    req_id = (data.get("request_id") or "").strip() or None
                    conn.execute(
                        """
                        INSERT INTO gps_logs (
                            staff_id, vehicle_id, request_id, lat, lng, accuracy_m,
                            speed_mps, heading, location_label, gps_source, recorded_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (sess["actor_id"], assigned_veh, req_id, lat, lng, accuracy_m, speed_mps, heading, label, source, now),
                    )

                    if req_id:
                        trk = conn.execute("SELECT * FROM waste_tracking WHERE request_id = ?", (req_id,)).fetchone()
                        if trk:
                            tl = json.loads(trk["timeline_json"])
                            if add_timeline:
                                acc_note = f" (±{accuracy_m}m)" if accuracy_m is not None else ""
                                tl.append({"status": trk["status"], "time": now[:16], "note": f"Live GPS ({source}): {lat:.5f}, {lng:.5f}{acc_note}"})
                            conn.execute(
                                """
                                UPDATE waste_tracking
                                SET current_lat = ?, current_lng = ?, location_label = ?, gps_source = ?,
                                    gps_accuracy_m = ?, gps_speed_mps = ?, gps_heading = ?, gps_updated_at = ?,
                                    timeline_json = ?, updated_at = ?
                                WHERE request_id = ?
                                """,
                                (lat, lng, label, source, accuracy_m, speed_mps, heading, now, json.dumps(tl), now, req_id),
                            )
                    else:
                        conn.execute(
                            """
                            UPDATE waste_tracking
                            SET current_lat = ?, current_lng = ?, location_label = ?, gps_source = ?,
                                gps_accuracy_m = ?, gps_speed_mps = ?, gps_heading = ?, gps_updated_at = ?, updated_at = ?
                            WHERE (staff_id = ? OR vehicle_id LIKE ?) AND status IN ('Collection Assigned', 'Picked Up', 'In Transit')
                            """,
                            (lat, lng, label, source, accuracy_m, speed_mps, heading, now, now, sess["actor_id"], f"{assigned_veh or '__NONE__'}%"),
                        )
                    conn.commit()
                    return self._send_json(
                        200,
                        {
                            "message": f"Live GPS updated ({lat:.5f}, {lng:.5f})",
                            "gps": {
                                "lat": lat,
                                "lng": lng,
                                "accuracy_m": accuracy_m,
                                "speed_mps": speed_mps,
                                "heading": heading,
                                "recorded_at": now,
                                "gps_source": source,
                            },
                        },
                    )

                if path.startswith("/api/portal/staff/requests/") and path.endswith("/deliver"):
                    sess = self._require_role(conn, {"staff"})
                    if not sess:
                        return
                    req_id = path.split("/")[5]
                    facility_id = (data.get("facility_id") or "").strip()
                    proof_name = (data.get("proof_name") or "").strip()
                    proof_data = (data.get("proof_data") or "").strip()
                    delivery_notes = (data.get("delivery_notes") or "").strip()

                    if not facility_id or not proof_name:
                        return self._send_json(400, {"error": "Treatment facility selection and delivery proof file are required."})

                    fac = conn.execute("SELECT * FROM treatment_facilities WHERE facility_id = ?", (facility_id,)).fetchone()
                    if not fac:
                        return self._send_json(400, {"error": "Invalid treatment facility selected."})

                    now = iso_now()
                    conn.execute(
                        "UPDATE collection_requests SET status = 'Received at Treatment Facility', facility_id = ?, updated_at = ? WHERE request_id = ?",
                        (facility_id, now, req_id),
                    )
                    trk = conn.execute("SELECT * FROM waste_tracking WHERE request_id = ?", (req_id,)).fetchone()
                    if trk:
                        tl = json.loads(trk["timeline_json"])
                        tl.append(
                            {
                                "status": "Received at Treatment Facility",
                                "time": now[:16],
                                "note": f"Delivered by {sess['actor_name']} to {fac['name']} (Proof: {proof_name}). {delivery_notes}".strip(),
                            }
                        )
                        conn.execute(
                            """
                            UPDATE waste_tracking
                            SET facility_id = ?, facility_name = ?, dest_lat = ?, dest_lng = ?,
                                current_lat = ?, current_lng = ?, location_label = ?,
                                status = 'Received at Treatment Facility',
                                delivery_proof_name = ?, delivery_proof_data = ?, delivery_notes = ?,
                                timeline_json = ?, updated_at = ?
                            WHERE request_id = ?
                            """,
                            (
                                fac["facility_id"],
                                fac["name"],
                                fac["lat"],
                                fac["lng"],
                                fac["lat"],
                                fac["lng"],
                                f"{fac['name']} Weighbridge",
                                proof_name,
                                proof_data[:300_000] if proof_data else None,
                                delivery_notes,
                                json.dumps(tl),
                                now,
                                req_id,
                            ),
                        )
                    conn.commit()
                    return self._send_json(200, {"message": f"Delivery confirmed at {fac['name']} with proof '{proof_name}'."})

                # ---------- PORTAL 3: SYSTEM ADMIN ACTIONS ----------
                if path.startswith("/api/portal/admin/hospitals/") and path.endswith("/review"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    hosp_id = path.split("/")[5]
                    decision = (data.get("approval_status") or "").strip()
                    if decision not in ("Approved", "Rejected", "Pending"):
                        return self._send_json(400, {"error": "Invalid hospital approval status."})
                    if not conn.execute("SELECT id FROM hospitals WHERE hospital_id = ?", (hosp_id,)).fetchone():
                        return self._send_json(404, {"error": "Hospital not found."})
                    conn.execute("UPDATE hospitals SET approval_status = ? WHERE hospital_id = ?", (decision, hosp_id))
                    conn.commit()
                    return self._send_json(200, {"message": f"Hospital {hosp_id} marked as {decision}."})

                if path == "/api/portal/admin/staff":
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    name = (data.get("name") or "").strip()
                    email = (data.get("email") or "").strip().lower()
                    phone = (data.get("phone") or "").strip()
                    license_no = (data.get("license_no") or "").strip()
                    assigned_vehicle_id = (data.get("assigned_vehicle_id") or "").strip() or None
                    password = (data.get("password") or "Staff@123").strip()

                    if not name or not email or not phone or not license_no or len(password) < 6:
                        return self._send_json(400, {"error": "Name, valid email, phone, license no, and password (6+ chars) are required."})
                    if conn.execute("SELECT id FROM collection_staff WHERE LOWER(email) = LOWER(?)", (email,)).fetchone():
                        return self._send_json(409, {"error": "A staff account with this email already exists."})

                    staff_id = next_code(conn, "collection_staff", "staff_id", "STF-2026-", 1)
                    now = iso_now()
                    conn.execute(
                        """
                        INSERT INTO collection_staff (
                            staff_id, name, email, phone, license_no, assigned_vehicle_id, status, password_hash, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?, ?)
                        """,
                        (staff_id, name, email, phone, license_no, assigned_vehicle_id, hash_password(password), now),
                    )
                    if assigned_vehicle_id:
                        conn.execute("UPDATE vehicles SET assigned_staff_id = ? WHERE vehicle_id = ?", (staff_id, assigned_vehicle_id))
                    conn.commit()
                    return self._send_json(201, {"staff_id": staff_id, "message": f"Collection staff {staff_id} ({name}) created."})

                if path == "/api/portal/admin/vehicles":
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    reg_no = (data.get("registration_no") or "").strip().upper()
                    driver_name = (data.get("driver_name") or "").strip()
                    driver_phone = (data.get("driver_phone") or "").strip()
                    driver_license = (data.get("driver_license") or "").strip()
                    schedule_note = (data.get("schedule_note") or "08:00 AM - 06:00 PM Daily").strip()
                    try:
                        capacity = int(data.get("capacity_kg") or 500)
                    except (TypeError, ValueError):
                        capacity = 500
                    if not reg_no or not driver_name or not driver_phone or not driver_license:
                        return self._send_json(400, {"error": "Vehicle registration, driver name, phone, and license are required."})

                    veh_id = next_code(conn, "vehicles", "vehicle_id", "VH-", 101)
                    # format VH-106 instead of VH-0106
                    existing_nums = [int(m.group(1)) for r in conn.execute("SELECT vehicle_id FROM vehicles").fetchall() if (m := re.search(r"(\d+)$", r[0]))]
                    veh_id = f"VH-{max(existing_nums, default=100) + 1}"
                    conn.execute(
                        """
                        INSERT INTO vehicles (
                            vehicle_id, registration_no, driver_name, driver_phone, driver_license,
                            capacity_kg, status, current_lat, current_lng, assigned_staff_id, schedule_note
                        ) VALUES (?, ?, ?, ?, ?, ?, 'Available', 28.6139, 77.2090, ?, ?)
                        """,
                        (veh_id, reg_no, driver_name, driver_phone, driver_license, capacity, (data.get("assigned_staff_id") or "").strip() or None, schedule_note),
                    )
                    conn.commit()
                    return self._send_json(201, {"vehicle_id": veh_id, "message": f"Vehicle {veh_id} ({reg_no}) added to fleet."})

                if path == "/api/portal/admin/facilities":
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    name = (data.get("name") or "").strip()
                    address = (data.get("address") or "").strip()
                    city = (data.get("city") or "").strip()
                    state = (data.get("state") or "").strip()
                    contact = (data.get("contact_person") or "").strip()
                    phone = (data.get("phone") or "").strip()
                    auth_no = (data.get("authorization_no") or "").strip()
                    if not name or not address or not city or not state or not contact or not phone or not auth_no:
                        return self._send_json(400, {"error": "All treatment facility fields are required."})

                    if conn.execute("SELECT id FROM treatment_facilities WHERE LOWER(authorization_no) = LOWER(?)", (auth_no,)).fetchone():
                        return self._send_json(409, {"error": "Authorization number already registered."})

                    cnt = conn.execute("SELECT COUNT(*) FROM treatment_facilities").fetchone()[0] + 1
                    fac_id = f"CBWTF-{state[:3].upper()}-{cnt:02d}"
                    lat, lng = city_coords(city, state)
                    conn.execute(
                        """
                        INSERT INTO treatment_facilities (
                            facility_id, name, address, city, state, contact_person, phone,
                            authorization_no, lat, lng, status, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Operational', ?)
                        """,
                        (fac_id, name, address, city, state, contact, phone, auth_no, lat, lng, iso_now()),
                    )
                    conn.commit()
                    return self._send_json(201, {"facility_id": fac_id, "message": f"Treatment facility {fac_id} added."})

                if path.startswith("/api/portal/admin/requests/") and path.endswith("/review"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    req_id = path.split("/")[5]
                    decision = (data.get("approval_status") or "").strip()
                    if decision not in ("Approved", "Rejected"):
                        return self._send_json(400, {"error": "Decision must be Approved or Rejected."})
                    now = iso_now()
                    if decision == "Rejected":
                        conn.execute(
                            "UPDATE collection_requests SET approval_status = 'Rejected', status = 'Rejected', updated_at = ? WHERE request_id = ?",
                            (now, req_id),
                        )
                        trk = conn.execute("SELECT * FROM waste_tracking WHERE request_id = ?", (req_id,)).fetchone()
                        if trk:
                            tl = json.loads(trk["timeline_json"])
                            tl.append({"status": "Rejected", "time": now[:16], "note": f"Request rejected by {sess['actor_name']}"})
                            conn.execute("UPDATE waste_tracking SET status = 'Rejected', timeline_json = ?, updated_at = ? WHERE request_id = ?", (json.dumps(tl), now, req_id))
                    else:
                        conn.execute("UPDATE collection_requests SET approval_status = 'Approved', updated_at = ? WHERE request_id = ?", (now, req_id))
                    conn.commit()
                    return self._send_json(200, {"message": f"Collection request {req_id} marked as {decision}."})

                if path.startswith("/api/portal/admin/requests/") and path.endswith("/assign"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    req_id = path.split("/")[5]
                    code, payload = assign_request_resources(
                        conn, req_id, (data.get("vehicle_id") or "").strip(), (data.get("staff_id") or "").strip() or None, sess["actor_name"]
                    )
                    conn.commit()
                    return self._send_json(code, payload)

                if path.startswith("/api/portal/admin/tracking/") and path.endswith("/complete"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    trk_id = path.split("/")[5]
                    trk = conn.execute("SELECT * FROM waste_tracking WHERE tracking_id = ?", (trk_id,)).fetchone()
                    if not trk:
                        return self._send_json(404, {"error": "Tracking manifest not found."})
                    code, payload = advance_tracking_status(
                        conn,
                        trk["request_id"],
                        "Treatment Completed",
                        (data.get("note") or f"Treatment verified & certificate issued at {trk['facility_name']}").strip(),
                        f"{sess['actor_name']} (Treatment Oversight)",
                    )
                    conn.commit()
                    return self._send_json(code, payload)

                return self._send_json(404, {"error": "Endpoint not found"})
            finally:
                conn.close()

    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        try:
            data = self._read_json()
        except Exception:
            return self._send_json(400, {"error": "Invalid JSON payload"})

        with DB_LOCK:
            conn = get_db()
            try:
                if path == "/api/portal/hospital/profile":
                    sess = self._require_role(conn, {"hospital"})
                    if not sess:
                        return
                    hid = sess["actor_id"]
                    contact_person = (data.get("contact_person") or "").strip()
                    phone = (data.get("phone") or "").strip()
                    email = (data.get("email") or "").strip()
                    address = (data.get("address") or "").strip()
                    if not contact_person or not phone or not email or not address:
                        return self._send_json(400, {"error": "Contact person, phone, email, and address are required."})
                    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                        return self._send_json(400, {"error": "Please enter a valid email address."})

                    conn.execute(
                        "UPDATE hospitals SET contact_person = ?, phone = ?, email = ?, address = ? WHERE hospital_id = ?",
                        (contact_person, phone, email, address, hid),
                    )
                    conn.execute("UPDATE sessions SET email = ? WHERE actor_id = ? AND role = 'hospital'", (email, hid))
                    conn.commit()
                    updated = sanitize_hospital(conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (hid,)).fetchone())
                    return self._send_json(200, {"profile": updated, "message": "Hospital contact profile updated."})

                if path.startswith("/api/hospitals/"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    hosp_id = path.split("/")[3]
                    errors = validate_hospital_payload(data)
                    if errors:
                        return self._send_json(400, {"error": "Validation failed", "fields": errors})

                    existing = conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (hosp_id,)).fetchone()
                    if not existing:
                        return self._send_json(404, {"error": "Hospital not found."})

                    reg_no = data["registration_number"].strip()
                    if conn.execute(
                        "SELECT id FROM hospitals WHERE LOWER(registration_number) = LOWER(?) AND hospital_id != ?",
                        (reg_no, hosp_id),
                    ).fetchone():
                        return self._send_json(409, {"error": "Duplicate registration number."})

                    lat, lng = city_coords(data["city"], data["state"])
                    conn.execute(
                        """
                        UPDATE hospitals
                        SET name = ?, address = ?, city = ?, state = ?,
                            contact_person = ?, phone = ?, email = ?,
                            registration_number = ?, lat = ?, lng = ?
                        WHERE hospital_id = ?
                        """,
                        (
                            data["name"].strip(),
                            data["address"].strip(),
                            data["city"].strip(),
                            data["state"].strip(),
                            data["contact_person"].strip(),
                            data["phone"].strip(),
                            data["email"].strip(),
                            reg_no,
                            lat,
                            lng,
                            hosp_id,
                        ),
                    )
                    conn.execute("UPDATE collection_requests SET hospital_name = ? WHERE hospital_id = ?", (data["name"].strip(), hosp_id))
                    conn.execute("UPDATE waste_tracking SET hospital_name = ? WHERE hospital_id = ?", (data["name"].strip(), hosp_id))
                    conn.commit()
                    updated = sanitize_hospital(conn.execute("SELECT * FROM hospitals WHERE hospital_id = ?", (hosp_id,)).fetchone())
                    return self._send_json(200, {"hospital": updated, "message": f"Hospital {hosp_id} updated."})

                return self._send_json(404, {"error": "Endpoint not found"})
            finally:
                conn.close()

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path

        with DB_LOCK:
            conn = get_db()
            try:
                if path.startswith("/api/hospitals/"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    hosp_id = path.split("/")[3]
                    if not conn.execute("SELECT id FROM hospitals WHERE hospital_id = ?", (hosp_id,)).fetchone():
                        return self._send_json(404, {"error": "Hospital not found."})
                    conn.execute("DELETE FROM hospitals WHERE hospital_id = ?", (hosp_id,))
                    conn.commit()
                    return self._send_json(200, {"message": f"Hospital {hosp_id} removed from registry."})

                if path.startswith("/api/portal/admin/staff/"):
                    sess = self._require_role(conn, {"admin"})
                    if not sess:
                        return
                    staff_id = path.split("/")[5]
                    if not conn.execute("SELECT id FROM collection_staff WHERE staff_id = ?", (staff_id,)).fetchone():
                        return self._send_json(404, {"error": "Collection staff account not found."})
                    conn.execute("UPDATE vehicles SET assigned_staff_id = NULL WHERE assigned_staff_id = ?", (staff_id,))
                    conn.execute("DELETE FROM collection_staff WHERE staff_id = ?", (staff_id,))
                    conn.execute("DELETE FROM sessions WHERE actor_id = ? AND role = 'staff'", (staff_id,))
                    conn.commit()
                    return self._send_json(200, {"message": f"Collection staff account {staff_id} deleted."})

                return self._send_json(404, {"error": "Endpoint not found"})
            finally:
                conn.close()


def ensure_tls_cert():
    CERTS_DIR.mkdir(parents=True, exist_ok=True)
    cert_path = CERTS_DIR / "cert.pem"
    key_path = CERTS_DIR / "key.pem"
    if cert_path.is_file() and key_path.is_file():
        return cert_path, key_path

    openssl_bin = shutil.which("openssl")
    if not openssl_bin:
        git_openssl = Path(r"C:\Program Files\Git\usr\bin\openssl.exe")
        if git_openssl.is_file():
            openssl_bin = str(git_openssl)
    if not openssl_bin:
        return None, None

    cfg_path = CERTS_DIR / "openssl.cnf"
    cfg_path.write_text(
        """[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
CN = localhost

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
""",
        encoding="utf-8",
    )
    try:
        subprocess.run(
            [
                openssl_bin,
                "req",
                "-x509",
                "-nodes",
                "-days",
                "365",
                "-newkey",
                "rsa:2048",
                "-keyout",
                str(key_path),
                "-out",
                str(cert_path),
                "-config",
                str(cfg_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return cert_path, key_path
    except Exception:
        return None, None


def run_server(port=8080, https_port=8443):
    init_db()
    http_server = ThreadingHTTPServer(("127.0.0.1", port), BioWasteHandler)

    cert_path, key_path = ensure_tls_cert()
    https_server = None
    if cert_path and key_path:
        try:
            https_server = ThreadingHTTPServer(("127.0.0.1", https_port), BioWasteHandler)
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(certfile=str(cert_path), keyfile=str(key_path))
            https_server.socket = ctx.wrap_socket(https_server.socket, server_side=True)
            t_https = threading.Thread(target=https_server.serve_forever, daemon=True)
            t_https.start()
            print(f"Smart Medical Waste HTTPS Server running at https://127.0.0.1:{https_port} (HTTPS Geolocation enabled)")
        except Exception as exc:
            print(f"HTTPS setup skipped ({exc}); continuing on HTTP.")

    print(f"Smart Medical Waste HTTP Server running at http://127.0.0.1:{port}")
    http_server.serve_forever()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8080))
    https_port = int(os.environ.get("HTTPS_PORT", 8443))
    run_server(port, https_port)
