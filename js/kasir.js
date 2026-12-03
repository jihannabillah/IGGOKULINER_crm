/**
 * ==============================================================
 * IGGO KULINER — TERMINAL KASIR ENGINE
 * Halaman Khusus Kasir Restoran untuk Input Stempel Transaksi
 * ==============================================================
 */

const KASIR_CONFIG = {
    SPREADSHEET_ID: "1Xe_lvitL8N7qhwQ1e0c7DQ4ErHnzWzGeImfHkyab7lc",
    SHEET_GID: "2034393288",
    DEFAULT_PIN_1: "1234",
    DEFAULT_PIN_2: "2005"
};

let currentKasirMember = null;
let currentCapCount = 0;
let transactionHistory = [];

window.addEventListener("DOMContentLoaded", () => {
    checkPinAuth();
    startClock();
    loadTotalMembers();
    loadTodayKasirStats();
    loadTransactionLog();
});

async function loadTodayKasirStats() {
    const stampsEl = document.getElementById("kasirTodayStamps");
    const rewardsEl = document.getElementById("kasirTodayRewards");
    if (!stampsEl && !rewardsEl) return;

    if (window.supabaseClient) {
        try {
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const { data, error } = await window.supabaseClient
                .from("stamp_transactions")
                .select("cap_added, cap_after, reward_claimed")
                .gte("created_at", todayStart.toISOString());

            if (!error && Array.isArray(data)) {
                const stampCount = data.reduce((sum, r) => sum + Number(r.cap_added || 1), 0);
                const rewardCount = data.filter(r =>
                    Boolean(r.reward_claimed) || Number(r.cap_after) === 5 || Number(r.cap_after) === 10
                ).length;
                if (stampsEl) stampsEl.textContent = stampCount;
                if (rewardsEl) rewardsEl.textContent = rewardCount;
                return;
            }
        } catch (e) {}
    }

    if (stampsEl) stampsEl.textContent = transactionHistory.length;
    if (rewardsEl) {
        rewardsEl.textContent = transactionHistory.filter(t => t.reward && t.reward !== "-").length;
    }
}

async function loadTotalMembers() {
    const el = document.getElementById("kasirTotalMemberCount");
    if (!el) return;
    if (window.supabaseClient) {
        try {
            const { count, error } = await window.supabaseClient
                .from("members")
                .select("*", { count: "exact", head: true });
            if (!error) {
                el.textContent = (count || 0) + " Member";
                return;
            }
        } catch (e) {}
    }
    try {
        const members = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
        el.textContent = members.length + " Member";
    } catch (e) {
        el.textContent = "0 Member";
    }
}

// 1. PIN SECURITY CONTROLLER
function checkPinAuth() {
    const auth = sessionStorage.getItem("iggo_kasir_auth");
    const modal = document.getElementById("pinModal");
    if (auth === "true") {
        if (modal) modal.classList.add("hidden");
    } else {
        if (modal) modal.classList.remove("hidden");
        const pinInput = document.getElementById("inputPin");
        if (pinInput) pinInput.focus();
    }
}

function handlePinSubmit(e) {
    e.preventDefault();
    const pin = document.getElementById("inputPin").value.trim();
    if (pin === KASIR_CONFIG.DEFAULT_PIN_1 || pin === KASIR_CONFIG.DEFAULT_PIN_2) {
        sessionStorage.setItem("iggo_kasir_auth", "true");
        document.getElementById("pinModal").classList.add("hidden");
    } else {
        alert("PIN Kasir Salah! Gunakan PIN demo: 1234 atau 2005.");
        document.getElementById("inputPin").value = "";
    }
}

function lockTerminal() {
    sessionStorage.removeItem("iggo_kasir_auth");
    checkPinAuth();
}

function startClock() {
    setInterval(() => {
        const el = document.getElementById("kasirLiveClock");
        if (el) {
            const now = new Date();
            el.textContent = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " WIB";
        }
    }, 1000);
}

// 2. SEARCH MEMBER IN KASIR
function quickKasirSelect(id) {
    document.getElementById("kasirQuery").value = id;
    kasirSearchMember();
}

async function kasirSearchMember() {
    const input = document.getElementById("kasirQuery");
    const query = input ? input.value.trim().toLowerCase() : "";
    if (!query) {
        alert("Silakan masukkan ID Member atau No. HP terlebih dahulu.");
        return;
    }

    const loading = document.getElementById("kasirLoading");
    const result = document.getElementById("kasirResultPanel");
    if (loading) loading.classList.remove("hidden");
    if (result) result.classList.add("hidden");

    let found = null;

    // 1. Cari di Supabase jika sudah dikonfigurasi
    if (window.supabaseClient) {
        try {
            const { data } = await window.supabaseClient
                .from("members")
                .select("*")
                .or(`id.ilike.${query},no_hp.ilike.%${query}%`)
                .limit(1)
                .maybeSingle();
            if (data) {
                found = {
                    idMember: data.id,
                    nama: data.nama,
                    hp: data.no_hp || "-",
                    tanggal: (data.created_at || "").split("T")[0] || "-",
                    totalCap: data.total_cap || 0
                };
            }
        } catch (err) {}
    }

    // 2. Cari di LocalStorage (iggo_members_db)
    if (!found) {
        try {
            const membersDb = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
            found = membersDb.find(m =>
                (m.idMember || "").toLowerCase() === query ||
                (m.hp || "").toLowerCase() === query ||
                (m.email || "").toLowerCase() === query
            ) || null;
        } catch (e) {
            found = null;
        }
    }

    if (loading) loading.classList.add("hidden");

    if (found) {
        currentKasirMember = found;
        currentCapCount = Number(found.totalCap) || 0;
        renderKasirMember();
        if (result) result.classList.remove("hidden");
    } else {
        alert("Data Member tidak ditemukan.\nPastikan ID Member (misal: IGK-001) atau No. HP benar.");
    }
    return;

    try {
        const url = `https://docs.google.com/spreadsheets/d/${KASIR_CONFIG.SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=${KASIR_CONFIG.SHEET_GID}&_t=${Date.now()}`;
        const res = await fetch(url, { cache: "no-store" });
        const text = await res.text();
        const jsonString = text.substring(text.indexOf("{"), text.lastIndexOf("}") + 1);
        const data = JSON.parse(jsonString);

        let rows = (data && data.table && data.table.rows) ? data.table.rows : [];
        let colMap = { nama: 1, hp: 3, tanggal: 5, email: 6, idMember: 7, totalCap: 9 };

        if (data.table && data.table.cols) {
            data.table.cols.forEach((col, idx) => {
                if (!col || !col.label) return;
                const lbl = col.label.trim().toLowerCase();
                if (lbl.includes("id") && lbl.includes("member")) colMap.idMember = idx;
                else if (lbl.includes("nama")) colMap.nama = idx;
                else if (lbl.includes("hp") || lbl.includes("wa")) colMap.hp = idx;
                else if (lbl.includes("tanggal")) colMap.tanggal = idx;
                else if (lbl.includes("total cap") || lbl.includes("cap")) colMap.totalCap = idx;
            });
        }

        const numOnly = query.replace(/[^0-9]/g, "");
        let found = null;

        for (let r of rows) {
            if (!r.c) continue;
            const getVal = (idx) => {
                if (!r.c[idx]) return "";
                return (r.c[idx].f || String(r.c[idx].v || "")).trim();
            };

            const idMember = getVal(colMap.idMember);
            const nama = getVal(colMap.nama);
            const hp = getVal(colMap.hp);
            const tanggal = getVal(colMap.tanggal);

            let totalCap = 0;
            if (r.c[colMap.totalCap] && r.c[colMap.totalCap].v !== null) {
                totalCap = Number(r.c[colMap.totalCap].v) || 0;
            }

            const matchId = idMember && idMember.toLowerCase() === query;
            const matchHp = numOnly.length >= 8 && hp.replace(/[^0-9]/g, "").endsWith(numOnly.slice(-8));

            if (matchId || matchHp) {
                found = {
                    idMember: idMember || query.toUpperCase(),
                    nama: nama || "Member VIP",
                    hp: hp || "-",
                    tanggal: tanggal || "-",
                    totalCap: totalCap
                };
                break;
            }
        }

        if (loading) loading.classList.add("hidden");

        if (found) {
            currentKasirMember = found;
            let finalCap = found.totalCap;
            const localSaved = localStorage.getItem("iggo_cap_override_" + found.idMember.toLowerCase());
            if (localSaved !== null) finalCap = Number(localSaved);
            currentCapCount = finalCap;
            renderKasirMember();
            if (result) result.classList.remove("hidden");
        } else {
            alert("Data Member tidak ditemukan.\nPastikan ID Member (misal: IGK-001) atau No. HP benar.");
        }
    } catch (err) {
        if (loading) loading.classList.add("hidden");
        console.error("Gagal membaca Google Sheets:", err);
        alert("Gagal membaca database Google Sheets. Pastikan koneksi internet aktif.");
    }
}

function renderKasirMember() {
    if (!currentKasirMember) return;
    const m = currentKasirMember;

    setKasirTxt("kasirMemberId", m.idMember);
    setKasirTxt("kasirMemberNama", m.nama);
    setKasirTxt("kasirMemberHp", m.hp);
    setKasirTxt("kasirMemberDate", m.tanggal);
    setKasirTxt("kasirNama", m.nama);
    setKasirTxt("kasirHp", m.hp);
    setKasirTxt("kasirTanggal", m.tanggal);
    setKasirTxt("kasirCapCount", currentCapCount);

    const statusEl = document.getElementById("kasirRewardStatus") || document.getElementById("kasirMilestoneStatus");
    if (statusEl) {
        if (currentCapCount >= 10) {
            statusEl.textContent = "👑 Cap 10: DISKON 50% SIAP DIKLAIM!";
            statusEl.className = "text-[10px] text-amber-900 font-extrabold block mt-1";
        } else if (currentCapCount >= 5) {
            statusEl.textContent = `🍹 Cap 5: FREE TEH AKTIF (Sisa ${10 - currentCapCount} cap)`;
            statusEl.className = "text-[10px] text-amber-800 font-bold block mt-1";
        } else {
            statusEl.textContent = `🎯 Sisa ${5 - currentCapCount} cap menuju Free Teh`;
            statusEl.className = "text-[10px] text-stone-600 font-medium block mt-1";
        }
    }

    // Render Grid 10 Stempel
    const grid = document.getElementById("kasirStampsGrid");
    if (grid) {
        grid.innerHTML = "";
        for (let i = 1; i <= 10; i++) {
            const isFilled = i <= currentCapCount;
            const slot = document.createElement("div");
            let base = "h-11 sm:h-12 flex flex-col items-center justify-center rounded-xl text-[10px] sm:text-xs font-bold transition-all p-0.5 text-center leading-none ";

            if (isFilled) {
                if (i === 5) {
                    slot.className = base + "bg-amber-400 text-stone-900 border-2 border-yellow-500 shadow-sm font-extrabold";
                    slot.innerHTML = "<span>🍹</span><span class='text-[7px] sm:text-[8px] font-black mt-0.5'>Cap 5</span>";
                } else if (i === 10) {
                    slot.className = base + "bg-gradient-to-r from-yellow-400 to-amber-500 text-stone-900 border-2 border-yellow-600 shadow-md font-black";
                    slot.innerHTML = "<span>👑</span><span class='text-[7px] sm:text-[8px] font-black mt-0.5'>50%</span>";
                } else {
                    slot.className = base + "bg-iggo-maroon text-white border border-red-900 shadow-xs";
                    slot.innerHTML = "<span>🍤</span><span class='text-[7px] sm:text-[8px] mt-0.5'>" + i + "</span>";
                }
            } else {
                slot.className = base + "bg-stone-100 text-stone-400 border border-dashed border-stone-300";
                slot.innerHTML = "<span class='font-mono font-medium'>" + i + "</span>";
            }
            grid.appendChild(slot);
        }
    }
}

// 3. ACTION: TAMBAH 1 STEMPEL TRANSAKSI (SINKRON REAL-TIME DENGAN SERVER & HP)
async function kasirAddStamp() {
    if (!currentKasirMember) return;
    const memberId = currentKasirMember.idMember.toLowerCase();

    if (currentCapCount >= 10) {
        if (!confirm("Pelanggan ini sudah mencapai 10 cap (Maksimal). Apakah Anda ingin mereset siklus loyalty kartu ini?")) {
            return;
        }
        currentCapCount = 0;
    }

    currentCapCount++;

    // Simpan ke iggo_members_db (LocalStorage) agar langsung sinkron ke pelanggan.html & pass.html
    try {
        const membersDb = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
        const idx = membersDb.findIndex(m => (m.idMember || "").toLowerCase() === memberId);
        if (idx !== -1) {
            membersDb[idx].totalCap = currentCapCount;
            localStorage.setItem("iggo_members_db", JSON.stringify(membersDb));
        }
    } catch (e) {}

    // Simpan ke Supabase jika sudah dikonfigurasi
    if (window.supabaseClient) {
        try {
            await window.supabaseClient
                .from("members")
                .update({ total_cap: currentCapCount })
                .ilike("id", memberId);
        } catch (err) {}
    }

    localStorage.setItem("iggo_cap_override_" + memberId, currentCapCount);

    renderKasirMember();

    // Catat ke log shift
    let rewardNotice = "-";
    if (currentCapCount === 5) {
        rewardNotice = "🍹 Klaim Free Es Teh Jumbo";
        showRewardCelebration("🍹", "Cap ke-5 Tercapai!", "Pelanggan berhak mendapatkan <strong>1 Porsi Gratis Es Teh Jumbo Segar</strong>!");
    } else if (currentCapCount === 10) {
        rewardNotice = "👑 Klaim DISKON 50% All Menu";
        showRewardCelebration("👑", "Cap ke-10 Tercapai (Hadiah Utama)!", "Pelanggan berhak mendapatkan <strong>Diskon 50% untuk Seluruh Menu</strong> transaksi ini!");
    }

    addTransactionToLog(currentKasirMember.idMember, currentKasirMember.nama, currentCapCount, rewardNotice);
    if (window.supabaseClient) {
        try {
            const session = typeof getSession === "function" ? getSession() : null;
            const { error: txErr } = await window.supabaseClient.from("stamp_transactions").insert([{
                member_id: currentKasirMember.idMember,
                kasir_id: session ? session.id : null,
                cap_added: 1,
                cap_after: currentCapCount,
                reward_claimed: rewardNotice !== "-" ? rewardNotice : null
            }]);
            if (txErr) console.warn("Gagal mencatat ke stamp_transactions:", txErr.message);
        } catch (err) {
            console.warn("Error mencatat ke stamp_transactions:", err);
        }
    }
    loadTodayKasirStats();
}

async function kasirResetToSheet() {
    if (!currentKasirMember) return;
    const memberId = currentKasirMember.idMember.toLowerCase();
    if (confirm("Reset stempel member " + currentKasirMember.nama + " menjadi 0 / 10?")) {
        try {
            const membersDb = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
            const idx = membersDb.findIndex(m => (m.idMember || "").toLowerCase() === memberId);
            if (idx !== -1) {
                membersDb[idx].totalCap = 0;
                localStorage.setItem("iggo_members_db", JSON.stringify(membersDb));
            }
        } catch (e) {}

        if (window.supabaseClient) {
            try {
                await window.supabaseClient
                    .from("members")
                    .update({ total_cap: 0 })
                    .ilike("id", memberId);
            } catch (err) {}
        }

        localStorage.removeItem("iggo_cap_override_" + memberId);
        currentCapCount = 0;
        renderKasirMember();
        if (typeof showToast === "function") {
            showToast("Stempel berhasil di-reset menjadi 0 / 10.", "success");
        }
    }
}

function printKasirReceipt() {
    if (!currentKasirMember) {
        if (typeof showToast === "function") showToast("Cari member terlebih dahulu.", "info");
        return;
    }
    const rewardText = currentCapCount >= 10
        ? "DISKON 50% ALL MENU (Siap Klaim)"
        : currentCapCount >= 5
            ? "FREE ES TEH JUMBO (Siap Klaim)"
            : `Sisa ${5 - currentCapCount} cap menuju Free Es Teh`;

    const win = window.open("", "_blank", "width=500,height=650");
    win.document.write(`
        <html><head><title>Struk IGGO Kuliner</title>
        <style>
            @page { size: 80mm 140mm; margin: 4mm; }
            body { font-family: 'Courier New', monospace; width: 72mm; margin: 0 auto; padding: 6px; font-size: 12px; line-height: 1.4; color: #111; box-sizing: border-box; }
            .center { text-align: center; }
            .line { border-top: 1.5px dashed #333; margin: 14px 0; }
            .bold { font-weight: bold; }
            @media print { body { border: none; margin: 0 auto; } }
        </style></head><body>
            <div class="center">
                <div class="bold" style="font-size:20px; color:#6B1414;">IGGO KULINER</div>
                <div style="font-size:13px;">Iwan Goreng-Goreng (Since 2005)</div>
                <div style="font-size:13px;">Jl. Kol. Abunjani No. 28, Sipin</div>
            </div>
            <div class="line"></div>
            <div>Tanggal : ${new Date().toLocaleString("id-ID")}</div>
            <div>ID      : <span class="bold">${currentKasirMember.idMember}</span></div>
            <div>Nama    : <span class="bold">${currentKasirMember.nama}</span></div>
            <div class="line"></div>
            <div class="center bold" style="font-size:20px; margin: 8px 0;">TOTAL CAP: ${currentCapCount} / 10</div>
            <div class="center" style="font-size:14px;">${rewardText}</div>
            <div class="line"></div>
            <div class="center" style="font-size:13px;">Terima kasih atas kunjungan Anda!</div>
            <script>window.onload = () => { setTimeout(() => window.print(), 200); }<\/script>
        </body></html>
    `);
    win.document.close();
}

async function loadTransactionLog() {
    const container = document.getElementById("kasirLogContainer");
    if (!container) return;

    if (window.supabaseClient) {
        try {
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const { data, error } = await window.supabaseClient
                .from("stamp_transactions")
                .select("member_id, cap_after, reward_claimed, created_at, members(nama)")
                .gte("created_at", todayStart.toISOString())
                .order("created_at", { ascending: false })
                .limit(50);

            if (!error && Array.isArray(data) && data.length > 0) {
                transactionHistory = data.map(row => ({
                    time: new Date(row.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
                    id: row.member_id,
                    nama: (row.members && row.members.nama) ? row.members.nama : row.member_id,
                    cap: row.cap_after,
                    reward: row.reward_claimed || "-"
                }));
                container.innerHTML = transactionHistory.map(item => renderLogRowHtml(item)).join("");
                const logCount = document.getElementById("logCount");
                if (logCount) logCount.textContent = transactionHistory.length + " Transaksi";
                return;
            }
        } catch (e) {
            console.warn("Gagal memuat riwayat shift dari Supabase, fallback lokal:", e);
        }
    }

    try {
        transactionHistory = JSON.parse(localStorage.getItem("iggo_kasir_shift_log") || "[]");
    } catch (e) {
        transactionHistory = [];
    }
    if (transactionHistory.length === 0) return;
    container.innerHTML = transactionHistory.map(item => renderLogRowHtml(item)).join("");
    const logCount = document.getElementById("logCount");
    if (logCount) logCount.textContent = transactionHistory.length + " Transaksi";
}

// ==============================================================
// 5. QR CODE SCANNER KAMERA (HTML5-QRCODE)
// ==============================================================
let html5QrScanner = null;
let isQrHandling = false;

function extractMemberIdFromQr(decodedText) {
    const raw = String(decodedText || "").trim();
    try {
        if (raw.startsWith("http://") || raw.startsWith("https://")) {
            const urlObj = new URL(raw);
            const paramId = urlObj.searchParams.get("id");
            if (paramId) return paramId.trim();
        }
    } catch (e) {}
    const igkMatch = raw.match(/(IGK-\d+)/i);
    if (igkMatch) return igkMatch[1].toUpperCase();
    return raw;
}

async function openQrScannerModal() {
    const modal = document.getElementById("qrScannerModal");
    const statusEl = document.getElementById("qrScannerStatus");
    if (!modal) return;

    if (typeof Html5Qrcode === "undefined") {
        if (typeof showToast === "function") showToast("Library scanner QR belum termuat. Periksa koneksi internet.", "error");
        else alert("Library scanner QR belum termuat.");
        return;
    }

    modal.classList.remove("hidden");
    if (typeof lucide !== "undefined") lucide.createIcons();
    if (statusEl) statusEl.textContent = "Membuka kamera...";
    isQrHandling = false;

    try {
        html5QrScanner = new Html5Qrcode("qrReaderBox");
        const onScanSuccess = async (decodedText) => {
            if (isQrHandling) return;
            isQrHandling = true;
            const memberId = extractMemberIdFromQr(decodedText);
            await closeQrScannerModal();

            const input = document.getElementById("kasirQuery");
            if (input) input.value = memberId;
            if (typeof showToast === "function") {
                showToast(`QR terdeteksi: ${memberId}`, "success");
            }
            if (typeof kasirSearchMember === "function") {
                kasirSearchMember();
            }
        };

        const config = { fps: 10, qrbox: { width: 220, height: 220 } };
        try {
            await html5QrScanner.start({ facingMode: "environment" }, config, onScanSuccess);
        } catch (envErr) {
            await html5QrScanner.start({ facingMode: "user" }, config, onScanSuccess);
        }
        if (statusEl) statusEl.textContent = "Kamera aktif • Arahkan ke QR Code kartu member";
    } catch (err) {
        console.warn("Gagal membuka kamera QR:", err);
        if (statusEl) {
            statusEl.textContent = "Tidak dapat mengakses kamera. Pastikan izin kamera diaktifkan di browser.";
        }
    }
}

async function closeQrScannerModal() {
    const modal = document.getElementById("qrScannerModal");
    if (html5QrScanner) {
        try {
            if (html5QrScanner.isScanning) {
                await html5QrScanner.stop();
            }
            await html5QrScanner.clear();
        } catch (e) {}
        html5QrScanner = null;
    }
    if (modal) modal.classList.add("hidden");
}

function renderLogRowHtml({ time, id, nama, cap, reward }) {
    const isReward = reward && reward !== "-";
    const badgeHtml = isReward
        ? `<span class="bg-amber-100 text-amber-800 border border-amber-300 font-bold px-2.5 py-0.5 rounded-full text-[11px]">🎁 Klaim Reward • ${reward}</span>`
        : `<span class="bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold px-2.5 py-0.5 rounded-full text-[11px]">+1 Cap</span>`;
    return `
        <div class="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-100 rounded-xl px-3.5 py-2.5">
            <div class="flex items-center gap-2.5">
                <span class="text-stone-400 font-mono">${time}</span>
                <span class="font-bold text-iggo-maroon">${id}</span>
                <span class="font-semibold text-stone-800">${nama}</span>
            </div>
            <div class="flex items-center gap-2.5">
                <span class="bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded">${cap} / 10 Cap</span>
                ${badgeHtml}
            </div>
        </div>
    `;
}

function addTransactionToLog(id, nama, cap, reward) {
    const time = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    const entry = { time, id, nama, cap, reward };
    transactionHistory.unshift(entry);
    try {
        localStorage.setItem("iggo_kasir_shift_log", JSON.stringify(transactionHistory));
    } catch (e) {}

    const container = document.getElementById("kasirLogContainer");
    if (container) {
        if (transactionHistory.length === 1) {
            container.innerHTML = renderLogRowHtml(entry);
        } else {
            container.insertAdjacentHTML("afterbegin", renderLogRowHtml(entry));
        }
    }

    const logCount = document.getElementById("logCount");
    if (logCount) logCount.textContent = transactionHistory.length + " Transaksi";
}

// 4. CELEBRATION MODAL
function showRewardCelebration(icon, title, desc) {
    const modal = document.getElementById("rewardModal");
    document.getElementById("rewardModalIcon").textContent = icon;
    document.getElementById("rewardModalTitle").textContent = title;
    document.getElementById("rewardModalDesc").innerHTML = desc;
    if (modal) modal.classList.remove("hidden");
}

function closeRewardModal() {
    const modal = document.getElementById("rewardModal");
    if (modal) modal.classList.add("hidden");
}

function setKasirTxt(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val !== undefined && val !== null ? val : "-";
}
