import type { SceneDeviceAction } from '../three/ClassroomSceneEngine';
import type { ClassroomState } from '../types/classroom';

export interface ObjectDetailSpec {
  label: string;
  value: string;
}

export interface ObjectDetailInfo {
  title: string;
  category: string;
  statusText: string;
  statusTone: 'ok' | 'active' | 'warn' | 'off';
  description: string;
  imageUrl: string;
  secondaryImageUrl?: string;
  secondaryCaption?: string;
  specs: ObjectDetailSpec[];
}

export function getObjectDetailInfo(
  action: SceneDeviceAction,
  state: ClassroomState,
): ObjectDetailInfo {
  switch (action.type) {
    case 'ac': {
      const ac = state.acUnits.find((a) => a.id === action.id) ?? state.acUnits[0];
      const isOn = ac.power === 'ON';
      return {
        title: `AC Split Daikin — Unit ${ac.id}`,
        category: 'Aktuator Pendingin (HVAC)',
        statusText: isOn ? `MENYALA · ${ac.temp}°C (${ac.mode})` : 'MATI (OFF)',
        statusTone: isOn ? 'active' : 'off',
        description:
          'Unit AC Daikin wall-mounted terpasang di dinding kanan atas jendela. Suhu, mode, dan kecepatan kipas dikendalikan secara real-time melalui ESP32 via IR blaster & MQTT.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_14.59.54_-_Copy_f8c0ba24.jpeg',
        specs: [
          { label: 'Posisi', value: ac.id === 1 ? 'Dinding Kanan Depan' : 'Dinding Kanan Belakang' },
          { label: 'Target Suhu', value: `${ac.temp}°C (Rentang 16–30°C)` },
          { label: 'Mode / Fan', value: `${ac.mode} / ${ac.fan}` },
          { label: 'Topik MQTT', value: `kelas/ruang_01/ac/${ac.id}/set` },
        ],
      };
    }

    case 'lamp': {
      const isOn = state.lamps[action.index];
      const row = Math.floor(action.index / 3) + 1;
      const col = (action.index % 3) + 1;
      return {
        title: `Lampu Plafon Tube Lamp (TL ${action.index + 1})`,
        category: 'Aktuator Pencahayaan (3×3)',
        statusText: isOn ? 'MENYALA (ON)' : 'PADAM (OFF)',
        statusTone: isOn ? 'active' : 'off',
        description:
          'Lampu plafon TL ganda dengan reflektor kisi-kisi krom parabolik. Terhubung ke modul relay ESP32 serta otomatisasi sensor cahaya (auto-on jika < 300 Lux).',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.06.24_e0711723.jpeg',
        specs: [
          { label: 'Posisi Grid', value: `Baris ${row} · Kolom ${col} (dari 9 unit)` },
          { label: 'Total Nyala', value: `${state.lamps.filter(Boolean).length} / 9 Lampu` },
          { label: 'Skenario', value: state.lampScene },
          { label: 'Topik MQTT', value: `kelas/ruang_01/lampu/${action.index + 1}/set` },
        ],
      };
    }

    case 'switches':
      return {
        title: 'Saklar Lampu, Volume TOA & DBR',
        category: 'Panel Kontrol Dinding Kiri',
        statusText: `${state.lamps.filter(Boolean).length}/9 Lampu Aktif`,
        statusTone: 'ok',
        description:
          'Panel dinding di samping pintu masuk berisi saklar ganda lampu ruang kelas, pengatur volume speaker TOA, dua kartu riwayat servis AC, serta Daftar Barang Ruangan (DBR).',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.35.59_1e7b2550.jpeg',
        specs: [
          { label: 'Lokasi', value: 'Dinding Samping Kiri (Sebelah Pintu)' },
          { label: 'Perangkat', value: 'Saklar Ganda, Volume TOA, 2 Kartu Servis AC' },
          { label: 'Dokumen', value: 'Daftar Barang Ruangan (DBR) TNU XV' },
          { label: 'Kontrol Digital', value: 'Sinkron dengan Relay Lampu 1–9' },
        ],
      };

    case 'projector': {
      const isOn = state.projectorPower === 'ON';
      return {
        title: 'Proyektor Plafon Acer',
        category: 'Perangkat Presentasi',
        statusText: isOn ? 'PROYEKSI AKTIF (ON)' : 'STANDBY (OFF)',
        statusTone: isOn ? 'active' : 'off',
        description:
          'Proyektor Acer terpasang di plafon tengah kelas menyorot lurus ke layar depan. Dilengkapi roda fokus manual, kisi pendingin melingkar, serta kontrol daya via MQTT.',
        imageUrl: '/assets/aistudio/proyektor_c3443b88.jpeg',
        specs: [
          { label: 'Arah Sorot', value: 'Ke Depan Kelas (Layar Utama)' },
          { label: 'Sumber Input', value: 'HDMI (Meja Dosen)' },
          { label: 'Posisi', value: 'Plafon Tengah Ruang Kelas' },
          { label: 'Topik MQTT', value: 'kelas/ruang_01/proyektor/set' },
        ],
      };
    }

    case 'screen':
      return {
        title: 'Layar Proyektor Bermotor & Backdrop',
        category: 'Media Presentasi Depan',
        statusText: state.projectorPower === 'ON' ? 'MENAMPILKAN SLIDE' : 'LAYAR KOSONG',
        statusTone: state.projectorPower === 'ON' ? 'active' : 'ok',
        description:
          'Layar proyektor gulung bermotor di dinding depan kelas dengan panel kayu walnut gelap di bawahnya, aksen kaca buram, serta soundbar ruang kelas.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.08.42_ecefed04.jpeg',
        specs: [
          { label: 'Lokasi', value: 'Dinding Depan Kelas (Tengah)' },
          { label: 'Pendukung', value: 'Panel Kayu Walnut & Soundbar' },
          { label: 'Status Proyektor', value: state.projectorPower },
        ],
      };

    case 'cctv':
      return {
        title: 'Kamera CCTV Dome Hikvision',
        category: 'Keamanan & Pengawasan',
        statusText: 'ONLINE · MEREKAM',
        statusTone: 'ok',
        description:
          'Kamera pengawas tipe dome Hikvision terpasang pada plafon pojok depan kanan tepat di atas meja dosen, memantau seluruh aktivitas ruang kelas TNU XV.',
        imageUrl: '/assets/aistudio/image-removebg-preview_34_53d003fa.png',
        secondaryImageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.36.00_a4812aaa.jpeg',
        secondaryCaption: 'Posisi terpasang di plafon pojok depan kanan',
        specs: [
          { label: 'Model', value: 'Hikvision Indoor IR Dome' },
          { label: 'Posisi', value: 'Plafon Pojok Depan Kanan (Atas Meja Dosen)' },
          { label: 'Jalur Kabel', value: 'Conduit Vertikal Sudut Dinding' },
          { label: 'Cakupan', value: 'Sudut Lebar 24 Kursi & Pintu Masuk' },
        ],
      };

    case 'president':
      return {
        title: 'Foto Presiden Republik Indonesia',
        category: 'Atribut Resmi Ruang Kelas',
        statusText: 'TERPASANG',
        statusTone: 'ok',
        description:
          'Bingkai foto resmi Presiden Republik Indonesia, Jenderal TNI (Purn) H. Prabowo Subianto, terpasang di bagian kiri atas tembok belakang kelas.',
        imageUrl: '/assets/aistudio/images__4__dda9a3d7.jpg',
        specs: [
          { label: 'Nama', value: 'Jenderal TNI (Purn) H. Prabowo Subianto' },
          { label: 'Jabatan', value: 'Presiden Republik Indonesia' },
          { label: 'Posisi', value: 'Dinding Belakang Kelas (Sisi Kiri Atas)' },
        ],
      };

    case 'garuda':
      return {
        title: 'Lambang Negara Garuda Pancasila',
        category: 'Atribut Resmi Ruang Kelas',
        statusText: 'TERPASANG',
        statusTone: 'ok',
        description:
          'Bingkai berukir emas Lambang Negara Garuda Pancasila dengan perisai lima sila dan semboyan Bhinneka Tunggal Ika di tengah atas dinding belakang kelas.',
        imageUrl: '/assets/aistudio/id-11134207-7rasj-m1m9xkunruep5f_ff47f37b.jpg',
        specs: [
          { label: 'Lambang', value: 'Garuda Pancasila · Bhinneka Tunggal Ika' },
          { label: 'Bingkai', value: 'Ukiran Emas Latar Hitam' },
          { label: 'Posisi', value: 'Dinding Belakang Kelas (Tengah Atas)' },
        ],
      };

    case 'vice_president':
      return {
        title: 'Foto Wakil Presiden Republik Indonesia',
        category: 'Atribut Resmi Ruang Kelas',
        statusText: 'TERPASANG',
        statusTone: 'ok',
        description:
          'Bingkai foto resmi Wakil Presiden Republik Indonesia ke-14, Gibran Rakabuming Raka, terpasang di bagian kanan atas tembok belakang kelas.',
        imageUrl: '/assets/aistudio/a91ec184-3841-46f1-bf68-e2d2470535f8.jpg_f846377b.jpg',
        specs: [
          { label: 'Nama', value: 'Gibran Rakabuming Raka' },
          { label: 'Jabatan', value: 'Wakil Presiden Republik Indonesia Ke-14' },
          { label: 'Posisi', value: 'Dinding Belakang Kelas (Sisi Kanan Atas)' },
        ],
      };

    case 'door':
      return {
        title: 'Pintu Utama & Kaca Transom',
        category: 'Akses & Ventilasi Ruang',
        statusText: state.doorOpen ? 'TERBUKA' : 'TERTUTUP',
        statusTone: state.doorOpen ? 'warn' : 'ok',
        description:
          'Pintu kayu gelap di dinding samping kiri dekat sudut depan kelas dengan gagang tuas perak dan kaca transom atas. Kondisi pintu terbuka memengaruhi pertukaran udara dengan koridor.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_14.36.58_80ef14fe.jpeg',
        specs: [
          { label: 'Lokasi', value: 'Dinding Samping Kiri (Depan)' },
          { label: 'Status', value: state.doorOpen ? 'Terbuka (Pertukaran Udara)' : 'Tertutup Rapat' },
          { label: 'Dampak Termal', value: state.doorOpen ? 'Udara luar masuk ke ruangan' : 'Ruangan terisolasi' },
        ],
      };

    case 'blinds':
      return {
        title: 'Jendela Aluminium & Roller Blind',
        category: 'Pencahayaan Alami',
        statusText: `Bukaan ${state.blindOpenPercent}%`,
        statusTone: 'ok',
        description:
          'Empat jendela besar berbingkai cokelat gelap di kedua sisi dinding dilengkapi tirai gulung putih (roller blind) untuk mengatur cahaya matahari alami masuk ke kelas.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.06.24_e0711723.jpeg',
        specs: [
          { label: 'Jumlah', value: '4 Jendela (2 Kiri · 2 Kanan)' },
          { label: 'Bukaan Tirai', value: `${state.blindOpenPercent}%` },
          { label: 'Lux Luar / Dalam', value: `${Math.round(state.outdoorLux)} / ${Math.round(state.lux)} Lux` },
        ],
      };

    case 'student_desk':
      return {
        title: `Meja & Kursi Taruna #${(action.index ?? 0) + 1}`,
        category: 'Furnitur Ruang Belajar (6×4)',
        statusText: `${state.occupantsCount} / 24 Terisi`,
        statusTone: 'ok',
        description:
          'Meja belajar single-file (6 baris ke samping × 4 baris ke belakang) dengan daun meja kayu krem, panel depan kayu, kaki besi putih model-T, serta kursi cantilever krom.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_14.33.16_af741507.jpeg',
        secondaryImageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.00.20_7154c616.jpeg',
        secondaryCaption: 'Referensi kursi rangka pipa krom cantilever',
        specs: [
          { label: 'Total Kapasitas', value: '24 Meja & 24 Kursi (6×4 Single-File)' },
          { label: 'Rangka Meja', value: 'Besi Putih T-Leg + Laminasi Kayu' },
          { label: 'Kursi', value: 'Pipa Krom Cantilever & Bantalan Hitam' },
        ],
      };

    case 'lecturer_desk':
      return {
        title: 'Meja & Kursi Eksekutif Dosen',
        category: 'Area Pengajar (Depan Kanan)',
        statusText: 'SIAP MENGAJAR',
        statusTone: 'ok',
        description:
          'Meja dosen berdaun laminasi krem di pojok depan kanan tepat di bawah kanan layar proyektor, dilengkapi kursi kulit hitam eksekutif, laptop, tablet, dan tumbler.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_14.27.51_164268c0.jpeg',
        specs: [
          { label: 'Posisi', value: 'Pojok Depan Kanan (Bawah Kanan Layar)' },
          { label: 'Kursi', value: 'Kursi Putar Kulit Hitam 5-Roda Krom' },
          { label: 'Perangkat', value: 'Laptop HDMI, Tablet & Tumbler' },
        ],
      };

    case 'smoke': {
      const smk = state.smokeSensors.find((s) => s.id === action.id) ?? state.smokeSensors[0];
      const isAlert = smk.status === 'ALERT';
      return {
        title: `Sensor Asap MQ-2 — Unit ${smk.id}`,
        category: 'Sensor Keamanan Kebakaran',
        statusText: isAlert ? `BAHAYA ASAP (${smk.ppm} ppm)` : `NORMAL (${smk.ppm} ppm)`,
        statusTone: isAlert ? 'warn' : 'ok',
        description:
          'Detektor asap plafon berbasis sensor MQ-2 yang terhubung ke mikrokontroler ESP32 untuk mendeteksi partikel asap dan memicu alarm suara maupun peringatan MQTT.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.36.00_a4812aaa.jpeg',
        specs: [
          { label: 'Lokasi', value: smk.label },
          { label: 'Kadar Asap', value: `${smk.ppm} ppm` },
          { label: 'Status', value: smk.status },
          { label: 'Topik MQTT', value: `kelas/ruang_01/sensor/asap/${smk.id}` },
        ],
      };
    }

    case 'ap':
      return {
        title: 'Access Point Wi-Fi Plafon',
        category: 'Infrastruktur Jaringan IoT',
        statusText: state.apOnline ? 'ONLINE · TERHUBUNG' : 'OFFLINE',
        statusTone: state.apOnline ? 'ok' : 'off',
        description:
          'Access Point nirkabel di plafon dekat pintu depan kiri yang menjadi jalur komunikasi Wi-Fi antara node ESP32 di ruang kelas dengan broker MQTT.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.06.24_e0711723.jpeg',
        specs: [
          { label: 'Posisi', value: 'Plafon Depan Kiri (Dekat Pintu)' },
          { label: 'Koneksi', value: 'Wi-Fi 2.4/5 GHz → Broker MQTT WSS' },
          { label: 'Status', value: state.apOnline ? 'Aktif & Stabil' : 'Terputus' },
        ],
      };

    case 'speaker':
      return {
        title: 'Speaker Plafon Ruang Kelas (4 Unit)',
        category: 'Sistem Tata Suara (TOA)',
        statusText: 'AKTIF · AUDIO KELAS',
        statusTone: 'ok',
        description:
          'Empat unit speaker plafon yang tersebar simetris di sudut langit-langit kelas, dikendalikan melalui kenop Volume Control TOA di dinding samping pintu.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.35.59_1e7b2550.jpeg',
        specs: [
          { label: 'Jumlah', value: '4 Speaker Plafon' },
          { label: 'Kontrol Volume', value: 'Panel TOA Dinding Kiri' },
        ],
      };

    case 'temp_sensor':
      return {
        title: 'Sensor Suhu & Kelembapan (DHT22)',
        category: 'Sensor Lingkungan Termal',
        statusText: `${state.temperature.toFixed(1)}°C · ${Math.round(state.humidity)}% RH`,
        statusTone: state.temperature > 27 ? 'warn' : 'ok',
        description:
          'Node sensor suhu dan kelembapan dinding yang membaca kondisi termal ruang kelas secara berkala untuk umpan balik otomatisasi 2 unit AC Daikin.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.06.24_e0711723.jpeg',
        specs: [
          { label: 'Suhu Ruang', value: `${state.temperature.toFixed(1)} °C` },
          { label: 'Kelembapan', value: `${Math.round(state.humidity)} % RH` },
          { label: 'Topik MQTT', value: 'kelas/ruang_01/sensor/suhu' },
        ],
      };

    case 'lux_sensor':
      return {
        title: 'Sensor Intensitas Cahaya (BH1750)',
        category: 'Sensor Lingkungan Pencahayaan',
        statusText: `${Math.round(state.lux)} Lux`,
        statusTone: state.lux < 300 ? 'warn' : 'ok',
        description:
          'Sensor cahaya digital BH1750 di plafon kelas yang mengukur tingkat pencahayaan ruangan (Lux) untuk mengaktifkan lampu Tube Lamp secara otomatis bila < 300 Lux.',
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-02_at_15.06.24_e0711723.jpeg',
        specs: [
          { label: 'Intensitas Ruang', value: `${Math.round(state.lux)} Lux` },
          { label: 'Ambang Otomatis', value: '< 300 Lux (Auto-Lighting)' },
          { label: 'Topik MQTT', value: 'kelas/ruang_01/sensor/cahaya' },
        ],
      };
  }
}
