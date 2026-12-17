    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import { 
      getFirestore, 
      doc, 
      collection, 
      query, 
      orderBy, 
      onSnapshot, 
      setDoc, 
      serverTimestamp 
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

    // =========================================================================
    // 1. KONFIGURASI FIREBASE (Kredensial Web — bersifat publik, aman di client)
    //    Catatan: secret seperti GEMINI_API_KEY TIDAK boleh berada di sini;
    //    secret hanya disimpan di .env (server) dan dibaca oleh /api/ask-gemini.
    // =========================================================================
    const firebaseConfig = {
      apiKey: "AIzaSyAV08zROYh7Cjy1o7tD6cp8BHTldbuoGFk",
      authDomain: "iot-lab-penyiramotomatis.firebaseapp.com",
      projectId: "iot-lab-penyiramotomatis",
      storageBucket: "iot-lab-penyiramotomatis.firebasestorage.app",
      messagingSenderId: "2952039440",
      appId: "1:2952039440:web:7abb9d679e745f2c0c8e95",
      measurementId: "G-ZTYJZZDMMZ"
    };

    // Deteksi apakah konfigurasi Firebase asli sudah terisi (bukan placeholder)
    const isDemoMode = firebaseConfig.apiKey === "ISI_API_KEY_FIREBASE_KAMU" || !firebaseConfig.projectId;

    // =========================================================================
    // 2. STATE APLIKASI (Menyimpan data terbaru untuk UI & Konteks Gemini AI)
    // =========================================================================
    const appState = {
      status: {
        soil_moisture: 38,
        air_temp: 27.4,
        air_humidity: 68,
        pressure: 1008.5,
        pump_status: "OFF",
        applied_threshold: 35,
        last_updated: new Date()
      },
      config: {
        plant_type: "Fittonia / Tanaman Terarium",
        moisture_threshold: 35
      },
      logs: [], // Riwayat log ESP32 dari sub-koleksi Firestore 'logs'
      isFormDirty: false // Mencegah timpaan saat user sedang mengetik input
    };

    let db = null;

    // =========================================================================
    // 3. INISIALISASI UI, CAROUSEL & EVENT LISTENERS
    // =========================================================================
    lucide.createIcons();

    // Dark / Light Mode Toggle
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        document.documentElement.classList.toggle('dark');
      });
    }

    // Sinkronisasi input slider <-> angka threshold
    const rangeInput = document.getElementById('input-threshold-range');
    const numInput = document.getElementById('input-threshold-num');
    const plantInput = document.getElementById('input-plant-type');

    rangeInput.addEventListener('input', (e) => {
      appState.isFormDirty = true;
      numInput.value = e.target.value;
    });

    numInput.addEventListener('input', (e) => {
      appState.isFormDirty = true;
      let val = parseInt(e.target.value, 10);
      if (!isNaN(val)) {
        val = Math.max(5, Math.min(95, val));
        rangeInput.value = val;
      }
    });

    plantInput.addEventListener('input', () => {
      appState.isFormDirty = true;
    });

    // Toast Notification Helper (Dark Mode Tokens)
    function showToast(message, type = 'success') {
      const container = document.getElementById('toast-container');
      const toast = document.createElement('div');
      const bgClass = type === 'success' 
        ? 'bg-[#161920] text-white border-white/[0.12] shadow-2xl' 
        : 'bg-[#2a0e14] text-rose-200 border-rose-500/40 shadow-2xl';
      
      const iconColor = type === 'success' ? 'text-[#b7e021]' : 'text-rose-400';

      toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-mono font-medium shadow-lg border transition-all duration-300 translate-y-2 opacity-0 ${bgClass}`;
      toast.innerHTML = `
        <i data-lucide="${type === 'success' ? 'check-circle-2' : 'alert-circle'}" class="w-4 h-4 shrink-0 ${iconColor}"></i>
        <span>${message}</span>
      `;
      container.appendChild(toast);
      lucide.createIcons();

      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
      });

      setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
      }, 3200);
    }

    // =========================================================================
    // 4. FUNGSI RENDER UI & PENCOCOKAN SINKRONISASI (Desired vs Reported)
    // =========================================================================
    function renderDashboard() {
      const { status, config } = appState;

      // Update Nilai Sensor
      document.getElementById('val-soil').textContent = status.soil_moisture ?? '--';
      document.getElementById('val-temp').textContent = typeof status.air_temp === 'number' ? status.air_temp.toFixed(1) : '--';
      document.getElementById('val-humidity').textContent = status.air_humidity ?? '--';
      const pressureEl = document.getElementById('val-pressure');
      if (pressureEl) {
        pressureEl.textContent = typeof status.pressure === 'number' ? status.pressure.toFixed(1) : '--';
      }

      // Progress Bar & Status Tanah
      const soilPct = Math.max(0, Math.min(100, Number(status.soil_moisture) || 0));
      const barSoil = document.getElementById('bar-soil');
      const badgeSoil = document.getElementById('badge-soil-state');
      const activeThreshold = Number(status.applied_threshold ?? config.moisture_threshold ?? 35);

      barSoil.style.width = `${soilPct}%`;
      document.getElementById('marker-threshold-text').textContent = `Batas: ${activeThreshold}%`;

      if (soilPct < activeThreshold) {
        barSoil.className = "h-full bg-amber-500 transition-all duration-500";
        badgeSoil.textContent = "Kering";
        badgeSoil.className = "font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30";
      } else {
        barSoil.className = "h-full bg-[#b7e021] transition-all duration-500";
        badgeSoil.textContent = "Ideal";
        badgeSoil.className = "font-mono text-[10px] px-2 py-0.5 rounded bg-[#b7e021]/15 text-[#b7e021] border border-[#b7e021]/30";
      }

      // Status Pompa (Diutamakan sebagai metrik utama aktuator)
      const isPumpOn = String(status.pump_status).toUpperCase() === 'ON';
      const valPump = document.getElementById('val-pump');
      const pumpIconBox = document.getElementById('pump-icon-box');
      const pumpDesc = document.getElementById('pump-desc');
      const pumpStatePill = document.getElementById('pump-state-pill');

      valPump.textContent = isPumpOn ? 'ON' : 'OFF';
      if (isPumpOn) {
        valPump.className = "font-mono text-3xl sm:text-4xl font-bold tracking-tight text-[#b7e021] tabular-nums";
        pumpIconBox.className = "w-7 h-7 rounded-lg flex items-center justify-center bg-[#b7e021]/20 text-[#b7e021] border border-[#b7e021]/30 shadow-[0_0_15px_rgba(183,224,33,0.3)] animate-pulse transition-all";
        pumpDesc.textContent = "Menyiram...";
        if (pumpStatePill) {
          pumpStatePill.textContent = "MENYIRAM";
          pumpStatePill.className = "font-mono text-[10px] px-2 py-0.5 rounded bg-[#b7e021]/15 text-[#b7e021] border border-[#b7e021]/30 font-semibold";
        }
      } else {
        valPump.className = "font-mono text-3xl sm:text-4xl font-bold tracking-tight text-gray-500 tabular-nums";
        pumpIconBox.className = "w-7 h-7 rounded-lg flex items-center justify-center bg-white/[0.06] text-gray-400 transition-all";
        pumpDesc.textContent = "Siaga otomatis";
        if (pumpStatePill) {
          pumpStatePill.textContent = "SIAGA";
          pumpStatePill.className = "font-mono text-[10px] px-2 py-0.5 rounded bg-white/[0.06] text-gray-400 border border-white/[0.08]";
        }
      }

      // Format Timestamp Terakhir Update
      if (status.last_updated) {
        let dateObj;
        if (typeof status.last_updated.toDate === 'function') {
          dateObj = status.last_updated.toDate();
        } else if (status.last_updated instanceof Date) {
          dateObj = status.last_updated;
        } else {
          const ts = Number(status.last_updated);
          dateObj = new Date(ts < 1e12 ? ts * 1000 : ts);
        }
        if (!isNaN(dateObj.getTime())) {
          document.getElementById('last-updated-label').textContent = 
            `Update: ${dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB`;
        }
      }

      // Isi Form Konfigurasi jika user tidak sedang mengetik
      if (!appState.isFormDirty) {
        plantInput.value = config.plant_type || '';
        rangeInput.value = config.moisture_threshold ?? 35;
        numInput.value = config.moisture_threshold ?? 35;
      }

      // PENCOCOKAN SINKRONISASI (config.moisture_threshold vs status.applied_threshold)
      const targetThresh = Number(config.moisture_threshold);
      const appliedThresh = Number(status.applied_threshold);
      
      document.getElementById('debug-config-thresh').textContent = `${targetThresh}%`;
      document.getElementById('debug-applied-thresh').textContent = isNaN(appliedThresh) ? 'Belum lapor' : `${appliedThresh}%`;

      const syncBadge = document.getElementById('sync-status-badge');
      if (!isNaN(appliedThresh) && targetThresh === appliedThresh) {
        syncBadge.className = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium bg-[#b7e021]/10 text-[#b7e021] border border-[#b7e021]/20";
        syncBadge.innerHTML = `<i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-[#b7e021]"></i><span>Tersinkronisasi (ESP32: ${appliedThresh}%)</span>`;
      } else {
        syncBadge.className = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium bg-amber-500/10 text-amber-300 border border-amber-500/20";
        syncBadge.innerHTML = `<i data-lucide="clock" class="w-3.5 h-3.5 animate-pulse text-amber-300"></i><span>Menunggu ESP32 (${isNaN(appliedThresh) ? '?' : appliedThresh}% → ${targetThresh}%)</span>`;
      }

      lucide.createIcons();
    }

    // ==========================================
    // HELPER: FORMAT WAKTU LOG (Tanggal & Jam)
    // ==========================================
    // "Jangkar waktu perangkat" menghubungkan uptime_sec ESP32 (millis()/1000) ke waktu dinding (ms),
    // sehingga log lama yang hanya punya uptime_sec tetap bisa ditampilkan sebagai tanggal & jam.
    const LOG_ANCHOR_KEY = 'terrasense.logAnchor';
    let logAnchor = null; // { uptimeSec: number, wallMs: number }
    try {
      const savedAnchor = JSON.parse(localStorage.getItem(LOG_ANCHOR_KEY) || 'null');
      if (savedAnchor && Number.isFinite(savedAnchor.uptimeSec) && Number.isFinite(savedAnchor.wallMs)) {
        logAnchor = savedAnchor;
      }
    } catch (_) {
      logAnchor = null;
    }

    function simpanLogAnchor(uptimeSec, wallMs) {
      const up = Number(uptimeSec);
      const wall = Number(wallMs);
      if (!Number.isFinite(up) || up < 0 || !Number.isFinite(wall) || wall <= 0) return;
      logAnchor = { uptimeSec: up, wallMs: wall };
      try {
        localStorage.setItem(LOG_ANCHOR_KEY, JSON.stringify(logAnchor));
      } catch (_) { /* abaikan jika localStorage penuh / diblokir */ }
    }

    // Menerima: epoch detik/milidetik (number atau string angka dari REST API),
    // ISO string, Date, dan Firestore Timestamp ({ toDate() } / { seconds }).
    function parseWaktuAbsolut(value) {
      if (value === undefined || value === null || value === '') return null;

      if (typeof value.toDate === 'function') {
        const d = value.toDate();
        return isNaN(d.getTime()) ? null : d;
      }
      if (value instanceof Date) {
        return isNaN(value.getTime()) ? null : value;
      }
      if (typeof value === 'object' && value.seconds !== undefined) {
        const d = new Date(Number(value.seconds) * 1000);
        return isNaN(d.getTime()) ? null : d;
      }

      const str = String(value).trim();
      if (str === '') return null;
      if (/^\d+(\.\d+)?$/.test(str)) {
        const ts = Number(str);
        if (!Number.isFinite(ts) || ts <= 0) return null;
        const d = new Date(ts < 1e12 ? ts * 1000 : ts); // < 1e12 => masih satuan detik
        return isNaN(d.getTime()) ? null : d;
      }

      const d = new Date(str);
      return isNaN(d.getTime()) ? null : d;
    }

    function formatTanggalJam(dateObj) {
      if (!dateObj || isNaN(dateObj.getTime())) return '';
      const day = String(dateObj.getDate()).padStart(2, '0');
      const month = String(dateObj.getMonth() + 1).padStart(2, '0');
      const year = dateObj.getFullYear();
      const hour = String(dateObj.getHours()).padStart(2, '0');
      const minute = String(dateObj.getMinutes()).padStart(2, '0');
      const second = String(dateObj.getSeconds()).padStart(2, '0');
      return `[${day}/${month}/${year} - ${hour}:${minute}:${second}]`;
    }

    // Fallback bila belum ada acuan waktu sama sekali: durasi uptime format jam:menit:detik
    function formatDurasiUptime(totalDetik) {
      const s = Math.max(0, Math.floor(Number(totalDetik) || 0));
      const jam = String(Math.floor(s / 3600)).padStart(2, '0');
      const menit = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const detik = String(s % 60).padStart(2, '0');
      return `+${jam}:${menit}:${detik}`;
    }

    // Label waktu untuk satu log -> "[dd/mm/yyyy - HH:MM:SS]"
    function getLogTimeLabel(log) {
      // 1. Prioritas utama: timestamp absolut dari perangkat (epoch / ISO / Firestore Timestamp)
      const waktuAbsolut = parseWaktuAbsolut(log.timestamp ?? log.created_at ?? log.time);
      if (waktuAbsolut) return formatTanggalJam(waktuAbsolut);

      // 2. Turunkan dari uptime_sec + jangkar waktu perangkat
      const uptime = Number(log.uptime_sec);
      if (log.uptime_sec !== undefined && log.uptime_sec !== null && Number.isFinite(uptime)) {
        if (logAnchor) {
          const turunan = new Date(logAnchor.wallMs + (uptime - logAnchor.uptimeSec) * 1000);
          if (!isNaN(turunan.getTime())) return formatTanggalJam(turunan);
        }
        // Belum ada acuan waktu (mis. ESP32 belum mengirim timestamp) -> tampilkan durasi, bukan "t+1 detik"
        return formatDurasiUptime(uptime);
      }
      return '';
    }

    // ==========================================
    // FUNGSI: RENDER RIWAYAT LOG ESP32
    // ==========================================
    function renderLogs() {
      const container = document.getElementById('log-container');
      if (!container) return;

      const logs = [...appState.logs].reverse(); // Terbaru di atas
      if (logs.length === 0) {
        container.innerHTML = `
          <div class="text-xs text-gray-500 text-center py-4">
            Belum ada log aktivitas ESP32.
          </div>
        `;
        return;
      }

      container.innerHTML = logs.map(log => {
        const level = String(log.level || 'INFO').toUpperCase();
        const msg = log.message || '-';
        const waktuTampil = getLogTimeLabel(log);
        const levelClass = level === 'ACTION' ? 'bg-[#b7e021]/10 text-[#b7e021] border-[#b7e021]/25'
          : level === 'WARN' ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
          : 'bg-[#161920] text-gray-300 border-white/[0.06]';

        return `
          <div class="flex items-start gap-2.5 px-3 py-2 rounded-lg border ${levelClass} text-xs font-mono">
            <span class="font-bold text-[10px] uppercase shrink-0 px-1 py-0.5 rounded bg-white/[0.06]">${level}</span>
            <div class="flex-1 leading-relaxed">${escapeHtml(msg)}</div>
            <span class="ml-auto text-[10px] text-gray-400 shrink-0 whitespace-nowrap">${waktuTampil}</span>
          </div>
        `;
      }).join('');
    }


    // =========================================================================
    // 5. KONEKSI FIREBASE FIRESTORE REAL-TIME (Atau Mode Simulasi)
    // =========================================================================
    if (!isDemoMode) {
      try {
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);

        // Update Header Badge ke Live Firestore
        const badge = document.getElementById('connection-badge');
        badge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium bg-[#b7e021]/15 text-[#b7e021] border border-[#b7e021]/30";
        badge.innerHTML = `<span class="relative flex h-2 w-2 rounded-full bg-[#b7e021] pulse-dot"></span><span>Firestore Live</span>`;
        document.getElementById('demo-banner').classList.add('hidden');

        // Listener Real-time Dokumen: aquarium_plant/status
        onSnapshot(doc(db, "aquarium_plant", "status"), (snapshot) => {
          if (snapshot.exists()) {
            const statusData = snapshot.data();
            appState.status = { ...appState.status, ...statusData };
            // Jika dokumen status memuat uptime_sec, pakai last_updated sebagai jangkar waktu perangkat
            const waktuStatus = parseWaktuAbsolut(statusData.last_updated ?? statusData.updated_at);
            if (waktuStatus && statusData.uptime_sec !== undefined && Number.isFinite(Number(statusData.uptime_sec))) {
              simpanLogAnchor(Number(statusData.uptime_sec), waktuStatus.getTime());
            }
            renderDashboard();
          }
        }, (error) => {
          console.error("Firestore status error:", error);
          showToast("Gagal membaca dokumen status Firestore", "error");
        });

        // Listener Real-time Dokumen: aquarium_plant/config
        onSnapshot(doc(db, "aquarium_plant", "config"), (snapshot) => {
          if (snapshot.exists()) {
            appState.config = { ...appState.config, ...snapshot.data() };
            renderDashboard();
          }
        }, (error) => {
          console.error("Firestore config error:", error);
        });

        // Listener Real-time Sub-koleksi: aquarium_plant/status/logs
        const logsRef = collection(doc(db, "aquarium_plant", "status"), "logs");
        const logsQuery = query(logsRef, orderBy("uptime_sec", "desc"));
        let isSnapshotPertama = true;
        onSnapshot(logsQuery, (snapshot) => {
          const logs = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            logs.push(data);
            // Jangkar paling akurat: log yang sudah membawa timestamp absolut + uptime_sec
            const waktuLog = parseWaktuAbsolut(data.timestamp ?? data.created_at ?? data.time);
            if (waktuLog && data.uptime_sec !== undefined && Number.isFinite(Number(data.uptime_sec))) {
              simpanLogAnchor(Number(data.uptime_sec), waktuLog.getTime());
            }
          });

          // Log baru yang masuk saat halaman terbuka: waktu terima ~ waktu tulis ESP32
          if (!isSnapshotPertama) {
            snapshot.docChanges().forEach((change) => {
              if (change.type !== 'added') return;
              const data = change.doc.data();
              const adaTimestamp = parseWaktuAbsolut(data.timestamp ?? data.created_at ?? data.time);
              if (!adaTimestamp && data.uptime_sec !== undefined && Number.isFinite(Number(data.uptime_sec))) {
                simpanLogAnchor(Number(data.uptime_sec), Date.now());
              }
            });
          }
          isSnapshotPertama = false;

          appState.logs = logs;
          renderLogs();
        }, (error) => {
          console.error("Firestore logs error:", error);
        });

      } catch (err) {
        console.error("Inisialisasi Firebase gagal:", err);
        showToast("Konfigurasi Firebase tidak valid", "error");
      }
    } else {
      // Aktifkan tombol simulasi siklus ESP32 untuk pengujian UI
      const simBtn = document.getElementById('btn-simulate-esp');
      simBtn.classList.remove('hidden');
      simBtn.classList.add('inline-flex');
      renderDashboard();
    }

    // Fungsi Simulasi Siklus 10 Detik ESP32 (Khusus Mode Simulasi)
    let simUptimeSec = 0;
    window.simulateEspCycle = () => {
      // ESP32 membaca target threshold terbaru dari config dan menerapkannya
      appState.status.applied_threshold = Number(appState.config.moisture_threshold);
      
      // Simulasi fluktuasi kecil sensor
      const delta = Math.floor(Math.random() * 5) - 2; // -2 sampai +2
      appState.status.soil_moisture = Math.max(10, Math.min(90, appState.status.soil_moisture + delta));
      appState.status.air_temp = Number((27.0 + (Math.random() * 1.4 - 0.7)).toFixed(1));
      appState.status.air_humidity = Math.max(40, Math.min(90, appState.status.air_humidity + (Math.floor(Math.random() * 3) - 1)));
      
      // Logika pompa otomatis berdasarkan applied_threshold yang baru
      appState.status.pump_status = appState.status.soil_moisture < appState.status.applied_threshold ? "ON" : "OFF";
      appState.status.last_updated = new Date();

      // Log simulasi: bentuk data sama seperti yang dikirim ESP32 (timestamp epoch detik)
      simUptimeSec += 10;
      const pumpOn = appState.status.pump_status === "ON";
      appState.logs.push({
        level: pumpOn ? "ACTION" : "INFO",
        message: pumpOn
          ? `Tanah kering (${appState.status.soil_moisture}%), Pompa dinyalakan.`
          : `Kelembapan tercukupi (${appState.status.soil_moisture}%), Pompa dimatikan.`,
        uptime_sec: simUptimeSec,
        timestamp: Math.floor(Date.now() / 1000)
      });
      renderLogs();

      renderDashboard();
      showToast(`Siklus ESP32 selesai! Threshold ${appState.status.applied_threshold}% diterapkan.`);
    };

    // =========================================================================
    // 6. SIMPAN KONFIGURASI KE FIRESTORE (aquarium_plant/config)
    // =========================================================================
    document.getElementById('config-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const newThreshold = parseInt(numInput.value, 10);
      const newPlantType = plantInput.value.trim();

      if (isNaN(newThreshold) || newThreshold < 5 || newThreshold > 95) {
        showToast("Batas kelembapan harus antara 5% - 95%", "error");
        return;
      }

      const btnSave = document.getElementById('btn-save-config');
      btnSave.disabled = true;

      try {
        if (!isDemoMode && db) {
          // Tulis ke Firestore dokumen config
          await setDoc(doc(db, "aquarium_plant", "config"), {
            moisture_threshold: newThreshold,
            plant_type: newPlantType,
            updated_at: serverTimestamp()
          }, { merge: true });
          
          appState.isFormDirty = false;
          showToast("Konfigurasi tersimpan! Menunggu sinkronisasi ESP32...");
        } else {
          // Update lokal di Mode Simulasi
          appState.config.moisture_threshold = newThreshold;
          appState.config.plant_type = newPlantType;
          appState.isFormDirty = false;
          renderDashboard();
          showToast("Disimpan di simulasi! Klik 'Simulasi Siklus ESP32' untuk menyinkronkan.");
        }
      } catch (err) {
        console.error("Gagal menyimpan config:", err);
        showToast("Gagal menulis ke Firestore. Periksa Firestore Rules!", "error");
      } finally {
        btnSave.disabled = false;
      }
    });

    // =========================================================================
    // 7. INTEGRASI GEMINI AI CHAT ASSISTANT (Mengirim Pertanyaan + Konteks Sensor)
    // =========================================================================
    const chatMessages = document.getElementById('chat-messages');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');

    function appendMessage(role, text) {
      const wrapper = document.createElement('div');
      if (role === 'user') {
        wrapper.className = "flex items-start justify-end gap-2.5";
        wrapper.innerHTML = `
          <div class="bg-[#b7e021] text-black font-semibold rounded-2xl rounded-tr-sm px-3.5 py-2.5 max-w-[85%] leading-relaxed shadow-sm text-xs sm:text-sm">
            ${escapeHtml(text)}
          </div>
        `;
      } else {
        wrapper.className = "flex items-start gap-2.5";
        wrapper.innerHTML = `
          <div class="w-6 h-6 rounded-md bg-[#b7e021]/20 text-[#b7e021] flex items-center justify-center shrink-0 mt-0.5">
            <i data-lucide="bot" class="w-3.5 h-3.5"></i>
          </div>
          <div class="bg-[#161920] border border-white/[0.06] text-gray-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 max-w-[85%] leading-relaxed whitespace-pre-line text-xs sm:text-sm">
            ${formatSimpleMarkdown(text)}
          </div>
        `;
      }
      chatMessages.appendChild(wrapper);
      lucide.createIcons();
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function appendTypingIndicator() {
      const id = 'typing-' + Date.now();
      const wrapper = document.createElement('div');
      wrapper.id = id;
      wrapper.className = "flex items-start gap-2.5";
      wrapper.innerHTML = `
        <div class="w-6 h-6 rounded-md bg-[#b7e021]/20 text-[#b7e021] flex items-center justify-center shrink-0 mt-0.5">
          <i data-lucide="bot" class="w-3.5 h-3.5"></i>
        </div>
        <div class="bg-[#161920] border border-white/[0.06] text-gray-400 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
          <span class="w-1.5 h-1.5 rounded-full bg-[#b7e021] animate-bounce"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-[#b7e021] animate-bounce" style="animation-delay: 0.15s"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-[#b7e021] animate-bounce" style="animation-delay: 0.3s"></span>
        </div>
      `;
      chatMessages.appendChild(wrapper);
      lucide.createIcons();
      chatMessages.scrollTop = chatMessages.scrollHeight;
      return id;
    }

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    function formatSimpleMarkdown(text) {
      let safe = escapeHtml(text);
      // Ubah **teks tebal** menjadi <strong>
      safe = safe.replace(/\*\*(.*?)\*\*/g, '<strong class="text-white font-bold">$1</strong>');
      return safe;
    }

    window.useQuickPrompt = (promptText) => {
      chatInput.value = promptText;
      chatForm.dispatchEvent(new Event('submit'));
    };

    window.clearChat = () => {
      chatMessages.innerHTML = `
        <div class="flex items-start gap-2.5">
          <div class="w-6 h-6 rounded-md bg-[#b7e021]/20 text-[#b7e021] flex items-center justify-center shrink-0 mt-0.5">
            <i data-lucide="bot" class="w-3.5 h-3.5"></i>
          </div>
          <div class="bg-[#161920] border border-white/[0.06] text-gray-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 max-w-[85%] leading-relaxed text-xs sm:text-sm">
            Riwayat chat dibersihkan. Ada yang ingin kamu tanyakan mengenai kondisi sensor atau perawatan tanamanmu?
          </div>
        </div>
      `;
      lucide.createIcons();
    };

    // Fallback respons cerdas berbasis data sensor jika endpoint Vercel /api/ask-gemini belum aktif
    function generateLocalFallbackResponse(question) {
      const { status, config } = appState;
      const isSync = Number(config.moisture_threshold) === Number(status.applied_threshold);
      const syncNote = isSync 
        ? `Batas penyiraman aktif di ESP32 sudah sesuai (${status.applied_threshold}%).`
        : `Catatan: Target batas baru (${config.moisture_threshold}%) belum diterapkan ESP32 (masih memakai ${status.applied_threshold}%).`;

      return `Berdasarkan data sensor **${config.plant_type}** saat ini:\n• Kelembapan Tanah: **${status.soil_moisture}%** (Batas ESP32: ${status.applied_threshold}%)\n• Suhu & Kelembapan Udara: **${status.air_temp}°C** / **${status.air_humidity}%**\n• Status Pompa: **${status.pump_status}**\n\n${status.soil_moisture < status.applied_threshold ? 'Tanah terdeteksi lebih kering dari batas minimal, sehingga sistem menyalakan penyiraman.' : 'Kelembapan tanah masih berada di atas batas minimal sehingga pompa dalam posisi siaga (OFF).'} ${syncNote}\n\n*(Mode Pratinjau: Setelah di-deploy ke Vercel dengan \`/api/ask-gemini\`, jawaban ini akan dihasilkan penuh oleh Gemini API).*`;
    }

    chatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const question = chatInput.value.trim();
      if (!question) return;

      chatInput.value = '';
      appendMessage('user', question);
      const typingId = appendTypingIndicator();

      // Siapkan payload konteks real-time untuk dikirim ke Vercel Serverless Function
      const payload = {
        question,
        sensorContext: {
          plant_type: appState.config.plant_type,
          soil_moisture: appState.status.soil_moisture,
          air_temp: appState.status.air_temp,
          air_humidity: appState.status.air_humidity,
          pressure: appState.status.pressure,
          pump_status: appState.status.pump_status,
          target_threshold: appState.config.moisture_threshold,
          applied_threshold: appState.status.applied_threshold
        }
      };

      try {
        const response = await fetch('/api/ask-gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        document.getElementById(typingId)?.remove();
        appendMessage('ai', data.answer || "Maaf, tidak ada respons dari AI.");
      } catch (err) {
        // Jika dijalankan lokal / pratinjau tanpa server Vercel, gunakan analisis lokal berbasis data sensor
        setTimeout(() => {
          document.getElementById(typingId)?.remove();
          appendMessage('ai', generateLocalFallbackResponse(question));
        }, 650);
      }
    });