# WhatsApp Audio Sticker Bot

Bot ini mengirim **stiker WebP dan file audio secara berurutan**. Stiker WhatsApp biasa tidak dapat memutar audio saat diketuk.

## Cara pakai
1. Kirim gambar sebagai foto ke nomor WhatsApp bot.
2. Tunggu balasan bot.
3. Kirim audio sebagai file/audio WhatsApp.
4. Bot membalas dengan stiker lalu audio.

Perintah:
- `!menu` — panduan
- `!batal` — membatalkan gambar yang menunggu audio

## Deploy ke Render
1. Buat repository GitHub baru dan unggah semua file dalam folder ini.
2. Buat akun Render, pilih **New > Blueprint**, lalu hubungkan repository.
3. Isi environment variable `PHONE_NUMBER` dengan nomor WhatsApp yang akan ditautkan, format internasional tanpa `+` atau spasi. Contoh format: `62812xxxxxxx`.
4. Deploy dan buka **Logs** di Render.
5. Ambil `PAIRING CODE` dari Logs.
6. Di WhatsApp pada nomor tersebut: **Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon**, lalu masukkan kode.
7. Setelah muncul pesan `WhatsApp connected`, chat nomor bot dari akun WhatsApp lain dan kirim `!menu`.

## Batasan penting hosting gratis
Render Free dapat mematikan layanan setelah 15 menit tanpa trafik, dan filesystem lokalnya tidak permanen. Akibatnya bot bisa offline dan sesi WhatsApp dapat hilang saat layanan tidur/restart. Paket gratis cocok untuk uji coba, bukan bot 24 jam. Untuk penggunaan stabil diperlukan host yang selalu aktif dan penyimpanan persisten.

## Keamanan
- Jangan pernah membagikan pairing code atau isi folder `auth_info` kepada siapa pun.
- Jangan unggah `auth_info` ke GitHub.
- Gunakan akun WhatsApp sekunder khusus bot bila memungkinkan.
- Baileys adalah library tidak resmi yang memakai protokol WhatsApp Web; koneksi dapat berubah atau terputus.
