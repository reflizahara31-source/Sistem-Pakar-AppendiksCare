"""Lapisan data SQLite untuk sistem pakar apendisitis (Streamlit)."""

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from knowledge_base import INITIAL_DISEASES, INITIAL_FACTS, INITIAL_RULES

DB_PATH = Path(__file__).resolve().parent / "appendisitis.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=bytes.fromhex(salt_hex),
        n=16384,
        r=8,
        p=1,
    )
    return f"{salt_hex}:{dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, expected_hex = stored_hash.split(":", 1)
        computed = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=16384,
            r=8,
            p=1,
        )
        return hmac.compare_digest(computed.hex(), expected_hex)
    except Exception:
        return False


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin', 'doctor')),
            specialty TEXT DEFAULT '',
            password_hash TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            mr_number TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            age INTEGER NOT NULL,
            gender TEXT NOT NULL,
            phone TEXT NOT NULL,
            address TEXT DEFAULT '',
            medical_history TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS facts (
            code TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            fact_type TEXT NOT NULL,
            cf_expert REAL,
            description TEXT NOT NULL,
            group_label TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS diseases (
            code TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            urgency TEXT NOT NULL,
            urgency_rank INTEGER NOT NULL,
            recommendation TEXT NOT NULL,
            clinical_note TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS rules (
            code TEXT PRIMARY KEY,
            disease_code TEXT NOT NULL,
            positive_premises TEXT NOT NULL,
            negative_premises TEXT NOT NULL,
            description TEXT NOT NULL,
            eval_order INTEGER NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS consultations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            consult_code TEXT UNIQUE NOT NULL,
            patient_id INTEGER NOT NULL,
            selected_facts_json TEXT NOT NULL,
            primary_disease_code TEXT NOT NULL,
            primary_disease_name TEXT NOT NULL,
            urgency TEXT NOT NULL,
            cf_interview REAL NOT NULL,
            cf_uniform REAL NOT NULL,
            result_json TEXT NOT NULL,
            review_status TEXT NOT NULL DEFAULT 'Menunggu Tinjauan',
            doctor_notes TEXT DEFAULT '',
            reviewed_by TEXT DEFAULT '',
            reviewed_at TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(patient_id) REFERENCES patients(id)
        )
        """
    )

    # Seed knowledge base if empty
    if cur.execute("SELECT COUNT(*) FROM facts").fetchone()[0] == 0:
        for f in INITIAL_FACTS:
            cur.execute(
                """
                INSERT INTO facts (code, name, category, fact_type, cf_expert, description, group_label)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f["code"],
                    f["name"],
                    f["category"],
                    f["fact_type"],
                    f["cf_expert"],
                    f["description"],
                    f["group_label"],
                ),
            )

    if cur.execute("SELECT COUNT(*) FROM diseases").fetchone()[0] == 0:
        for d in INITIAL_DISEASES:
            cur.execute(
                """
                INSERT INTO diseases (code, name, urgency, urgency_rank, recommendation, clinical_note)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    d["code"],
                    d["name"],
                    d["urgency"],
                    d["urgency_rank"],
                    d["recommendation"],
                    d["clinical_note"],
                ),
            )

    if cur.execute("SELECT COUNT(*) FROM rules").fetchone()[0] == 0:
        for r in INITIAL_RULES:
            cur.execute(
                """
                INSERT INTO rules (code, disease_code, positive_premises, negative_premises, description, eval_order)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    r["code"],
                    r["disease_code"],
                    json.dumps(r["positive_premises"]),
                    json.dumps(r["negative_premises"]),
                    r["description"],
                    r["eval_order"],
                ),
            )

    conn.commit()
    conn.close()


def has_any_admin() -> bool:
    conn = get_connection()
    count = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0]
    conn.close()
    return count > 0


def bootstrap_initial_staff(
    admin_username: str,
    admin_name: str,
    admin_password: str,
    doctor_username: Optional[str] = None,
    doctor_name: Optional[str] = None,
    doctor_password: Optional[str] = None,
) -> Tuple[bool, str]:
    if has_any_admin():
        return False, "Akun administrator awal sudah diaktifkan."
    conn = get_connection()
    now = datetime.now().isoformat(timespec="seconds")
    try:
        conn.execute(
            """
            INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
            VALUES (?, ?, 'admin', 'Administrator Sistem', ?, 1, ?)
            """,
            (admin_username.strip().lower(), admin_name.strip(), hash_password(admin_password), now),
        )
        if doctor_username and doctor_name and doctor_password:
            conn.execute(
                """
                INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
                VALUES (?, ?, 'doctor', 'Dokter Umum / Bedah', ?, 1, ?)
                """,
                (doctor_username.strip().lower(), doctor_name.strip(), hash_password(doctor_password), now),
            )
        conn.commit()
        return True, "Akun staf berhasil dibuat."
    except sqlite3.IntegrityError as exc:
        return False, f"Username sudah digunakan: {exc}"
    finally:
        conn.close()


def authenticate_user(username: str, password: str) -> Optional[Dict[str, Any]]:
    uname = username.strip().lower()
    env_pass = os.environ.get("ADMIN_PASSCODE", "")
    if uname == "admin" and env_pass and hmac.compare_digest(password, env_pass):
        return {
            "id": 0,
            "username": "admin",
            "full_name": "Administrator Utama",
            "role": "admin",
            "specialty": "Administrator Sistem",
        }
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM users WHERE username = ? AND is_active = 1", (uname,)
    ).fetchone()
    conn.close()
    if row and verify_password(password, row["password_hash"]):
        return dict(row)
    return None


def create_user(
    username: str, full_name: str, role: str, specialty: str, password: str
) -> Tuple[bool, str]:
    conn = get_connection()
    now = datetime.now().isoformat(timespec="seconds")
    try:
        conn.execute(
            """
            INSERT INTO users (username, full_name, role, specialty, password_hash, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (
                username.strip().lower(),
                full_name.strip(),
                role,
                specialty.strip(),
                hash_password(password),
                now,
            ),
        )
        conn.commit()
        return True, "Akun berhasil ditambahkan."
    except sqlite3.IntegrityError:
        return False, "Username sudah terdaftar."
    finally:
        conn.close()


def list_users() -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute(
        "SELECT id, username, full_name, role, specialty, is_active, created_at FROM users ORDER BY id ASC"
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def toggle_user_active(user_id: int, is_active: int) -> None:
    conn = get_connection()
    conn.execute("UPDATE users SET is_active = ? WHERE id = ?", (is_active, user_id))
    conn.commit()
    conn.close()


def register_patient(
    full_name: str,
    age: int,
    gender: str,
    phone: str,
    address: str,
    medical_history: str,
    mr_number: Optional[str] = None,
) -> Dict[str, Any]:
    conn = get_connection()
    now = datetime.now()
    code = (
        mr_number.strip().upper()
        if mr_number and mr_number.strip()
        else f"RM-{now.strftime('%y%m%d')}-{secrets.token_hex(2).upper()}"
    )
    conn.execute(
        """
        INSERT INTO patients (mr_number, full_name, age, gender, phone, address, medical_history, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            code,
            full_name.strip(),
            int(age),
            gender,
            phone.strip(),
            address.strip(),
            medical_history.strip(),
            now.isoformat(timespec="seconds"),
        ),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM patients WHERE mr_number = ?", (code,)).fetchone()
    conn.close()
    return dict(row)


def list_patients(query: str = "") -> List[Dict[str, Any]]:
    conn = get_connection()
    if query.strip():
        like = f"%{query.strip()}%"
        rows = conn.execute(
            "SELECT * FROM patients WHERE mr_number LIKE ? OR full_name LIKE ? OR phone LIKE ? ORDER BY id DESC",
            (like, like, like),
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM patients ORDER BY id DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_knowledge_base() -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    conn = get_connection()
    facts = [dict(r) for r in conn.execute("SELECT * FROM facts ORDER BY code ASC").fetchall()]
    diseases = [
        dict(r) for r in conn.execute("SELECT * FROM diseases ORDER BY urgency_rank ASC").fetchall()
    ]
    rules_raw = conn.execute("SELECT * FROM rules ORDER BY eval_order ASC").fetchall()
    rules = []
    for r in rules_raw:
        d = dict(r)
        d["positive_premises"] = json.loads(d["positive_premises"])
        d["negative_premises"] = json.loads(d["negative_premises"])
        rules.append(d)
    conn.close()
    return facts, diseases, rules


def update_fact_cf(code: str, cf_expert: Optional[float]) -> None:
    conn = get_connection()
    conn.execute("UPDATE facts SET cf_expert = ? WHERE code = ?", (cf_expert, code))
    conn.commit()
    conn.close()


def save_consultation(
    patient_id: int, selected_facts: Dict[str, float], result: Dict[str, Any]
) -> Dict[str, Any]:
    conn = get_connection()
    now = datetime.now()
    consult_code = f"KNS-{now.strftime('%y%m%d')}-{secrets.token_hex(2).upper()}"
    primary = result["primary"]
    conn.execute(
        """
        INSERT INTO consultations (
            consult_code, patient_id, selected_facts_json,
            primary_disease_code, primary_disease_name, urgency,
            cf_interview, cf_uniform, result_json, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            consult_code,
            patient_id,
            json.dumps(selected_facts),
            primary["disease_code"],
            primary["disease_name"],
            primary["urgency"],
            primary["cf_interview"],
            primary["cf_uniform"],
            json.dumps(result),
            now.isoformat(timespec="seconds"),
        ),
    )
    conn.commit()
    row = conn.execute(
        "SELECT * FROM consultations WHERE consult_code = ?", (consult_code,)
    ).fetchone()
    conn.close()
    return dict(row)


def list_consultations(urgency_filter: str = "Semua") -> List[Dict[str, Any]]:
    conn = get_connection()
    sql = """
        SELECT c.*, p.mr_number, p.full_name AS patient_name, p.age, p.gender, p.phone
        FROM consultations c
        JOIN patients p ON p.id = c.patient_id
    """
    params: Tuple[Any, ...] = ()
    if urgency_filter != "Semua":
        sql += " WHERE c.urgency = ?"
        params = (urgency_filter,)
    sql += " ORDER BY c.id DESC"
    rows = conn.execute(sql, params).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def update_consultation_review(
    consult_id: int, review_status: str, doctor_notes: str, reviewer_name: str
) -> None:
    conn = get_connection()
    now = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        """
        UPDATE consultations
        SET review_status = ?, doctor_notes = ?, reviewed_by = ?, reviewed_at = ?
        WHERE id = ?
        """,
        (review_status, doctor_notes.strip(), reviewer_name, now, consult_id),
    )
    conn.commit()
    conn.close()
