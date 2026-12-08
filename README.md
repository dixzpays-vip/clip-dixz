# Clip Maker

Editor klip vertikal 9:16 (1080x1920) yang jalan 100% di browser HP. Tidak ada server, tidak ada unggahan: foto dan video diproses di perangkat kamu, hasilnya MP4 atau PNG.

## Fitur

- **4 template**: Hitam (judul + gradasi hitam), Blur (video melebar dengan latar blur dan bayangan), Kartu (khusus foto, gradasi hitam dan blur profil bisa diatur), Berita (khusus foto).
- **Teks judul** banyak baris, warna per baris, pilihan font, upload font sendiri (disimpan di HP).
- **Potong, putar, balik** foto dan video.
- **Warna**: 8 preset, terang, kontras, warna, sepia, abu-abu, rona, vignette.
- **Elemen tambahan** di semua template: teks, foto, kotak, bulat, stiker emoji, lengkap dengan bayangan, bingkai, sudut, putar, opasitas.
- **Template Berita**: foto + kutipan berita rata kanan. Tempel paragraf, baris dipotong dan ukuran disesuaikan otomatis. Ada teks sumber di kiri bawah.
- Undo dan redo, riwayat hasil, brand (nama dan foto profil), tema terang dan gelap.

## Struktur

```
index.html          halaman utama (semua halaman ada di sini)
css/style.css       seluruh tampilan, tema lewat variabel CSS
js/fonts.js         daftar font bawaan
js/mux.js           penulis file MP4
js/demux.js         pembaca MP4 dan decoder video
js/core.js          state, renderer kanvas (satu renderer untuk pratinjau dan ekspor)
js/export.js        encoder video dan audio (WebCodecs)
js/ui.js            navigasi, editor, potong, elemen, hasil
js/ui2.js           warna, undo, beranda, setelan
assets/fonts/       file font (lisensi di bawah)
assets/avatar.jpg   foto profil bawaan
vercel.json         pengaturan cache dan header untuk Vercel
```

Semua skrip dimuat berurutan lewat tag `<script>` biasa (bukan module), jadi urutan di `index.html` penting.

## Jalankan di komputer

Situs ini statis, tapi font dimuat lewat URL, jadi **tidak bisa dibuka langsung dengan klik dua kali** (`file://`). Jalankan server kecil:

```bash
npx serve .
# atau
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080`.

## Deploy ke Vercel lewat repo

1. Buat repo GitHub baru dan push seluruh isi folder ini.
2. Di Vercel: **Add New, Project**, pilih repo itu.
3. Pengaturan:
   - Framework Preset: **Other**
   - Build Command: kosongkan
   - Output Directory: kosongkan (root)
4. Deploy. Setiap push ke branch utama akan otomatis deploy ulang.

Vercel memakai HTTPS, jadi fitur WebCodecs jalan.

## Persyaratan browser

- Chrome atau Edge terbaru (Android atau desktop). Ekspor MP4 memakai WebCodecs (`VideoEncoder`, `VideoDecoder`, `AudioEncoder`).
- Safari dan Firefox bisa membuka editor, tapi ekspor video bisa gagal atau filter warna tidak tampil, karena dukungan WebCodecs dan `ctx.filter` belum lengkap.
- Template Kartu dan Berita hanya untuk foto.

## Catatan teknis

- Satu fungsi `render()` di `js/core.js` dipakai pratinjau dan ekspor, jadi hasil sama dengan yang terlihat.
- Video diekspor lewat decoder, bukan dari elemen `<video>`, supaya kanvas tidak "tainted" dan frame boleh dibuat. Jangan menggambar elemen video langsung ke kanvas ekspor.
- Pratinjau dan hasil memakai buffer terpisah (`previewBuffers` dan `outputBuffers`) karena alasan yang sama.
- Brand, tema, riwayat, dan font sendiri disimpan di `localStorage` dan IndexedDB di browser pengguna. Tombol **Hapus data tersimpan** di Setelan membersihkannya.
- `css/style.css` harus tetap memuat aturan `[hidden]{display:none!important}`; beberapa elemen (dialog potong, toast) bergantung padanya.

## Menambah font

1. Taruh file `.ttf` di `assets/fonts/`.
2. Tambahkan satu baris di `js/fonts.js`: `{ "id": "FNama", "name": "Nama Tampil", "file": "NamaFile.ttf", "ui": false }`.

Font `ui: true` dipakai untuk tampilan aplikasi dan tidak muncul di pilihan font teks.

## Lisensi font

Anton, Montserrat, Poppins, Archivo, Bitter, Lora, Cardo, Anonymous Pro, Comic Relief, Outfit, dan Geist Mono memakai SIL Open Font License 1.1. Roboto (varian Condensed) memakai OFL atau Apache 2.0, tergantung versinya. Cek lisensi masing-masing sebelum dipakai komersial. Font "Sesuai referensi" untuk judul adalah pendekatan, bukan font asli CapCut.
