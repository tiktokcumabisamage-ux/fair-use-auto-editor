# Fair Use Auto Editor — Web Android MVP

Versi ini sengaja dibuat tanpa backend, tanpa login, tanpa Termux, dan tanpa biaya server pemrosesan.

## Fitur yang benar-benar tersedia
- Dibuka dari browser Android.
- Memilih video dari galeri/file manager.
- Membaca durasi, resolusi, ukuran, dan tipe file.
- Memutar video.
- Memperkirakan perubahan adegan dengan membandingkan frame kecil (64x36) pada interval tetap.
- Menampilkan titik waktu dan melompat ke titik tersebut.
- Membuat thumbnail untuk setiap titik perubahan dan menampilkannya sebagai storyboard.
- Mengunduh laporan JSON dan gambar storyboard PNG.
- PWA sederhana untuk cache aplikasi setelah kunjungan pertama.

## Batasan
Ini belum melakukan pemahaman cerita/karakter/dialog, transkripsi, pembuatan naskah, TTS, subtitle, timeline editing, atau rendering hasil video. Tidak ada klaim bahwa hasilnya Fair Use atau pasti lolos monetisasi. Perubahan adegan hanyalah estimasi visual sederhana. Thumbnail storyboard dibuat dari frame pada timestamp yang terdeteksi.

## Cara tes paling mudah dari Android
1. Ekstrak ZIP di HP menggunakan aplikasi Files / pengelola file.
2. Untuk mengaksesnya lewat internet, unggah isi folder ini ke repository GitHub.
3. Di GitHub, buka Settings → Pages.
4. Pada Build and deployment, pilih Deploy from a branch.
5. Pilih branch `main`, folder `/ (root)`, lalu Save.
6. Tunggu alamat Pages muncul. Buka alamat tersebut di Chrome Android.

GitHub Pages biasanya membuat situs dapat diakses publik. Jangan menaruh film atau file pribadi di repository. Video yang dipilih di aplikasi tidak diunggah ke GitHub; pemrosesan dilakukan di browser perangkat.

## Cara memakai
1. Buka situs di Chrome.
2. Tekan Pilih video dan pilih video pendek.
3. Tekan Deteksi perubahan adegan.
4. Tekan Lihat pada hasil untuk melompat ke titik tersebut.
5. Tekan Unduh laporan JSON untuk menyimpan hasil.

## Saran pengujian
Mulai dari video MP4 30–90 detik. Jika browser lambat atau berhenti, gunakan video lebih pendek atau naikkan jarak pemeriksaan menjadi 3–5 detik.

## Privasi dan keamanan
File video tidak dikirim ke server oleh kode aplikasi ini. File dibaca lokal oleh browser menggunakan URL sementara. Situs statis yang di-host di GitHub Pages dapat diakses publik; tanpa login, ini bukan sistem akses privat yang aman.


### Perbaikan versi 3
Ekspor storyboard PNG memakai thumbnail yang sudah tampil dan proses ekspor sinkron
agar browser Android tidak kehilangan izin unduh setelah callback asynchronous.
Setelah menekan tombol, periksa folder Download pada perangkat.
