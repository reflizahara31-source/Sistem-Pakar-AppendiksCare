"""ApendiksCare — Sistem Pakar Penapisan Awal Penyakit Apendisitis (Streamlit)."""

import json
from typing import Dict

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from database import (
    authenticate_user,
    bootstrap_initial_staff,
    create_user,
    get_knowledge_base,
    has_any_admin,
    init_db,
    list_consultations,
    list_patients,
    list_users,
    register_patient,
    save_consultation,
    toggle_user_active,
    update_consultation_review,
    update_fact_cf,
)
from inference import evaluate_inference
from knowledge_base import PAPER_SCENARIOS

st.set_page_config(
    page_title="ApendiksCare — Sistem Pakar Apendisitis",
    page_icon="🩺",
    layout="wide",
    initial_sidebar_state="expanded",
)

init_db()

# Custom modern clinical CSS theme
st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
    html, body, [class*="css"] {
        font-family: 'DM Sans', sans-serif;
        color: #0F172A;
    }
    h1, h2, h3, h4 {
        font-family: 'Plus Jakarta Sans', sans-serif !important;
        letter-spacing: -0.02em;
    }
    .stApp {
        background-color: #F8FAFC;
    }
    .clinical-card {
        background: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 12px;
        padding: 1.25rem 1.5rem;
        margin-bottom: 1rem;
    }
    .kpi-box {
        background: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 10px;
        padding: 1rem 1.25rem;
    }
    .kpi-label {
        font-size: 0.8rem;
        color: #64748B;
        font-weight: 500;
        margin-bottom: 0.25rem;
    }
    .kpi-value {
        font-family: 'JetBrains Mono', monospace;
        font-size: 1.65rem;
        font-weight: 700;
        color: #0F172A;
    }
    .urgency-banner {
        border-radius: 10px;
        padding: 1rem 1.25rem;
        border: 1px solid;
        margin-bottom: 1rem;
    }
    </style>
    """,
    unsafe_allow_html=True,
)

URGENCY_STYLES = {
    "Darurat CITO": ("#FEF2F2", "#DC2626", "#991B1B"),
    "Darurat sedang": ("#FFFBEB", "#D97706", "#92400E"),
    "Rutin/terjadwal": ("#F0F9FF", "#0284C7", "#075985"),
    "Rutin/ringan": ("#EEF2FF", "#4F46E5", "#3730A3"),
    "Rutin/evaluasi": ("#EEF2FF", "#4F46E5", "#3730A3"),
    "Normal": ("#F0FDF4", "#16A34A", "#166534"),
}

CF_LABELS = {
    0.2: "0.2 — Tidak Yakin",
    0.4: "0.4 — Sedikit Yakin",
    0.6: "0.6 — Cukup Yakin",
    0.8: "0.8 — Yakin",
    0.9: "0.9 — Sangat Yakin",
    1.0: "1.0 — Pasti",
}

if "user" not in st.session_state:
    st.session_state.user = None
if "active_patient" not in st.session_state:
    st.session_state.active_patient = None
if "last_result" not in st.session_state:
    st.session_state.last_result = None


def render_education_page() -> None:
    st.title("ApendiksCare: Sistem Pakar Penapisan Awal Apendisitis")
    st.caption(
        "Berbasis Pengetahuan Klinis · Metode Forward Chaining & Certainty Factor · "
        "Referensi Penelitian Refli Zahara Sikin dkk. (Puskesmas Tanah Tinggi, Kota Binjai)"
    )

    col_intro, col_alert = st.columns([2, 1])
    with col_intro:
        st.markdown(
            """
            <div class="clinical-card">
            <h3>Apa Itu Penyakit Apendisitis (Usus Buntu)?</h3>
            <p><strong>Apendisitis</strong> adalah peradangan pada <em>apendiks vermiformis</em> (umbai cacing)
            yang merupakan salah satu penyebab nyeri perut akut paling sering memerlukan tindakan bedah.
            Peradangan umumnya diawali oleh sumbatan lumen apendiks akibat <strong>fekalit</strong> (tinja mengeras),
            <strong>pembengkakan jaringan limfoid</strong> (sering pada anak/remaja), benda asing, atau parasit,
            yang memicu peningkatan tekanan intraluminal, gangguan aliran darah, dan infeksi bakteri.</p>
            <p><strong>Mengapa sering terlambat dikenali?</strong> Pada fase awal, nyeri dirasakan tumpul di area
            <strong>ulu hati atau sekitar pusar</strong> (nyeri viseral) sehingga kerap disalahartikan sebagai sakit maag
            dan diobati sendiri dengan antasida. Seiring peradangan mengenai peritoneum parietal, nyeri berpindah dan
            menetap tajam di <strong>perut kanan bawah (titik McBurney)</strong>.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with col_alert:
        st.markdown(
            """
            <div class="urgency-banner" style="background:#FEF2F2;border-color:#FCA5A5;color:#991B1B;">
            <h4 style="margin-top:0;color:#991B1B;">Tanda Bahaya Segera ke IGD</h4>
            <ul style="padding-left:1.1rem;margin-bottom:0;">
              <li>Nyeri tajam menetap di titik McBurney (kanan bawah)</li>
              <li>Perut terasa keras dan kaku seperti papan (<em>defans muskular</em>)</li>
              <li>Demam tinggi (&gt; 38,5 °C) &amp; nadi cepat</li>
              <li>Nyeri tekan atau nyeri lepas yang hebat</li>
            </ul>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.subheader("Klasifikasi Klinis & Diagnosis Banding")
    _, diseases, _ = get_knowledge_base()
    df_dis = pd.DataFrame(
        [
            {
                "Kode": d["code"],
                "Kesimpulan": d["name"],
                "Tingkat Urgensi": d["urgency"],
                "Rekomendasi Tindakan": d["recommendation"],
            }
            for d in diseases
        ]
    )
    st.dataframe(df_dis, use_container_width=True, hide_index=True)

    c1, c2 = st.columns(2)
    with c1:
        st.markdown(
            """
            <div class="clinical-card">
            <h4>Pemeriksaan Fisik Kunci</h4>
            <ul>
              <li><strong>Titik McBurney:</strong> Nyeri tekan/lepas pada 1/3 lateral garis pusar–SIAS kanan.</li>
              <li><strong>Tanda Rovsing:</strong> Nyeri kanan bawah muncul saat perut kiri bawah ditekan.</li>
              <li><strong>Tanda Psoas &amp; Obturator:</strong> Nyeri saat paha diekstensikan atau panggul diputar ke dalam.</li>
              <li><strong>Defans Muskular:</strong> Dinding perut kaku seperti papan menandakan risiko perforasi.</li>
            </ul>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with c2:
        st.markdown(
            """
            <div class="clinical-card">
            <h4>Metode Forward Chaining &amp; Certainty Factor</h4>
            <p>Sistem mengevaluasi <strong>16 fakta</strong> (11 gejala klinis, 3 faktor penyebab, 2 penanda diagnosis banding)
            terhadap <strong>5 aturan IF-THEN</strong>. Setiap premis dihitung nilai kepastiannya:</p>
            <p><code>CF_E = CF_pakar × CF_user</code></p>
            <p>Kemudian digabungkan secara sekuensial: <code>CF_comb = CF₁ + CF₂ × (1 − CF₁)</code>.
            Untuk keselamatan pasien (perbaikan konflik aturan), aturan yang terpenuhi diprioritaskan berdasarkan
            <strong>tingkat urgensi medis terlebih dahulu</strong>, baru diikuti nilai CF.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.info(
        "Disclaimer Medis: Sistem ini merupakan alat bantu penapisan awal (screening) berbasis pengetahuan pakar dan "
        "tidak menggantikan pemeriksaan klinis langsung, skor Alvarado laboratorium, maupun pencitraan USG/CT-scan oleh dokter."
    )


def render_patient_registration() -> None:
    st.title("Pendaftaran Pasien")
    st.write("Daftarkan identitas pasien sebelum memulai konsultasi mandiri agar riwayat tercatat dalam rekam medis.")

    col_form, col_list = st.columns([1.1, 1])
    with col_form:
        with st.form("form_register_patient"):
            full_name = st.text_input("Nama Lengkap Pasien *")
            c1, c2 = st.columns(2)
            with c1:
                age = st.number_input("Usia (Tahun) *", min_value=1, max_value=120, value=25)
            with c2:
                gender = st.selectbox("Jenis Kelamin *", ["Laki-laki", "Perempuan"])
            c3, c4 = st.columns(2)
            with c3:
                phone = st.text_input("Nomor Telepon / WhatsApp *")
            with c4:
                mr_custom = st.text_input("No. Rekam Medis (Opsional)", placeholder="Otomatis jika dikosongkan")
            address = st.text_area("Alamat Domisili", height=70)
            history = st.text_area("Riwayat Penyakit / Alergi Obat", height=70)
            submitted = st.form_submit_button("Simpan & Lanjutkan ke Konsultasi", type="primary")

            if submitted:
                if not full_name.strip() or not phone.strip():
                    st.error("Nama lengkap dan nomor telepon wajib diisi.")
                else:
                    patient = register_patient(
                        full_name, int(age), gender, phone, address, history, mr_custom
                    )
                    st.session_state.active_patient = patient
                    st.success(
                        f"Pasien **{patient['full_name']}** terdaftar dengan No. RM `{patient['mr_number']}`. "
                        "Silakan buka menu **Konsultasi Mandiri** di sidebar."
                    )

    with col_list:
        st.subheader("Pilih Pasien Terdaftar")
        search = st.text_input("Cari Nama / No. RM / Telepon", placeholder="Ketik kata kunci...")
        patients = list_patients(search)
        if not patients:
            st.info("Belum ada data pasien terdaftar.")
        else:
            for p in patients[:8]:
                with st.container(border=True):
                    c_a, c_b = st.columns([3, 1.3])
                    with c_a:
                        st.markdown(f"**{p['full_name']}** · `{p['mr_number']}`")
                        st.caption(f"{p['age']} th · {p['gender']} · {p['phone']}")
                    with c_b:
                        if st.button("Pilih", key=f"sel_p_{p['id']}", use_container_width=True):
                            st.session_state.active_patient = p
                            st.success(f"Pasien aktif: {p['full_name']}")


def render_consultation_page() -> None:
    st.title("Konsultasi Mandiri Apendisitis")

    patient = st.session_state.active_patient
    if not patient:
        st.warning("Belum ada pasien aktif dipilih. Pilih pasien terdaftar atau daftar pasien baru di bawah ini.")
        patients = list_patients()
        if patients:
            options = {f"{p['full_name']} ({p['mr_number']})": p for p in patients}
            chosen = st.selectbox("Pilih Pasien Terdaftar", list(options.keys()))
            if st.button("Gunakan Pasien Ini", type="primary"):
                st.session_state.active_patient = options[chosen]
                st.rerun()
        return

    st.info(
        f"Pasien Aktif: **{patient['full_name']}** · No. RM: `{patient['mr_number']}` · "
        f"{patient['age']} tahun ({patient['gender']})"
    )

    facts, diseases, rules = get_knowledge_base()

    # Preset Skenario Uji dari Jurnal
    with st.expander("Simulasi Cepat Skenario Pengujian Jurnal (Opsional untuk Akademik/Dokter)"):
        sc_cols = st.columns(len(PAPER_SCENARIOS))
        for idx, (sc_key, sc_data) in enumerate(PAPER_SCENARIOS.items()):
            with sc_cols[idx]:
                if st.button(f"Muat Skenario {sc_key}", key=f"preset_{sc_key}", use_container_width=True):
                    for f in facts:
                        code = f["code"]
                        if code in sc_data["facts"]:
                            st.session_state[f"chk_{code}"] = True
                            st.session_state[f"cf_{code}"] = sc_data["facts"][code]
                        else:
                            st.session_state[f"chk_{code}"] = False
                            st.session_state[f"cf_{code}"] = 0.8
                    st.toast(f"Skenario {sc_key} dimuat.")

    groups = [
        "Keluhan Nyeri & Lokasi",
        "Gejala Penyerta & Demam",
        "Pemeriksaan Fisik & Tanda Darurat",
        "Faktor Penyebab & Diagnosis Banding",
    ]

    selected_inputs: Dict[str, float] = {}
    for group in groups:
        st.subheader(group)
        group_facts = [f for f in facts if f["group_label"] == group]
        for f in group_facts:
            code = f["code"]
            with st.container(border=True):
                c_chk, c_desc, c_cf = st.columns([1.8, 2.2, 1.5])
                with c_chk:
                    checked = st.checkbox(
                        f"**{code}** — {f['name']}",
                        key=f"chk_{code}",
                    )
                with c_desc:
                    cf_exp_txt = f"CF Pakar: {f['cf_expert']}" if f["cf_expert"] is not None else "Info / Banding"
                    st.caption(f"{f['category']} · {cf_exp_txt}\n\n{f['description']}")
                with c_cf:
                    if checked:
                        cf_val = st.slider(
                            "Keyakinan Anda (CF User)",
                            min_value=0.1,
                            max_value=1.0,
                            value=float(st.session_state.get(f"cf_{code}", 0.8)),
                            step=0.1,
                            key=f"cf_{code}",
                        )
                        selected_inputs[code] = cf_val
                    else:
                        st.caption("Tidak dipilih (status = 0)")

    if st.button("Proses Diagnosis Forward Chaining & Certainty Factor", type="primary", use_container_width=True):
        result = evaluate_inference(selected_inputs, facts, diseases, rules)
        saved = save_consultation(patient["id"], selected_inputs, result)
        st.session_state.last_result = {"record": saved, "result": result}

    if st.session_state.last_result:
        res = st.session_state.last_result["result"]
        rec = st.session_state.last_result["record"]
        primary = res["primary"]
        bg, border, text_c = URGENCY_STYLES.get(primary["urgency"], ("#F8FAFC", "#CBD5E1", "#0F172A"))

        st.divider()
        st.markdown(
            f"""
            <div class="urgency-banner" style="background:{bg};border-color:{border};color:{text_c};">
              <div style="font-size:0.85rem;font-weight:600;">HASIL PENAPISAN SISTEM · KODE {rec['consult_code']}</div>
              <h2 style="margin:0.25rem 0;color:{text_c};">{primary['disease_code']} — {primary['disease_name']}</h2>
              <p style="margin:0.25rem 0;"><strong>Tingkat Urgensi:</strong> {primary['urgency']} &nbsp;|&nbsp;
              <strong>Tingkat Kepastian (CF):</strong> {primary['cf_interview_pct']:.2f}% ({primary['cf_interview']:.7f})</p>
              <p style="margin:0.5rem 0 0 0;"><strong>Rekomendasi Tindakan Pertama:</strong> {primary['recommendation']}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

        if res["has_conflict"]:
            other_rules = ", ".join(
                f"{m['rule_code']} ({m['disease_name']}, Urgensi: {m['urgency']}, CF: {m['cf_interview_pct']:.2f}%)"
                for m in res["matched_rules"]
            )
            st.warning(
                f"Terdeteksi beberapa aturan terpenuhi secara bersamaan ({other_rules}). "
                "Sistem memprioritaskan keluaran berdasarkan tingkat urgensi klinis tertinggi."
            )

        if res["etiology_detected"]:
            st.subheader("Faktor Penyebab (Etiologi) yang Terdeteksi")
            for et in res["etiology_detected"]:
                st.write(f"- **{et['code']} ({et['name']})** — Keyakinan: `{et['cf_user']}` — {et['description']}")

        if primary["steps"]:
            st.subheader("Rincian Perhitungan Sekuensial Certainty Factor")
            df_steps = pd.DataFrame(primary["steps"])
            st.dataframe(df_steps, use_container_width=True, hide_index=True)

            # Grafik Akumulasi CF: Bobot Wawancara vs Bobot Seragam 0.85
            fig = go.Figure()
            x_labels = [f"Langkah {s['step']} ({s['code']})" for s in primary["steps"]]
            fig.add_trace(
                go.Scatter(
                    x=x_labels,
                    y=[s["cf_cumulative"] for s in primary["steps"]],
                    mode="lines+markers+text",
                    name="Bobot Pakar (Wawancara)",
                    text=[f"{s['cf_cumulative']:.4f}" for s in primary["steps"]],
                    textposition="bottom center",
                    line=dict(color="#0F766E", width=3),
                )
            )
            fig.add_trace(
                go.Scatter(
                    x=x_labels,
                    y=[s["cf_cumulative"] for s in primary["uniform_steps"]],
                    mode="lines+markers+text",
                    name="Bobot Seragam (0,85)",
                    text=[f"{s['cf_cumulative']:.4f}" for s in primary["uniform_steps"]],
                    textposition="top center",
                    line=dict(color="#D97706", width=2, dash="dash"),
                )
            )
            fig.update_layout(
                title="Akumulasi CF Kombinasi: Bobot Pakar Wawancara vs Bobot Seragam 0,85",
                yaxis_title="CF Kumulatif (0 - 1)",
                yaxis=dict(range=[0, 1.08]),
                height=360,
                margin=dict(l=20, r=20, t=50, b=20),
            )
            st.plotly_chart(fig, use_container_width=True)


def render_staff_login_or_setup() -> None:
    st.title("Portal Dokter & Administrator")

    if not has_any_admin():
        st.warning("Aktivasi Awal Sistem: Belum ada akun administrator. Buat akun admin (dan opsional dokter) pertama kali.")
        with st.form("first_run_setup"):
            c1, c2 = st.columns(2)
            with c1:
                st.subheader("Akun Administrator")
                adm_user = st.text_input("Username Admin", value="admin")
                adm_name = st.text_input("Nama Lengkap Admin", value="Administrator Klinik")
                adm_pass = st.text_input("Password Admin *", type="password")
            with c2:
                st.subheader("Akun Dokter Awal (Opsional)")
                doc_user = st.text_input("Username Dokter", value="dokter")
                doc_name = st.text_input("Nama Lengkap Dokter", value="Dr. Francesco")
                doc_pass = st.text_input("Password Dokter", type="password")
            if st.form_submit_button("Aktifkan Akun Staf", type="primary"):
                if len(adm_pass) < 6:
                    st.error("Password administrator minimal 6 karakter.")
                else:
                    ok, msg = bootstrap_initial_staff(
                        adm_user,
                        adm_name,
                        adm_pass,
                        doc_user if doc_pass else None,
                        doc_name if doc_pass else None,
                        doc_pass if doc_pass else None,
                    )
                    if ok:
                        st.success(msg + " Silakan login di bawah ini.")
                        st.rerun()
                    else:
                        st.error(msg)
        return

    with st.form("staff_login_form"):
        username = st.text_input("Username")
        password = st.text_input("Password", type="password")
        if st.form_submit_button("Masuk ke Dashboard", type="primary"):
            user = authenticate_user(username, password)
            if user:
                st.session_state.user = user
                st.rerun()
            else:
                st.error("Username atau password tidak valid.")


def render_dashboard_metrics() -> None:
    consults = list_consultations()
    patients = list_patients()
    total_c = len(consults)
    total_p = len(patients)
    cito_count = sum(1 for c in consults if c["urgency"] in ("Darurat CITO", "Darurat sedang"))
    pending_count = sum(1 for c in consults if c["review_status"] == "Menunggu Tinjauan")

    k1, k2, k3, k4 = st.columns(4)
    for col, label, val in [
        (k1, "Total Pasien Terdaftar", total_p),
        (k2, "Total Konsultasi", total_c),
        (k3, "Kasus Darurat (CITO / Akut)", cito_count),
        (k4, "Menunggu Tinjauan Dokter", pending_count),
    ]:
        with col:
            st.markdown(
                f'<div class="kpi-box"><div class="kpi-label">{label}</div>'
                f'<div class="kpi-value">{val}</div></div>',
                unsafe_allow_html=True,
            )

    if consults:
        df = pd.DataFrame(consults)
        c1, c2 = st.columns(2)
        with c1:
            fig_dis = px.bar(
                df.groupby("primary_disease_name").size().reset_index(name="Jumlah"),
                x="primary_disease_name",
                y="Jumlah",
                title="Distribusi Diagnosis Konsultasi",
                color_discrete_sequence=["#0F766E"],
            )
            st.plotly_chart(fig_dis, use_container_width=True)
        with c2:
            fig_urg = px.pie(
                df.groupby("urgency").size().reset_index(name="Jumlah"),
                names="urgency",
                values="Jumlah",
                title="Proporsi Tingkat Urgensi",
                hole=0.45,
            )
            st.plotly_chart(fig_urg, use_container_width=True)


def render_doctor_portal() -> None:
    user = st.session_state.user
    st.title(f"Dashboard Dokter — {user['full_name']}")
    render_dashboard_metrics()

    tab_review, tab_kb = st.tabs(["Tinjauan Kasus Pasien", "Kelola Bobot CF Pakar"])
    with tab_review:
        urg_filter = st.selectbox(
            "Filter Tingkat Urgensi",
            ["Semua", "Darurat CITO", "Darurat sedang", "Rutin/terjadwal", "Rutin/ringan", "Rutin/evaluasi", "Normal"],
        )
        consults = list_consultations(urg_filter)
        if not consults:
            st.info("Belum ada riwayat konsultasi.")
        else:
            for c in consults:
                with st.expander(
                    f"[{c['urgency']}] {c['consult_code']} — {c['patient_name']} ({c['mr_number']}) → "
                    f"{c['primary_disease_name']} ({c['cf_interview']*100:.2f}%) · Status: {c['review_status']}"
                ):
                    st.write(f"**Pasien:** {c['patient_name']} ({c['age']} th, {c['gender']}, Telp: {c['phone']})")
                    st.write(f"**Waktu Konsultasi:** {c['created_at']}")
                    with st.form(f"rev_form_{c['id']}"):
                        new_status = st.selectbox(
                            "Status Tinjauan",
                            ["Menunggu Tinjauan", "Terverifikasi Dokter", "Dirujuk ke IGD / Bedah"],
                            index=["Menunggu Tinjauan", "Terverifikasi Dokter", "Dirujuk ke IGD / Bedah"].index(
                                c["review_status"]
                            )
                            if c["review_status"] in ["Menunggu Tinjauan", "Terverifikasi Dokter", "Dirujuk ke IGD / Bedah"]
                            else 0,
                        )
                        notes = st.text_area("Catatan Klinis Dokter", value=c["doctor_notes"] or "")
                        if st.form_submit_button("Simpan Verifikasi Dokter", type="primary"):
                            update_consultation_review(c["id"], new_status, notes, user["full_name"])
                            st.success("Catatan dokter tersimpan.")
                            st.rerun()

    with tab_kb:
        st.subheader("Pembaruan Bobot Certainty Factor Pakar (16 Fakta)")
        facts, _, _ = get_knowledge_base()
        for f in facts:
            with st.form(f"kb_f_{f['code']}"):
                c1, c2, c3 = st.columns([3, 1.5, 1])
                with c1:
                    st.markdown(f"**{f['code']} — {f['name']}**")
                    st.caption(f["category"])
                with c2:
                    val = st.number_input(
                        "CF Pakar (0 = belum ditetapkan)",
                        min_value=0.0,
                        max_value=1.0,
                        value=float(f["cf_expert"]) if f["cf_expert"] is not None else 0.0,
                        step=0.05,
                        key=f"num_cf_{f['code']}",
                    )
                with c3:
                    if st.form_submit_button("Update"):
                        update_fact_cf(f["code"], None if val == 0.0 else round(val, 2))
                        st.success(f"Bobot {f['code']} diperbarui.")
                        st.rerun()


def render_admin_portal() -> None:
    user = st.session_state.user
    st.title(f"Dashboard Administrator — {user['full_name']}")
    render_dashboard_metrics()

    tab_users, tab_patients, tab_rules = st.tabs(
        ["Manajemen Akun Dokter & Admin", "Master Data Pasien", "Basis Aturan IF-THEN"]
    )
    with tab_users:
        c_new, c_tbl = st.columns([1, 1.4])
        with c_new:
            st.subheader("Tambah Akun Staf")
            with st.form("add_staff_form"):
                u_name = st.text_input("Username")
                f_name = st.text_input("Nama Lengkap")
                role = st.selectbox("Peran", ["doctor", "admin"])
                spec = st.text_input("Jabatan / Spesialisasi", value="Dokter Umum")
                pwd = st.text_input("Password", type="password")
                if st.form_submit_button("Buat Akun", type="primary"):
                    if not u_name or not f_name or len(pwd) < 6:
                        st.error("Isi semua field dan password minimal 6 karakter.")
                    else:
                        ok, msg = create_user(u_name, f_name, role, spec, pwd)
                        if ok:
                            st.success(msg)
                            st.rerun()
                        else:
                            st.error(msg)
        with c_tbl:
            st.subheader("Daftar Pengguna Terdaftar")
            users = list_users()
            for u in users:
                with st.container(border=True):
                    ca, cb = st.columns([3, 1])
                    with ca:
                        status_txt = "Aktif" if u["is_active"] else "Nonaktif"
                        st.markdown(f"**{u['full_name']}** (`{u['username']}`) · {u['role'].upper()} · {status_txt}")
                        st.caption(u["specialty"])
                    with cb:
                        if u["id"] != user["id"]:
                            label = "Nonaktifkan" if u["is_active"] else "Aktifkan"
                            if st.button(label, key=f"tog_{u['id']}"):
                                toggle_user_active(u["id"], 0 if u["is_active"] else 1)
                                st.rerun()

    with tab_patients:
        patients = list_patients()
        if patients:
            df_p = pd.DataFrame(patients)
            st.dataframe(df_p, use_container_width=True, hide_index=True)
            st.download_button(
                "Unduh Data Pasien (CSV)",
                data=df_p.to_csv(index=False).encode("utf-8"),
                file_name="data_pasien_apendisitis.csv",
                mime="text/csv",
            )
        else:
            st.info("Belum ada data pasien.")

    with tab_rules:
        _, _, rules = get_knowledge_base()
        st.dataframe(pd.DataFrame(rules), use_container_width=True, hide_index=True)


# Sidebar Navigation
with st.sidebar:
    st.markdown("## ApendiksCare")
    st.caption("Sistem Pakar Penyakit Apendisitis")
    menu = st.radio(
        "Navigasi",
        [
            "Edukasi Penyakit",
            "Pendaftaran Pasien",
            "Konsultasi Mandiri",
            "Portal Dokter & Admin",
        ],
    )
    st.divider()
    if st.session_state.user:
        u = st.session_state.user
        st.write(f"Masuk sebagai: **{u['full_name']}** ({u['role']})")
        if st.button("Keluar (Logout)", use_container_width=True):
            st.session_state.user = None
            st.rerun()

if menu == "Edukasi Penyakit":
    render_education_page()
elif menu == "Pendaftaran Pasien":
    render_patient_registration()
elif menu == "Konsultasi Mandiri":
    render_consultation_page()
elif menu == "Portal Dokter & Admin":
    if not st.session_state.user:
        render_staff_login_or_setup()
    elif st.session_state.user["role"] == "doctor":
        render_doctor_portal()
    else:
        render_admin_portal()
