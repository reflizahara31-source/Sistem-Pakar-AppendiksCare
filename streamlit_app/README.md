# ApendiksCare — Sistem Pakar Penyakit Apendisitis (Python + Streamlit)

Aplikasi sistem pakar penapisan awal penyakit apendisitis menggunakan metode **Forward Chaining** dan **Certainty Factor (CF)** berdasarkan basis pengetahuan wawancara dokter umum (16 fakta, 6 kesimpulan penyakit, 5 aturan IF-THEN).

## Fitur Utama
1. **Edukasi Penyakit Apendisitis**: Patofisiologi sumbatan lumen, pergeseran nyeri viseral ke titik McBurney, pemeriksaan fisik, tanda bahaya IGD, serta penjelasan metode Certainty Factor.
2. **Pendaftaran Pasien**: Registrasi pasien dengan No. Rekam Medis otomatis maupun pencarian pasien terdaftar.
3. **Konsultasi Mandiri**: Pemilihan gejala & tingkat keyakinan pengguna (`0.1–1.0`), simulasi skenario jurnal (Kasus A–D), resolusi konflik berdasarkan urgensi klinis, faktor penyebab terdeteksi, serta grafik perbandingan CF wawancara vs bobot seragam `0,85`.
4. **Dashboard Dokter**: Statistik klinis, peninjauan & verifikasi hasil konsultasi pasien, catatan klinis dokter, serta pengelolaan bobot `CF pakar`.
5. **Dashboard Admin**: Aktivasi akun awal yang aman (`scrypt`), manajemen akun dokter/admin, master data pasien + ekspor CSV, dan peninjauan basis aturan `IF-THEN`.

## Cara Menjalankan secara Lokal
```bash
cd streamlit_app
pip install -r requirements.txt
streamlit run app.py
```
