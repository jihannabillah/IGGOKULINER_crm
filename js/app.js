/**
 * ==============================================================
 * IGGO KULINER — CORE CRM & LOYALTY ENGINE
 * Iwan Goreng-Goreng (Since 2005)
 * ==============================================================
 * 
 * Features:
 * 1. Google Sheets GViz Real-time Database Reader with Error Isolation
 * 2. Headless Google Form Registration Integration (No Login Required)
 * 3. Modern Luxury VIP Member Card (Front & Back - Obsidian & Gold Style)
 * 4. Separate 10-Stamp Interactive Loyalty Card with Milestone Rewards
 * 5. Robust QR Code & URL Routing (Auto-detects ?id=... and #portalCek?id=...)
 * 6. LocalStorage Caching for Instant Card Re-opening
 * 7. Cashier Simulation Panel for Presentations
 */

// ==============================================================
// 1. GLOBAL CONFIGURATION & CONSTANTS
// ==============================================================
const CONFIG = {
    SPREADSHEET_ID: "1Xe_lvitL8N7qhwQ1e0c7DQ4ErHnzWzGeImfHkyab7lc",
    SHEET_GID: "2034393288",
    GOOGLE_FORM_VIEW_URL: "https://docs.google.com/forms/d/e/1FAIpQLSckXFMlNVy-K0sozoJkI-Chx5uKuJaAT0sIZFyDg96AlTF8dA/viewform",
    FORM_RESPONSE_URL: "https://docs.google.com/forms/d/e/1FAIpQLSckXFMlNVy-K0sozoJkI-Chx5uKuJaAT0sIZFyDg96AlTF8dA/formResponse",
    STORAGE_KEY: "iggo_crm_active_member",
    SERVER_IP: "10.229.253.125"
};

// Application State
let currentMemberData = null;
let isFormSubmitted = false;
let simulatedStampCount = null;

// Dynamic Server IP Helpers (Memastikan QR Code selalu akurat & dapat dibuka HP)
function getServerOrigin() {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "[::]") {
        return window.location.origin;
    }
    const savedIp = localStorage.getItem("iggo_server_ip") || CONFIG.SERVER_IP || "10.229.253.125";
    return `http://${savedIp}:3000`;
}

function changeServerIp() {
    const current = localStorage.getItem("iggo_server_ip") || CONFIG.SERVER_IP || "10.229.253.125";
    const newIp = prompt("Masukkan Alamat IP Wi-Fi Komputer Anda (contoh: 10.229.253.125):", current);
    if (newIp && newIp.trim()) {
        localStorage.setItem("iggo_server_ip", newIp.trim());
        updateDisplayServerIp();
        if (currentMemberData) renderCard(currentMemberData);
        alert("Alamat IP Host QR berhasil diubah ke: " + newIp.trim() + ":3000\nQR Code kartu member otomatis diperbarui!");
    }
}

function updateDisplayServerIp() {
    const el = document.getElementById("displayServerIp");
    if (el) {
        const savedIp = localStorage.getItem("iggo_server_ip") || CONFIG.SERVER_IP || "10.229.253.125";
        el.textContent = `${savedIp}:3000`;
    }
}

async function autoDetectServerIp() {
    updateDisplayServerIp();
}

function copyPassLink() {
    if (!currentMemberData) return;
    const baseOrigin = getServerOrigin();
    const targetUrl = `${baseOrigin}/pass.html?id=${encodeURIComponent(currentMemberData.idMember)}`;
    navigator.clipboard.writeText(targetUrl).then(() => {
        alert("Tautan Sistem VIP Pass berhasil disalin ke clipboard:\n" + targetUrl);
    }).catch(() => {
        prompt("Salin tautan ini:", targetUrl);
    });
}

// Safe DOM Setters (Mencegah runtime crash jika salah satu ID DOM absen)
function setElText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = (text !== undefined && text !== null) ? text : "-";
}

function setElSrc(id, src) {
    const el = document.getElementById(id);
    if (el) el.src = src || "";
}

// ==============================================================
// 2. INITIALIZATION & URL ROUTING
// ==============================================================
if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", initApp);
} else {
    initApp();
}

function initApp() {
    updateDisplayServerIp();
    autoDetectServerIp();

    // Set default tanggal pendaftaran ke hari ini (YYYY-MM-DD)
    const today = new Date().toISOString().split("T")[0];
    const tglInput = document.getElementById("regTanggal");
    if (tglInput) tglInput.value = today;

    // Robust URL Query & Hash Parsing
    // Mendukung ?id=IGK-001 ATAU #portalCek?id=IGK-001 ATAU ?id=IGK-001#portalCek
    let queryId = "";
    const searchParams = new URLSearchParams(window.location.search);
    queryId = searchParams.get("id") || searchParams.get("wa") || searchParams.get("email");

    if (!queryId && window.location.hash.includes("?")) {
        const hashQuery = window.location.hash.substring(window.location.hash.indexOf("?") + 1);
        const hashParams = new URLSearchParams(hashQuery);
        queryId = hashParams.get("id") || hashParams.get("wa") || hashParams.get("email");
    }

    const isPassRequested = searchParams.get("view") === "pass" || window.location.hash.includes("view=pass") || Boolean(queryId);

    if (queryId) {
        const qEl = document.getElementById("queryInput");
        if (qEl) qEl.value = queryId;
        if (isPassRequested) {
            enterMemberPassMode();
        } else {
            const portal = document.getElementById("portalCek");
            if (portal) portal.scrollIntoView({ behavior: "smooth" });
        }
        searchMember();
    } else {
        autoLoadLoggedInMember();
    }
}

function applyMemberUiState(isRegistered) {
    const portalContent = document.getElementById("portalContent");
    const regSection = document.getElementById("daftar");
    const navDaftar = document.getElementById("navDaftarBtn");
    const heroDaftar = document.getElementById("heroDaftarBtn");
    const loading = document.getElementById("loadingIndicator");
    const emptyNotice = document.getElementById("memberEmptyNotice");

    if (loading) loading.classList.add("hidden");

    if (isRegistered) {
        if (portalContent) portalContent.classList.remove("hidden");
        if (regSection) regSection.classList.add("hidden");
        if (navDaftar) navDaftar.classList.add("hidden");
        if (heroDaftar) heroDaftar.classList.add("hidden");
        if (emptyNotice) emptyNotice.remove();
    } else {
        if (portalContent) portalContent.classList.add("hidden");
        if (regSection) regSection.classList.remove("hidden");
        if (navDaftar) navDaftar.classList.remove("hidden");
        if (heroDaftar) heroDaftar.classList.remove("hidden");
    }
}

async function autoLoadLoggedInMember() {
    let session = typeof getSession === "function" ? getSession() : null;
    let authUserId = session ? session.id : null;
    let authEmail = session ? session.email : null;
    let authNama = session ? session.nama : null;

    if (window.supabaseClient) {
        const loading = document.getElementById("loadingIndicator");
        if (loading) loading.classList.remove("hidden");

        try {
            const { data: authData } = await window.supabaseClient.auth.getUser();
            if (authData && authData.user) {
                authUserId = authData.user.id || authUserId;
                authEmail = authData.user.email || authEmail;
                authNama = (authData.user.user_metadata && authData.user.user_metadata.nama) || authNama;
            }
        } catch (e) {}

        if (authUserId || authEmail || authNama) {
            try {
                let data = null;
                let lastError = null;

                if (authUserId) {
                    const resById = await window.supabaseClient
                        .from("members")
                        .select("*")
                        .eq("user_id", authUserId)
                        .limit(1)
                        .maybeSingle();
                    if (resById && resById.error) lastError = resById.error;
                    if (resById && resById.data) data = resById.data;
                }

                if (!data && authEmail) {
                    const resByEmail = await window.supabaseClient
                        .from("members")
                        .select("*")
                        .ilike("email", authEmail.trim())
                        .limit(1)
                        .maybeSingle();
                    if (resByEmail && resByEmail.error) lastError = resByEmail.error;
                    if (resByEmail && resByEmail.data) {
                        data = resByEmail.data;
                        if (!data.user_id && authUserId) {
                            await window.supabaseClient
                                .from("members")
                                .update({ user_id: authUserId })
                                .eq("id", data.id);
                            data.user_id = authUserId;
                        }
                    }
                }

                if (!data && authNama) {
                    const resByNama = await window.supabaseClient
                        .from("members")
                        .select("*")
                        .ilike("nama", authNama.trim())
                        .limit(1)
                        .maybeSingle();
                    if (resByNama && resByNama.error) lastError = resByNama.error;
                    if (resByNama && resByNama.data) data = resByNama.data;
                }

                if (data) {
                    const member = {
                        idMember: data.id,
                        nama: data.nama,
                        alamat: data.alamat || "-",
                        hp: data.no_hp || "-",
                        ig: data.instagram || "-",
                        email: data.email || "-",
                        tanggal: (data.created_at || "").split("T")[0] || "-",
                        totalCap: data.total_cap || 0
                    };
                    currentMemberData = member;
                    simulatedStampCount = null;
                    saveToLocalStorage(member);
                    renderCard(member);
                    applyMemberUiState(true);
                    return;
                }

                if (lastError) {
                    const searchBox = document.getElementById("portalSearchBox");
                    if (searchBox && !document.getElementById("memberEmptyNotice")) {
                        searchBox.insertAdjacentHTML("beforeend", `
                            <div id="memberEmptyNotice" class="mt-4 max-w-xl mx-auto bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-xs text-center">
                                Gagal memuat data member dari database: <strong>${lastError.message}</strong>
                            </div>
                        `);
                    }
                    applyMemberUiState(false);
                    return;
                }
            } catch (err) {
                console.warn("Gagal memuat data member otomatis:", err);
                const searchBox = document.getElementById("portalSearchBox");
                if (searchBox && !document.getElementById("memberEmptyNotice")) {
                    searchBox.insertAdjacentHTML("beforeend", `
                        <div id="memberEmptyNotice" class="mt-4 max-w-xl mx-auto bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-xs text-center">
                            Terjadi kesalahan saat memuat kartu member: <strong>${err && err.message ? err.message : err}</strong>
                        </div>
                    `);
                }
                applyMemberUiState(false);
                return;
            }
        }

        // Belum melengkapi profil VIP Member -> tampilkan form pendaftaran & pre-fill nama & email
        applyMemberUiState(false);
        const searchBox = document.getElementById("portalSearchBox");
        if (searchBox && !document.getElementById("memberEmptyNotice")) {
            searchBox.insertAdjacentHTML("beforeend", `
                <div id="memberEmptyNotice" class="mt-4 max-w-xl mx-auto bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-xs text-center">
                    Anda belum terdaftar sebagai <strong>Member VIP</strong>. Silakan lengkapi formulir <strong>Daftar VIP Member</strong> di atas untuk langsung menerbitkan Kartu Member Digital Anda.
                </div>
            `);
        }
        const regNama = document.getElementById("regNama");
        const regEmail = document.getElementById("regEmail");
        if (regNama && !regNama.value && authNama) regNama.value = authNama;
        if (regEmail && !regEmail.value && authEmail) regEmail.value = authEmail;
        return;
    }

    checkLocalStorageCache();
    const portalContent = document.getElementById("portalContent");
    if (portalContent && !portalContent.classList.contains("hidden")) {
        applyMemberUiState(true);
    } else {
        applyMemberUiState(false);
    }
}

// ==============================================================
// 2B. MEMBER PASS VIEW CONTROLLER (MODE KHUSUS DATA MEMBER SAJA)
// ==============================================================
function enterMemberPassMode() {
    document.body.classList.add("member-pass-mode");
    const portal = document.getElementById("portalCek");
    if (portal) {
        setTimeout(() => {
            portal.scrollIntoView({ behavior: "instant" });
        }, 100);
    }
}

function exitMemberPassMode() {
    document.body.classList.remove("member-pass-mode");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleMemberPassMode() {
    if (document.body.classList.contains("member-pass-mode")) {
        exitMemberPassMode();
    } else {
        enterMemberPassMode();
    }
}

// Cek LocalStorage untuk memuat kartu terakhir yang dibuka pengguna
function checkLocalStorageCache() {
    try {
        const cached = localStorage.getItem(CONFIG.STORAGE_KEY);
        if (cached) {
            const data = JSON.parse(cached);
            if (data && data.idMember) {
                const qEl = document.getElementById("queryInput");
                if (qEl) qEl.value = data.idMember;
            }
        }
    } catch (e) {
        console.warn("LocalStorage tidak dapat diakses", e);
    }
}

// ==============================================================
// 3. TAB CONTROLLERS & FORM SWITCHERS
// ==============================================================
function switchFormTab(tab) {
    const nativeCont = document.getElementById("nativeFormContainer");
    const gformCont = document.getElementById("gformContainer");
    const btnNative = document.getElementById("tabBtnNative");
    const btnGform = document.getElementById("tabBtnGform");

    if (tab === "native") {
        if (nativeCont) nativeCont.classList.remove("hidden");
        if (gformCont) gformCont.classList.add("hidden");
        if (btnNative) btnNative.className = "bg-iggo-maroon text-white text-xs font-bold px-4 py-2 rounded-xl transition shadow-sm";
        if (btnGform) btnGform.className = "bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold px-4 py-2 rounded-xl transition";
    } else {
        if (nativeCont) nativeCont.classList.add("hidden");
        if (gformCont) gformCont.classList.remove("hidden");
        if (btnGform) btnGform.className = "bg-iggo-maroon text-white text-xs font-bold px-4 py-2 rounded-xl transition shadow-sm";
        if (btnNative) btnNative.className = "bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold px-4 py-2 rounded-xl transition";
    }
}

function toggleEmbedIframe() {
    const wrapper = document.getElementById("embedIframeWrapper");
    const btn = document.getElementById("btnToggleIframe");
    if (!wrapper || !btn) return;
    if (wrapper.classList.contains("hidden")) {
        wrapper.classList.remove("hidden");
        btn.textContent = "Sembunyikan Sematan Form";
    } else {
        wrapper.classList.add("hidden");
        btn.textContent = "Tampilkan Sematan Form di Sini";
    }
}

// ==============================================================
// 4. GOOGLE FORM SUBMISSION ENGINE (FETCH NO-CORS DIRECT)
// ==============================================================
async function submitMemberForm(event) {
    if (event) event.preventDefault();

    const btn = document.getElementById("btnSubmitReg");
    const origBtnHtml = btn ? btn.innerHTML : "";
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="inline-block animate-spin mr-2">⏳</span> Mengirim & Menerbitkan Kartu VIP...`;
    }

    const nama = document.getElementById("regNama") ? document.getElementById("regNama").value.trim() : "";
    const alamat = document.getElementById("regAlamat") ? document.getElementById("regAlamat").value.trim() : "";
    const hp = document.getElementById("regHp") ? document.getElementById("regHp").value.trim() : "";
    const ig = document.getElementById("regIg") ? document.getElementById("regIg").value.trim() : "";
    const email = document.getElementById("regEmail") ? document.getElementById("regEmail").value.trim() : "";
    const tgl = document.getElementById("regTanggal") ? document.getElementById("regTanggal").value.trim() : "";

    if (!nama || !alamat || !hp || !ig || !email || !tgl) {
        if (typeof showToast === "function") {
            showToast("Harap lengkapi semua bidang pendaftaran bertanda bintang (*).", "error");
        } else {
            alert("Harap lengkapi semua bidang pendaftaran bertanda bintang (*).");
        }
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origBtnHtml;
        }
        return false;
    }

    // Generate ID Member VIP berurutan: IGK-001, IGK-002, ...
    let membersDb = [];
    try {
        membersDb = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
    } catch (e) { membersDb = []; }

    let nextNum = membersDb.reduce((max, m) => {
        const match = String(m.idMember || "").match(/IGK-(\d+)/i);
        return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0) + 1;

    // Jika Supabase aktif, cek duplikasi & nomor urut terakhir langsung dari database
    if (window.supabaseClient) {
        try {
            const { data: rpcNext, error: rpcErr } = await window.supabaseClient.rpc("get_next_member_number");
            if (!rpcErr && Number.isInteger(rpcNext) && rpcNext > 0) {
                nextNum = Math.max(nextNum, rpcNext);
            }
        } catch (e) {}

        try {
            const { data: existingRows, error: fetchErr } = await window.supabaseClient
                .from("members")
                .select("id, no_hp, email");

            if (!fetchErr && Array.isArray(existingRows)) {
                const dupRemote = existingRows.find(m =>
                    (m.no_hp && m.no_hp.trim() === hp) ||
                    (m.email && m.email.trim().toLowerCase() === email.toLowerCase())
                );
                if (dupRemote) {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = `<span>✨</span> Buat Kartu Member VIP Sekarang (Otomatis)`;
                    }
                    if (typeof showToast === "function") {
                        showToast(`No. HP atau Email sudah terdaftar dengan ID ${dupRemote.id}.`, "error");
                    } else {
                        alert(`No. HP atau Email sudah terdaftar dengan ID ${dupRemote.id}.`);
                    }
                    return false;
                }

                const maxRemote = existingRows.reduce((max, m) => {
                    const match = String(m.id || "").match(/IGK-(\d+)/i);
                    return match ? Math.max(max, parseInt(match[1], 10)) : max;
                }, 0);
                nextNum = Math.max(nextNum, maxRemote + 1);
            }
        } catch (err) {
            console.warn("Gagal mengecek data member di Supabase:", err);
        }
    } else {
        // Cegah duplikasi pendaftaran berdasarkan No. HP atau Email (mode lokal)
        const duplicate = membersDb.find(m =>
            (m.hp && m.hp.trim() === hp) ||
            (m.email && m.email.trim().toLowerCase() === email.toLowerCase())
        );
        if (duplicate) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span>✨</span> Buat Kartu Member VIP Sekarang (Otomatis)`;
            }
            if (typeof showToast === "function") {
                showToast(`No. HP atau Email sudah terdaftar dengan ID ${duplicate.idMember}.`, "error");
            } else {
                alert(`No. HP atau Email sudah terdaftar dengan ID ${duplicate.idMember}.`);
            }
            return false;
        }
    }

    const newIdMember = "IGK-" + String(nextNum).padStart(3, "0");

    const newMember = {
        idMember: newIdMember,
        nama,
        alamat,
        hp,
        ig: ig || "-",
        email,
        tanggal: tgl,
        totalCap: 0
    };

    // Simpan ke Supabase jika sudah dikonfigurasi
    if (window.supabaseClient) {
        try {
            const session = typeof getSession === "function" ? getSession() : null;
            const { error: insertErr } = await window.supabaseClient.from("members").insert([{
                id: newIdMember,
                user_id: session ? session.id : null,
                nama,
                no_hp: hp,
                alamat,
                instagram: ig || "-",
                email: email || "-",
                total_cap: 0
            }]);
            if (insertErr) {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = `<span>✨</span> Buat Kartu Member VIP Sekarang (Otomatis)`;
                }
                if (typeof showToast === "function") {
                    showToast("Gagal menyimpan member ke database: " + insertErr.message, "error");
                } else {
                    alert("Gagal menyimpan member ke database: " + insertErr.message);
                }
                return false;
            }
        } catch (err) {
            console.warn("Supabase insert member fallback ke lokal:", err);
        }
    }

    membersDb.push(newMember);
    localStorage.setItem("iggo_members_db", JSON.stringify(membersDb));

    // Reset Form
    const regForm = document.getElementById("formPendaftaran");
    if (regForm) regForm.reset();
    const tglInput = document.getElementById("regTanggal");
    if (tglInput) tglInput.value = new Date().toISOString().split("T")[0];

    if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<span>✨</span> Buat Kartu Member VIP Sekarang (Otomatis)`;
    }

    // Langsung terbitkan & tampilkan Kartu Member VIP IGK-xxx
    currentMemberData = newMember;
    simulatedStampCount = null;
    saveToLocalStorage(newMember);
    renderCard(newMember);
    applyMemberUiState(true);

    const queryInput = document.getElementById("queryInput");
    if (queryInput) queryInput.value = newIdMember;

    alert(`🎉 Selamat ${nama}! Anda resmi menjadi VIP Member IGGO Kuliner dengan ID: ${newIdMember}`);

    const portalCek = document.getElementById("portalCek");
    if (portalCek) portalCek.scrollIntoView({ behavior: "smooth" });

    return false;
}

// Fallback jika iframe form response dipanggil
function onIframeFormResponse() {
    // Dipelihara untuk kompatibilitas jika iframe digunakan
}

// ==============================================================
// 5. GOOGLE SHEETS GVIZ DATA FETCHER & SEARCH ENGINE
// ==============================================================
function quickTestSearch(id) {
    const input = document.getElementById("queryInput");
    if (input) input.value = id;
    searchMember();
}

async function searchMember(silent = false) {
    const input = document.getElementById("queryInput");
    const query = input ? input.value.trim().toLowerCase() : "";
    if (!query) {
        if (!silent) alert("Silakan masukkan ID Member, No. HP, atau Email Anda terlebih dahulu.");
        return false;
    }

    const loading = document.getElementById("loadingIndicator");
    const content = document.getElementById("portalContent");
    if (loading) loading.classList.remove("hidden");
    if (content) content.classList.add("hidden");

    // 1. Cari di Supabase jika sudah dikonfigurasi
    let foundLocal = null;
    if (window.supabaseClient) {
        try {
            const { data } = await window.supabaseClient
                .from("members")
                .select("*")
                .or(`id.ilike.${query},no_hp.ilike.%${query}%`)
                .limit(1)
                .maybeSingle();
            if (data) {
                foundLocal = {
                    idMember: data.id,
                    nama: data.nama,
                    alamat: data.alamat || "-",
                    hp: data.no_hp || "-",
                    ig: data.instagram || "-",
                    email: data.email || "-",
                    tanggal: (data.created_at || "").split("T")[0] || "-",
                    totalCap: data.total_cap || 0
                };
            }
        } catch (err) {}
    }

    // 2. Cari di LocalStorage (iggo_members_db)
    if (!foundLocal) {
        try {
            const membersDb = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
            foundLocal = membersDb.find(m =>
                (m.idMember || "").toLowerCase() === query ||
                (m.hp || "").toLowerCase() === query ||
                (m.email || "").toLowerCase() === query
            ) || null;
        } catch (e) {
            foundLocal = null;
        }
    }

    if (loading) loading.classList.add("hidden");

    if (foundLocal) {
        currentMemberData = foundLocal;
        simulatedStampCount = null;
        saveToLocalStorage(foundLocal);
        try {
            renderCard(foundLocal);
            if (content) content.classList.remove("hidden");
        } catch (renderErr) {
            console.error("Kesalahan saat merender kartu:", renderErr);
        }
        return true;
    } else {
        if (!silent) {
            alert("Data Member tidak ditemukan.\nPastikan ID Member (misal: IGK-001), No. HP, atau Email Anda sudah terdaftar.");
        }
        return false;
    }

    let rows = [];
    let colMap = {
        nama: 1,
        alamat: 2,
        hp: 3,
        ig: 4,
        tanggal: 5,
        email: 6,
        idMember: 7,
        barcode: 8,
        totalCap: 9
    };

    // LANGKAH 1: FETCH DATA SPREADSHEET (NO CACHE & TIMESTAMP BUSTING)
    try {
        const url = `https://docs.google.com/spreadsheets/d/${CONFIG.SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=${CONFIG.SHEET_GID}&_t=${Date.now()}`;
        const res = await fetch(url, { cache: "no-store" });
        const text = await res.text();
        const jsonString = text.substring(text.indexOf("{"), text.lastIndexOf("}") + 1);
        const data = JSON.parse(jsonString);
        rows = (data && data.table && data.table.rows) ? data.table.rows : [];

        if (data.table && data.table.cols && data.table.cols.length > 0) {
            data.table.cols.forEach((col, idx) => {
                if (!col || !col.label) return;
                const lbl = col.label.trim().toLowerCase();
                if (lbl.includes("id") && lbl.includes("member")) colMap.idMember = idx;
                else if (lbl.includes("nama")) colMap.nama = idx;
                else if (lbl.includes("alamat")) colMap.alamat = idx;
                else if (lbl.includes("instagram") || lbl.includes("ig")) colMap.ig = idx;
                else if (lbl.includes("email")) colMap.email = idx;
                else if (lbl.includes("tanggal")) colMap.tanggal = idx;
                else if (lbl.includes("hp") || lbl.includes("wa") || lbl.includes("telepon")) colMap.hp = idx;
                else if (lbl.includes("barcode") || lbl.includes("qr")) colMap.barcode = idx;
                else if (lbl.includes("total cap") || lbl.includes("cap")) colMap.totalCap = idx;
            });
        }
    } catch (networkErr) {
        if (loading) loading.classList.add("hidden");
        console.error("Gagal terhubung ke Google Sheets:", networkErr);
        alert("Gagal membaca database Google Sheets.\nPastikan koneksi internet aktif dan izin berbagi spreadsheet adalah 'Anyone with the link' (Viewer).");
        return;
    }

    if (loading) loading.classList.add("hidden");

    // LANGKAH 2: CARI DATA MEMBER
    let found = null;
    const numOnlyQuery = query.replace(/[^0-9]/g, "");

    for (let r of rows) {
        if (!r.c) continue;

        const getVal = (idx) => {
            if (!r.c[idx]) return "";
            return (r.c[idx].f || String(r.c[idx].v || "")).trim();
        };

        const nama = getVal(colMap.nama);
        const alamat = getVal(colMap.alamat);
        const hpRaw = getVal(colMap.hp);
        const hpNum = hpRaw.replace(/[^0-9]/g, "");
        const ig = getVal(colMap.ig);
        const tanggal = getVal(colMap.tanggal);
        const email = getVal(colMap.email);
        const idMember = getVal(colMap.idMember);
        const barcodeRaw = getVal(colMap.barcode);

        let totalCap = 0;
        if (r.c[colMap.totalCap] && r.c[colMap.totalCap].v !== null) {
            totalCap = Number(r.c[colMap.totalCap].v) || 0;
        }

        const matchId = idMember && idMember.toLowerCase() === query;
        const matchEmail = email && email.toLowerCase() === query;
        const matchHp = numOnlyQuery.length >= 8 && hpNum.endsWith(numOnlyQuery.slice(-8));

        if (matchId || matchEmail || matchHp) {
            found = {
                nama: nama || "-",
                alamat: alamat || "-",
                hp: hpRaw || "-",
                ig: ig || "-",
                tanggal: tanggal || "-",
                email: email || "-",
                idMember: idMember || "-",
                barcode: barcodeRaw,
                totalCap: totalCap
            };
            break;
        }
    }

    // LANGKAH 3: RENDER HASIL
    if (found) {
        currentMemberData = found;
        simulatedStampCount = null;
        saveToLocalStorage(found);
        try {
            renderCard(found);
            if (content) content.classList.remove("hidden");
        } catch (renderErr) {
            console.error("Kesalahan saat merender kartu:", renderErr);
        }
        return true;
    } else {
        if (!silent) {
            alert("Data Member tidak ditemukan.\nPastikan ID Member (misal: IGK-001), No. HP, atau Email Anda sudah terdaftar di Google Form.");
        }
        return false;
    }
}

function saveToLocalStorage(data) {
    try {
        localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
        console.warn("Gagal menyimpan ke LocalStorage", e);
    }
}

// ==============================================================
// 6. RENDER DUA KARTU: KARTU MEMBER CETAK & LOYALTY CARD 10 CAP
// ==============================================================
function renderCard(m) {
    currentMemberData = m;
    const portalContent = document.getElementById("portalContent");
    if (portalContent) portalContent.classList.remove("hidden");
    const effectiveCap = simulatedStampCount !== null ? simulatedStampCount : m.totalCap;

    // --- BAGIAN 1: KARTU MEMBER CETAK (MODERN LUXURY VIP CARD) ---
    // Depan
    setElText("printCardNama", m.nama);
    setElText("printCardId", m.idMember);
    setElText("printCardDate", "MEMBER SEJAK: " + m.tanggal);

    // Belakang
    setElText("printCardBackId", "ID: " + m.idMember);
    setElText("printCardBackNama", m.nama);

    // QR Code System Pass URL Generator (Buka Halaman Mobile VIP Pass Pelanggan: pass.html)
    const baseOrigin = getServerOrigin();
    const targetUrl = `${baseOrigin}/pass.html?id=${encodeURIComponent(m.idMember)}`;

    // margin=8 & ecc=M memberikan zona putih (quiet zone) dan koreksi kesalahan agar instan terbaca kamera HP
    const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=8&ecc=M&data=${encodeURIComponent(targetUrl)}`;
    
    // Gunakan QRCode.js client-side generator jika tersedia (agar 100% offline & bebas CORS html2canvas)
    if (typeof QRCode !== "undefined") {
        try {
            const tempDiv = document.createElement("div");
            new QRCode(tempDiv, {
                text: targetUrl,
                width: 250,
                height: 250,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.M
            });
            setTimeout(() => {
                const qrCanvas = tempDiv.querySelector("canvas");
                const qrImg = tempDiv.querySelector("img");
                if (qrCanvas) {
                    setElSrc("printCardQr", qrCanvas.toDataURL("image/png"));
                } else if (qrImg && qrImg.src) {
                    setElSrc("printCardQr", qrImg.src);
                } else {
                    setElSrc("printCardQr", qrApiUrl);
                }
            }, 50);
        } catch (e) {
            console.warn("Client QRCode fallback to API:", e);
            setElSrc("printCardQr", qrApiUrl);
        }
    } else {
        setElSrc("printCardQr", qrApiUrl);
    }

    // Update link preview & test button
    const testLink = document.getElementById("btnTestPassUrl");
    if (testLink) {
        testLink.href = targetUrl;
    }
    const qrPreviewLink = document.getElementById("qrPreviewUrl");
    if (qrPreviewLink) {
        qrPreviewLink.textContent = targetUrl;
    }

    // Live VIP Pass Status (Tampil Khusus Saat Di-Scan di HP atau Mode Pass)
    setElText("passLiveNama", m.nama);
    setElText("passLiveId", "ID: " + m.idMember);
    setElText("passLiveCapCount", effectiveCap);
    const passProgress = document.getElementById("passLiveProgressBar");
    if (passProgress) {
        passProgress.style.width = Math.min(100, (effectiveCap / 10) * 100) + "%";
    }
    const passRewardBadge = document.getElementById("passRewardBadge");
    if (passRewardBadge) {
        if (effectiveCap >= 10) {
            passRewardBadge.className = "bg-amber-400 text-stone-900 border-2 border-yellow-300 px-3.5 py-2 rounded-xl text-xs font-black shadow-md";
            passRewardBadge.innerHTML = "👑 Hadiah Siap Klaim: Diskon 50% All Menu!";
        } else if (effectiveCap >= 5) {
            passRewardBadge.className = "bg-amber-500/20 text-yellow-200 border border-yellow-300/40 px-3.5 py-2 rounded-xl text-xs font-bold";
            passRewardBadge.innerHTML = `🍹 Free Es Teh Jumbo Aktif • Sisa ${10 - effectiveCap} cap menuju Diskon 50%`;
        } else {
            passRewardBadge.className = "bg-white/10 text-stone-200 border border-white/20 px-3.5 py-2 rounded-xl text-xs font-medium";
            passRewardBadge.innerHTML = `🎯 Sisa ${5 - effectiveCap} stempel lagi menuju Free Es Teh Jumbo`;
        }
    }

    // --- BAGIAN 2: KARTU LOYALITAS (LOYALTY STAMP CARD - 10 CAP) ---
    setElText("loyaltyNama", m.nama);
    setElText("loyaltyId", m.idMember);
    setElText("loyaltyCountText", `${effectiveCap} / 10 Cap Terkumpul`);

    // Render 10 Slot Stempel Interaktif di Loyalty Card
    const grid = document.getElementById("loyaltyStampsGrid");
    if (grid) {
        grid.innerHTML = "";
        for (let i = 1; i <= 10; i++) {
            const isFilled = i <= effectiveCap;
            const slot = document.createElement("div");
            let baseClass = "h-11 sm:h-14 flex flex-col items-center justify-center rounded-xl sm:rounded-2xl text-[10px] sm:text-xs font-bold transition-all p-0.5 sm:p-1 text-center leading-none ";

            if (isFilled) {
                if (i === 5) {
                    slot.className = baseClass + "bg-gradient-to-br from-amber-400 to-yellow-600 text-iggo-dark shadow-md border-2 border-yellow-300 font-extrabold";
                    slot.innerHTML = "<span class='text-sm sm:text-base'>🍹</span><span class='text-[7.5px] sm:text-[9px] font-black mt-0.5'>Free Teh</span>";
                } else if (i === 10) {
                    slot.className = baseClass + "bg-gradient-to-br from-yellow-300 via-amber-400 to-yellow-500 text-iggo-dark shadow-lg border-2 border-white animate-subtle font-black";
                    slot.innerHTML = "<span class='text-sm sm:text-base'>👑</span><span class='text-[7.5px] sm:text-[9px] font-black mt-0.5'>50% OFF</span>";
                } else {
                    slot.className = baseClass + "bg-gradient-to-br from-iggo-amber to-red-600 text-white shadow-sm border border-orange-300";
                    slot.innerHTML = "<span class='text-xs sm:text-sm'>🍤</span><span class='text-[7.5px] sm:text-[8px] opacity-90 mt-0.5'>Cap " + i + "</span>";
                }
            } else {
                if (i === 5) {
                    slot.className = baseClass + "bg-white/10 text-yellow-300 border-2 border-dashed border-yellow-400/60";
                    slot.innerHTML = "<span class='text-[10px] sm:text-xs font-mono font-bold'>5</span><span class='text-[6.5px] sm:text-[8px] text-yellow-200 font-bold mt-0.5'>FREE TEH</span>";
                } else if (i === 10) {
                    slot.className = baseClass + "bg-white/10 text-yellow-300 border-2 border-dashed border-yellow-400/80";
                    slot.innerHTML = "<span class='text-[10px] sm:text-xs font-mono font-bold'>10</span><span class='text-[6.5px] sm:text-[8px] text-yellow-200 font-bold mt-0.5'>50% OFF</span>";
                } else {
                    slot.className = baseClass + "bg-white/5 text-stone-400 border border-dashed border-white/20";
                    slot.innerHTML = "<span class='text-[11px] sm:text-xs font-mono font-medium'>" + i + "</span>";
                }
            }
            grid.appendChild(slot);
        }
    }

    // Milestone Reward Banner Detail
    const banner = document.getElementById("rewardBanner");
    if (banner) {
        const rem = 10 - effectiveCap;
        if (effectiveCap >= 10) {
            banner.className = "bg-gradient-to-r from-stone-900 to-iggo-maroondark border-2 border-yellow-400 rounded-2xl p-4 text-center text-xs text-amber-200 font-bold leading-relaxed shadow-md";
            banner.innerHTML = "👑 <strong>Level Platinum (10/10 Cap)!</strong><br>Tunjukkan kartu ini ke kasir IGGO Kuliner untuk klaim <strong>Diskon 50% All Menu</strong>!";
        } else if (effectiveCap >= 5) {
            banner.className = "bg-gradient-to-r from-orange-50 to-amber-50 border border-amber-300 rounded-2xl p-4 text-center text-xs text-amber-900 font-medium leading-relaxed shadow-sm";
            banner.innerHTML = `🥇 <strong>Level Gold (${effectiveCap}/10 Cap) — Klaim Free Es Teh Jumbo!</strong><br>Kumpulkan <strong>${rem} cap lagi</strong> untuk naik ke <strong>Level Platinum (Diskon 50%)</strong>!`;
        } else {
            banner.className = "bg-gradient-to-r from-stone-50 to-amber-50/70 border border-stone-200 rounded-2xl p-4 text-center text-xs text-stone-700 font-medium leading-relaxed shadow-sm";
            banner.innerHTML = `🥈 <strong>Level Silver (${effectiveCap}/10 Cap)</strong> • Kumpulkan <strong>${5 - effectiveCap} cap lagi</strong> untuk naik ke <strong>Level Gold (Free Es Teh Jumbo)</strong>!`;
        }
    }

    // --- BAGIAN 3: BIODATA ANGGOTA LENGKAP ---
    setElText("viewAlamat", m.alamat);
    setElText("viewHp", m.hp);
    setElText("viewIg", m.ig.startsWith("@") ? m.ig : (m.ig !== "-" ? "@" + m.ig : "-"));
    setElText("viewEmail", m.email);
    setElText("viewTanggal", "Terdaftar: " + m.tanggal);

    // --- BAGIAN 4: RIWAYAT STEMPEL & KUNJUNGAN ---
    loadMemberStampHistory(m.idMember);
}

async function loadMemberStampHistory(memberId) {
    const container = document.getElementById("memberStampHistoryList");
    if (!container || !memberId) return;

    if (!window.supabaseClient) {
        container.innerHTML = `<p class="text-center py-4 text-stone-400 italic bg-white rounded-xl border border-iggo-warmborder">Riwayat transaksi tersedia saat terhubung ke server.</p>`;
        return;
    }

    try {
        const { data, error } = await window.supabaseClient
            .from("stamp_transactions")
            .select("cap_added, cap_after, reward_claimed, created_at")
            .ilike("member_id", memberId)
            .order("created_at", { ascending: false })
            .limit(20);

        if (error) {
            container.innerHTML = `<p class="text-center py-4 text-stone-400 italic bg-white rounded-xl border border-iggo-warmborder">Belum dapat memuat riwayat kunjungan.</p>`;
            return;
        }

        if (!data || data.length === 0) {
            container.innerHTML = `<p class="text-center py-4 text-stone-400 italic bg-white rounded-xl border border-iggo-warmborder">Belum ada riwayat penambahan stempel. Tunjukkan Kartu Member Anda di kasir saat berkunjung!</p>`;
            return;
        }

        container.innerHTML = data.map(row => {
            const dt = new Date(row.created_at);
            const tglStr = dt.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
            const jamStr = dt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
            const badge = row.reward_claimed
                ? `<span class="bg-amber-100 text-amber-800 border border-amber-300 font-bold px-2.5 py-0.5 rounded-full text-[10px]">🎁 ${row.reward_claimed}</span>`
                : `<span class="bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold px-2.5 py-0.5 rounded-full text-[10px]">+${row.cap_added || 1} Cap</span>`;
            return `
                <div class="flex flex-wrap items-center justify-between gap-2 bg-white border border-iggo-warmborder rounded-xl px-4 py-3">
                    <div>
                        <span class="font-bold text-stone-800">${tglStr}</span>
                        <span class="text-stone-400 font-mono ml-1.5">${jamStr} WIB</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="bg-stone-100 text-stone-700 font-bold px-2 py-0.5 rounded text-[10px]">Total: ${row.cap_after} / 10 Cap</span>
                        ${badge}
                    </div>
                </div>
            `;
        }).join("");
    } catch (err) {
        container.innerHTML = `<p class="text-center py-4 text-stone-400 italic bg-white rounded-xl border border-iggo-warmborder">Gagal memuat riwayat kunjungan.</p>`;
    }
}

// ==============================================================
// 7. CETAK & UNDUH KARTU MEMBER (PRINT & HTML2CANVAS)
// ==============================================================
function printMemberCard() {
    window.print();
}

async function downloadCardFront() {
    if (!currentMemberData) return;
    const btn = document.getElementById("btnDownloadFront");
    const originalText = btn ? btn.innerHTML : "";
    if (btn) {
        btn.innerHTML = `<span class="inline-block animate-spin mr-1">⏳</span> Menyimpan...`;
        btn.disabled = true;
    }

    const nama = (currentMemberData.nama || "-").trim();
    const idMember = (currentMemberData.idMember || "-").trim();
    const tanggal = "MEMBER SEJAK: " + (currentMemberData.tanggal || "-").trim();
    const qrImgEl = document.getElementById("printCardQr");

    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 569;
    const ctx = canvas.getContext("2d");

    const loadImg = (src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });

    try {
        const bg = await loadImg(window.CARD_BG_BASE64 || "assets/card-bg-iggo.png");
        ctx.drawImage(bg, 0, 0, 1024, 569);

        // 1. NAMA ANGGOTA
        ctx.fillStyle = "#691212";
        ctx.font = "800 18px 'Plus Jakarta Sans', sans-serif";
        ctx.textBaseline = "top";
        ctx.fillText("NAMA ANGGOTA", 77, 218);

        ctx.fillStyle = "#260505";
        ctx.font = "900 36px 'Playfair Display', Georgia, serif";
        ctx.fillText(nama, 77, 242, 560);

        // 2. NOMOR ID MEMBER
        ctx.fillStyle = "#691212";
        ctx.font = "800 16px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText("NOMOR ID MEMBER", 77, 295);

        // Pill Maroon untuk ID
        ctx.font = "900 24px monospace";
        const idTextWidth = ctx.measureText(idMember).width;
        const pillW = Math.max(120, idTextWidth + 32);
        const pillH = 40;
        ctx.fillStyle = "#7B1818";
        ctx.beginPath();
        ctx.roundRect(77, 320, pillW, pillH, 10);
        ctx.fill();
        ctx.strokeStyle = "rgba(251, 191, 36, 0.7)";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#FEF3C7";
        ctx.textBaseline = "middle";
        ctx.fillText(idMember, 77 + 16, 320 + pillH / 2 + 1);

        // Pill Gold untuk VIP DINING
        const vipX = 77 + pillW + 14;
        const vipW = 130;
        const vipH = 34;
        ctx.fillStyle = "#F59E0B";
        ctx.beginPath();
        ctx.roundRect(vipX, 323, vipW, vipH, 17);
        ctx.fill();

        ctx.fillStyle = "#1C1917";
        ctx.font = "900 15px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText("VIP DINING", vipX + 20, 323 + vipH / 2 + 1);

        // 3. MEMBER SEJAK
        ctx.textBaseline = "top";
        ctx.fillStyle = "#551010";
        ctx.font = "700 16px monospace";
        ctx.fillText(tanggal, 77, 376);

        // 4. QR CODE di dalam kotak putih
        if (qrImgEl && qrImgEl.src) {
            try {
                const qr = await loadImg(qrImgEl.src);
                ctx.drawImage(qr, 709, 299, 126, 123);
            } catch (e) {}
        }

        const downloadLink = document.createElement("a");
        downloadLink.href = canvas.toDataURL("image/png");
        downloadLink.download = `Kartu-VIP-Depan-${idMember}-${nama.replace(/\s+/g, '_')}.png`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
    } catch (err) {
        console.error(err);
        alert("Gagal mengunduh kartu. Anda juga dapat menggunakan tombol Cetak Kartu.");
    } finally {
        if (btn) {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    }
}

async function downloadCardBack() {
    if (!currentMemberData) return;
    const btn = document.getElementById("btnDownloadBack");
    const originalText = btn ? btn.innerHTML : "";
    if (btn) {
        btn.innerHTML = `<span class="inline-block animate-spin mr-1">⏳</span> Menyimpan...`;
        btn.disabled = true;
    }

    try {
        if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
        }

        const cardEl = document.getElementById("memberCardBack");
        const canvas = await html2canvas(cardEl, {
            scale: 3,
            useCORS: true,
            allowTaint: true,
            backgroundColor: null
        });

        const imgUrl = canvas.toDataURL("image/png");
        const downloadLink = document.createElement("a");
        downloadLink.href = imgUrl;
        downloadLink.download = `Kartu-VIP-Belakang-${currentMemberData.idMember}.png`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
    } catch (err) {
        console.error(err);
        alert("Gagal mengunduh sisi belakang kartu.");
    } finally {
        if (btn) {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    }
}

// ==============================================================
// 8. SOCIAL SHARING & CLIPBOARD
// ==============================================================
function shareToWhatsApp() {
    if (!currentMemberData) return;
    const targetUrl = window.location.origin + window.location.pathname + "?id=" + encodeURIComponent(currentMemberData.idMember) + "#portalCek";
    const msg = `Halo Kasir IGGO Kuliner! Saya pemegang Kartu VIP Member:\n\n*Nama:* ${currentMemberData.nama}\n*ID Member:* ${currentMemberData.idMember}\n*Cek Kartu:* ${targetUrl}\n\nSaya ingin memesan menu dan memproses stempel loyalty hari ini. Terima kasih!`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, "_blank");
}

function copyCardLink() {
    if (!currentMemberData) return;
    const targetUrl = window.location.origin + window.location.pathname + "?id=" + encodeURIComponent(currentMemberData.idMember) + "#portalCek";
    navigator.clipboard.writeText(targetUrl).then(() => {
        alert("✓ Tautan Kartu Member berhasil disalin ke clipboard:\n" + targetUrl);
    }).catch(() => {
        prompt("Salin tautan kartu ini:", targetUrl);
    });
}

// ==============================================================
// 9. CASHIER PRESENTATION SIMULATOR (UNTUK DOSEN/PENGUJI)
// ==============================================================
function demoAddStamp() {
    if (!currentMemberData) return;
    const currentCap = simulatedStampCount !== null ? simulatedStampCount : currentMemberData.totalCap;
    if (currentCap >= 10) {
        alert("Stempel sudah mencapai batas maksimal 10 Cap!");
        return;
    }
    simulatedStampCount = currentCap + 1;
    renderCard(currentMemberData);
}

function demoResetStamp() {
    if (!currentMemberData) return;
    simulatedStampCount = null;
    renderCard(currentMemberData);
}
