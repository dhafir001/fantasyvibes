// Daftar file media & isi surat dari rubah sakura.
export const MEDIA_CONFIG = {
  bgm: 'assets/bgm.mp3',
  photos: Array.from({ length: 10 }, (_, i) => ({
    id: `foto${i + 1}`,
    label: `Foto ${i + 1}`,
    src: `assets/foto${i + 1}.png`
  })),
  videos: Array.from({ length: 6 }, (_, i) => ({
    id: `video${i + 1}`,
    label: `Video ${i + 1}`,
    src: `assets/video${i + 1}.mp4`
  })),
  // Anda bebas mengubah isi surat yang dibawa rubah di bawah ini:
  letters: [
    {
      title: 'Untuk Kamu yang Berjalan di Bawah Sakura',
      body: 'Terima kasih sudah singgah di taman kecil ini.\n\nSetiap kelopak yang jatuh dan setiap cahaya di langit malam adalah pengingat bahwa hal-hal yang paling indah memang selalu tumbuh perlahan — sama seperti kenangan yang tak pernah benar-benar pergi.',
      sign: '— Penjaga Taman'
    },
    {
      title: 'Catatan dari Langit Malam',
      body: 'Jangan terburu-buru. Lihatlah sekeliling sebentar.\n\nDi balik dahan yang mekar dan lentera yang menyala, selalu ada ruang tenang untuk beristirahat sejenak sebelum melangkah lagi.',
      sign: '— Rubah Sakura'
    },
    {
      title: 'Sepucuk Harapan',
      body: 'Semoga hari-harimu selalu selembut angin malam ini.\n\nJika suatu saat terasa berat, ingatlah bahwa bahkan dari sebaris kode yang sunyi, sesuatu yang hangat dan penuh warna bisa tumbuh kembali.',
      sign: '— Dari Bawah Pohon'
    },
    {
      title: 'Yang Paling Berharga',
      body: 'Entah itu pelukan hangat, pertengkaran kecil, perpisahan tenang, atau tangan yang kembali menggenggam — semuanya pada akhirnya akan terbang menjadi debu.\n\nHargailah waktu dan orang yang masih duduk di sebelahmu hari ini, selagi mereka masih di sini.',
      sign: '— Taman Sakura'
    },
    {
      title: 'Mengapa Mereka Menghilang Saat Kau Dekati',
      body: 'Kenangan tidak pernah diciptakan untuk digenggam ulang. Semakin keras kau berjalan mendekat untuk menyentuhnya, semakin cepat ia berubah menjadi debu dan terbang ke langit.\n\nCukup lihat dari kejauhan, rasakan hangatnya sebentar, lalu biarkan ia menjadi bagian indah dari masa lalu yang membuatmu tumbuh hari ini.',
      sign: '— Pengawas Langit Merah'
    }
  ]
};
