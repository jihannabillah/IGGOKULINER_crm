/**
 * ==============================================================
 * IGGO KULINER — PORTAL ADMIN & CETAK KARTU ENGINE
 * Halaman Khusus Pemilik Resto untuk Cetak Kartu Member & CRM
 * ==============================================================
 */

const ADMIN_CONFIG = {
    SPREADSHEET_ID: "1Xe_lvitL8N7qhwQ1e0c7DQ4ErHnzWzGeImfHkyab7lc",
    SHEET_GID: "2034393288",
    SERVER_IP: "10.229.253.125"
};

let currentAdminMember = null;

window.addEventListener("DOMContentLoaded", () => {
    updateAdminHostIpDisplay();
    autoDetectAdminIp();
    loadTotalMembers();
    renderKasirList();
    renderMemberTable();

    const addKasirForm = document.getElementById("addKasirForm");
    if (addKasirForm) {
        addKasirForm.addEventListener("submit", handleAddKasir);
    }

    // Sinkronisasi real-time antar tab jika kasir menambah stempel
    window.addEventListener("storage", (e) => {
        if (e.key === "iggo_members_db") {
            loadTotalMembers();
            renderMemberTable();
        }
    });

    // Supabase Realtime Listener untuk Admin
    if (window.supabaseClient) {
        window.supabaseClient
            .channel("admin-members-realtime")
            .on("postgres_changes", { event: "*", schema: "public", table: "members" }, () => {
                loadTotalMembers();
                renderMemberTable();
            })
            .subscribe();
    }
});

let allMembersCache = [];

async function renderMemberTable() {
    const tbody = document.getElementById("memberTableBody");
    if (!tbody) return;

    if (!window.supabaseClient) {
        try {
            allMembersCache = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
        } catch (e) {
            allMembersCache = [];
        }
        displayMemberRows(allMembersCache);
        return;
    }

    const { data, error } = await window.supabaseClient
        .from("members")
        .select("id, nama, no_hp, alamat, instagram, email, total_cap, created_at")
        .order("id", { ascending: true });

    if (error) {
        console.error("Supabase members error:", error);
        tbody.innerHTML = `<tr><td colspan="10" class="py-6 text-center text-red-500">Gagal memuat data member: ${error.message}</td></tr>`;
        return;
    }

    allMembersCache = (data || []).map(m => ({
        idMember: m.id,
        nama: m.nama,
        hp: m.no_hp || "-",
        alamat: m.alamat || "-",
        ig: m.instagram || "-",
        email: m.email || "-",
        tanggal: (m.created_at || "").split("T")[0] || "-",
        totalCap: m.total_cap || 0
    }));
    displayMemberRows(allMembersCache);
    renderAdminLoyaltyChart(allMembersCache);
}

let adminChartInstance = null;
function renderAdminLoyaltyChart(members) {
    const ctx = document.getElementById("adminLoyaltyChart");
    if (!ctx || typeof Chart === "undefined") return;

    let silver = 0, gold = 0, platinum = 0;
    (members || []).forEach(m => {
        const c = Number(m.totalCap || 0);
        if (c >= 10) platinum++;
        else if (c >= 5) gold++;
        else silver++;
    });

    if (adminChartInstance) {
        adminChartInstance.destroy();
    }

    adminChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
            labels: ["Silver (0-4 Cap)", "Gold (5-9 Cap)", "Platinum (10 Cap)"],
            datasets: [{
                label: "Jumlah Member",
                data: [silver, gold, platinum],
                backgroundColor: ["#78716C", "#D89624", "#6B1414"],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1, precision: 0 }
                }
            }
        }
    });
}

function printMemberFromTable(idMember) {
    const input = document.getElementById("searchMemberInput");
    if (input) input.value = idMember;
    if (typeof searchAdminMember === "function") searchAdminMember();
    const cetakSection = document.getElementById("cetakSection");
    if (cetakSection) cetakSection.scrollIntoView({ behavior: "smooth" });
}

let memberCurrentPage = 1;
let memberPageSize = 10;
let currentFilteredMembers = [];

function changeMemberPageSize() {
    const sel = document.getElementById("memberPageSize");
    memberPageSize = sel ? parseInt(sel.value, 10) || 10 : 10;
    memberCurrentPage = 1;
    displayMemberRows(currentFilteredMembers);
}

function changeMemberPage(delta) {
    const totalPages = Math.max(1, Math.ceil(currentFilteredMembers.length / memberPageSize));
    memberCurrentPage = Math.min(totalPages, Math.max(1, memberCurrentPage + delta));
    displayMemberRows(currentFilteredMembers);
}

function displayMemberRows(list) {
    currentFilteredMembers = Array.isArray(list) ? list : [];
    const tbody = document.getElementById("memberTableBody");
    const pageInfo = document.getElementById("memberPageInfo");
    const pageNum = document.getElementById("memberPageNum");
    const prevBtn = document.getElementById("memberPrevBtn");
    const nextBtn = document.getElementById("memberNextBtn");
    if (!tbody) return;

    const total = currentFilteredMembers.length;
    if (total === 0) {
        tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-stone-400">Belum ada Member VIP terdaftar. Pelanggan harus mengisi formulir pendaftaran Member VIP terlebih dahulu.</td></tr>`;
        if (pageInfo) pageInfo.textContent = "Menampilkan 0 member";
        if (pageNum) pageNum.textContent = "1 / 1";
        if (prevBtn) prevBtn.disabled = true;
        if (nextBtn) nextBtn.disabled = true;
        return;
    }

    const totalPages = Math.max(1, Math.ceil(total / memberPageSize));
    if (memberCurrentPage > totalPages) memberCurrentPage = totalPages;
    const startIdx = (memberCurrentPage - 1) * memberPageSize;
    const endIdx = Math.min(startIdx + memberPageSize, total);
    const pageItems = currentFilteredMembers.slice(startIdx, endIdx);

    if (pageInfo) pageInfo.textContent = `Menampilkan ${startIdx + 1}-${endIdx} dari ${total} member`;
    if (pageNum) pageNum.textContent = `${memberCurrentPage} / ${totalPages}`;
    if (prevBtn) prevBtn.disabled = memberCurrentPage <= 1;
    if (nextBtn) nextBtn.disabled = memberCurrentPage >= totalPages;

    tbody.innerHTML = pageItems.map((m, idx) => `
        <tr class="hover:bg-amber-50/40 transition">
            <td class="py-3 px-3 font-mono text-stone-500">${startIdx + idx + 1}</td>
            <td class="py-3 px-3 font-mono font-bold text-iggo-maroon">${m.idMember || "-"}</td>
            <td class="py-3 px-3 font-bold text-stone-800 capitalize">${m.nama || "-"}</td>
            <td class="py-3 px-3 font-mono text-stone-600">${m.hp || "-"}</td>
            <td class="py-3 px-3 text-stone-600">${m.alamat || "-"}</td>
            <td class="py-3 px-3 text-stone-600">${m.ig || "-"}</td>
            <td class="py-3 px-3 font-mono text-stone-600">${m.email || "-"}</td>
            <td class="py-3 px-3 font-mono text-stone-500">${m.tanggal || "-"}</td>
            <td class="py-3 px-3">
                ${(() => {
                    const c = Number(m.totalCap || 0);
                    if (c >= 10) return `<span class="bg-stone-900 text-amber-300 border border-amber-400 font-bold px-2.5 py-0.5 rounded-full text-[10px] uppercase">👑 Platinum (${c}/10)</span>`;
                    if (c >= 5) return `<span class="bg-amber-100 text-amber-900 border border-amber-400 font-bold px-2.5 py-0.5 rounded-full text-[10px] uppercase">🥇 Gold (${c}/10)</span>`;
                    return `<span class="bg-stone-100 text-stone-700 border border-stone-300 font-bold px-2.5 py-0.5 rounded-full text-[10px] uppercase">🥈 Silver (${c}/10)</span>`;
                })()}
            </td>
            <td class="py-3 px-3 text-right whitespace-nowrap">
                <button onclick="printMemberFromTable('${m.idMember}')" class="text-iggo-maroon hover:text-iggo-maroondark font-semibold text-[11px] px-2 py-1 rounded hover:bg-amber-50 transition">
                    Cetak
                </button>
                <button onclick="deleteMember('${m.idMember}')" class="text-red-600 hover:text-red-800 font-semibold text-[11px] px-2 py-1 rounded hover:bg-red-50 transition">
                    Hapus
                </button>
            </td>
        </tr>
    `).join("");
}

async function deleteMember(idMember) {
    if (!idMember) return;
    if (!confirm(`Yakin ingin menghapus Member VIP "${idMember}"?`)) return;

    if (window.supabaseClient) {
        await window.supabaseClient.from("members").delete().eq("id", idMember);
    }

    try {
        const membersDb = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
        const updated = membersDb.filter(m => (m.idMember || "").toLowerCase() !== idMember.toLowerCase());
        localStorage.setItem("iggo_members_db", JSON.stringify(updated));
    } catch (e) {}

    await loadTotalMembers();
    await renderMemberTable();
    if (typeof showToast === "function") showToast(`Member ${idMember} berhasil dihapus.`, "success");
}

function exportMembersCSV() {
    if (!allMembersCache || allMembersCache.length === 0) {
        if (typeof showToast === "function") showToast("Belum ada data member untuk diekspor.", "info");
        else alert("Belum ada data member untuk diekspor.");
        return;
    }

    const headers = ["ID Member", "Nama Lengkap", "No HP", "Alamat", "Instagram", "Email", "Tanggal Daftar", "Total Cap"];
    const rows = allMembersCache.map(m => [
        m.idMember || "",
        m.nama || "",
        m.hp || "",
        m.alamat || "",
        m.ig || "",
        m.email || "",
        m.tanggal || "",
        m.totalCap || 0
    ]);

    const csvContent = [headers, ...rows]
        .map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Data-Member-IGGO-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    if (typeof showToast === "function") showToast("Data member berhasil diekspor ke CSV!", "success");
}

function filterMemberTable() {
    memberCurrentPage = 1;
    const q = (document.getElementById("memberSearchFilter")?.value || "").trim().toLowerCase();
    if (!q) {
        displayMemberRows(allMembersCache);
        return;
    }
    const filtered = allMembersCache.filter(m =>
        (m.nama || "").toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q)
    );
    displayMemberRows(filtered);
}

async function loadTotalMembers() {
    const el = document.getElementById("adminTotalMemberCount");
    if (!el) return;
    el.textContent = "⏳...";

    if (!window.supabaseClient) {
        try {
            const members = JSON.parse(localStorage.getItem("iggo_members_db") || "[]");
            el.textContent = members.length;
        } catch (e) {
            el.textContent = "0";
        }
        return;
    }

    const { count, error } = await window.supabaseClient
        .from("members")
        .select("*", { count: "exact", head: true });

    el.textContent = error ? "0" : (count || 0);
}

async function renderKasirList() {
    const container = document.getElementById("kasirListContainer");
    if (!container) return;

    if (!window.supabaseClient) {
        const users = typeof getLocalUsers === "function" ? getLocalUsers() : [];
        const kasirs = users.filter(u => u.role === "kasir");
        if (kasirs.length === 0) {
            container.innerHTML = `<p class="text-stone-400 py-3">Belum ada akun kasir terdaftar.</p>`;
            return;
        }
        container.innerHTML = kasirs.map(k => `
            <div class="py-2.5 flex items-center justify-between gap-3">
                <div>
                    <p class="font-bold text-stone-800">${k.nama}</p>
                    <p class="text-stone-500 font-mono text-[11px]">${k.email}</p>
                </div>
                <div class="flex items-center gap-2">
                    <span class="bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full text-[10px] uppercase">Kasir</span>
                    <button type="button" onclick="openDeleteKasirModal('${k.email}', '${(k.nama || '').replace(/'/g, "\\'")}', '${k.email}')"
                        class="text-red-600 hover:text-red-800 font-semibold text-[11px] px-2 py-1 rounded hover:bg-red-50 transition">Hapus</button>
                </div>
            </div>
        `).join("");
        return;
    }

    const { data: kasirs, error } = await window.supabaseClient
        .from("profiles")
        .select("id, nama, email, role")
        .eq("role", "kasir")
        .order("id", { ascending: true });

    if (error || !kasirs || kasirs.length === 0) {
        container.innerHTML = `<p class="text-stone-400 py-3">Belum ada akun kasir terdaftar.</p>`;
        return;
    }

    container.innerHTML = kasirs.map(k => `
        <div class="py-2.5 flex items-center justify-between gap-3">
            <div>
                <p class="font-bold text-stone-800">${k.nama}</p>
                <p class="text-stone-500 font-mono text-[11px]">${k.email}</p>
            </div>
            <div class="flex items-center gap-2">
                <span class="bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full text-[10px] uppercase">Kasir</span>
                <button type="button" onclick="openDeleteKasirModal('${k.id}', '${(k.nama || '').replace(/'/g, "\\'")}', '${k.email}')"
                    class="text-red-600 hover:text-red-800 font-semibold text-[11px] px-2 py-1 rounded hover:bg-red-50 transition">Hapus</button>
            </div>
        </div>
    `).join("");
}

let pendingDeleteKasir = null;
function openDeleteKasirModal(id, nama, email) {
    pendingDeleteKasir = { id, nama, email };
    const modal = document.getElementById("deleteKasirModal");
    const desc = document.getElementById("deleteKasirModalDesc");
    if (desc) desc.textContent = `Yakin ingin menghapus akun kasir "${nama}" (${email})?`;
    const btn = document.getElementById("confirmDeleteKasirBtn");
    if (btn) btn.onclick = confirmDeleteKasir;
    if (modal) modal.classList.remove("hidden");
}

function closeDeleteKasirModal() {
    pendingDeleteKasir = null;
    const modal = document.getElementById("deleteKasirModal");
    if (modal) modal.classList.add("hidden");
}

async function confirmDeleteKasir() {
    if (!pendingDeleteKasir) return;
    const { id, email } = pendingDeleteKasir;
    if (window.supabaseClient) {
        await window.supabaseClient.from("profiles").delete().eq("id", id);
    } else if (typeof getLocalUsers === "function" && typeof saveLocalUsers === "function") {
        const users = getLocalUsers().filter(u => (u.email || "").toLowerCase() !== (email || "").toLowerCase());
        saveLocalUsers(users);
    }
    closeDeleteKasirModal();
    await renderKasirList();
    if (typeof showToast === "function") showToast("Akun kasir berhasil dihapus.", "success");
}

async function handleAddKasir(e) {
    e.preventDefault();
    const nama = document.getElementById("kasirNamaInput").value.trim();
    const email = document.getElementById("kasirEmailInput").value.trim().toLowerCase();
    const password = document.getElementById("kasirPassInput").value.trim();

    if (!nama || !email || password.length < 6) {
        alert("Nama, email, dan password (minimal 6 karakter) wajib diisi.");
        return;
    }
    if (!window.supabaseClient) {
        const users = typeof getLocalUsers === "function" ? getLocalUsers() : [];
        if (users.some(u => u.email.toLowerCase() === email)) {
            alert("Email tersebut sudah terdaftar.");
            return;
        }
        users.push({ id: "local-" + Date.now(), nama, email, password, role: "kasir" });
        if (typeof saveLocalUsers === "function") saveLocalUsers(users);
        e.target.reset();
        await renderKasirList();
        alert(`Akun kasir "${nama}" berhasil ditambahkan (Mode Lokal)!`);
        return;
    }

    // Gunakan client sementara agar sesi Admin yang sedang login tidak tertimpa
    const tempClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
    });

    const { error } = await tempClient.auth.signUp({
        email,
        password,
        options: {
            data: { nama, role: "kasir" }
        }
    });

    if (error) {
        alert("Gagal menambahkan kasir: " + error.message);
        return;
    }

    e.target.reset();
    await renderKasirList();
    alert(`Akun kasir "${nama}" berhasil ditambahkan ke Supabase!`);
}

async function autoDetectAdminIp() {
    updateAdminHostIpDisplay();
}

function getAdminServerOrigin() {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "[::]") {
        return window.location.origin;
    }
    const savedIp = localStorage.getItem("iggo_server_ip") || ADMIN_CONFIG.SERVER_IP || "10.229.253.125";
    return `http://${savedIp}:3000`;
}

function updateAdminHostIpDisplay() {
    const el = document.getElementById("adminHostIp");
    if (el) {
        const savedIp = localStorage.getItem("iggo_server_ip") || ADMIN_CONFIG.SERVER_IP || "10.229.253.125";
        el.textContent = `${savedIp}:3000`;
    }
}

function adminChangeIp() {
    const current = localStorage.getItem("iggo_server_ip") || ADMIN_CONFIG.SERVER_IP || "10.229.253.125";
    const newIp = prompt("Masukkan Alamat IP Wi-Fi Komputer Anda (contoh: 10.229.253.125):", current);
    if (newIp && newIp.trim()) {
        localStorage.setItem("iggo_server_ip", newIp.trim());
        updateAdminHostIpDisplay();
        if (currentAdminMember) renderAdminCard(currentAdminMember);
        alert("Alamat IP Host QR berhasil diubah ke: " + newIp.trim() + ":3000\nQR Code kartu fisik otomatis diperbarui!");
    }
}

function quickAdminSelect(id) {
    document.getElementById("adminQuery").value = id;
    adminSearchMember();
}

async function adminSearchMember() {
    const input = document.getElementById("adminQuery");
    const query = input ? input.value.trim().toLowerCase() : "";
    if (!query) {
        alert("Silakan masukkan ID Member terlebih dahulu.");
        return;
    }

    const loading = document.getElementById("adminLoading");
    if (loading) loading.classList.remove("hidden");

    let found = null;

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
                    tanggal: (data.created_at || "").split("T")[0] || "-"
                };
            }
        } catch (err) {}
    }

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
        currentAdminMember = found;
        renderAdminCard(found);
    } else {
        alert("Data Member tidak ditemukan.\nPastikan ID Member (misal: IGK-001) sudah terdaftar.");
    }
}

function renderAdminCard(m) {
    const area = document.getElementById("adminCardArea");
    if (area) area.classList.remove("hidden");
    // Sisi Depan
    setAdminTxt("printCardNama", m.nama);
    setAdminTxt("printCardId", m.idMember);
    setAdminTxt("printCardDate", "MEMBER SEJAK: " + m.tanggal);

    // Sisi Belakang
    setAdminTxt("printCardBackNama", m.nama);
    setAdminTxt("printCardBackId", "ID: " + m.idMember);

    // QR Code mengarah ke pass.html (Halaman Mobile VIP Pass Pelanggan!)
    const baseOrigin = getAdminServerOrigin();
    const targetUrl = `${baseOrigin}/pass.html?id=${encodeURIComponent(m.idMember)}`;

    // margin=8 & ecc=M untuk ketajaman scan kamera HP
    const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=8&ecc=M&data=${encodeURIComponent(targetUrl)}`;
    const qrImg = document.getElementById("printCardQr");
    if (qrImg) qrImg.src = qrApiUrl;

    // Update Toolbar Link
    const linkEl = document.getElementById("adminQrLink");
    if (linkEl) linkEl.textContent = targetUrl;

    const testBtn = document.getElementById("adminTestPassBtn");
    if (testBtn) testBtn.href = targetUrl;
}

function adminCopyQrLink() {
    if (!currentAdminMember) return;
    const baseOrigin = getAdminServerOrigin();
    const targetUrl = `${baseOrigin}/pass.html?id=${encodeURIComponent(currentAdminMember.idMember)}`;
    navigator.clipboard.writeText(targetUrl).then(() => {
        alert("Tautan VIP Pass Pelanggan berhasil disalin ke clipboard:\n" + targetUrl);
    }).catch(() => {
        prompt("Salin tautan ini:", targetUrl);
    });
}

async function adminDownloadFront() {
    const nama = (document.getElementById("printCardNama")?.textContent || "-").trim();
    const idMember = (document.getElementById("printCardId")?.textContent || "-").trim();
    const tanggal = (document.getElementById("printCardDate")?.textContent || "MEMBER SEJAK: -").trim();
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

        // 4. QR CODE di dalam kotak putih (x=703, y=293, w=138, h=135)
        if (qrImgEl && qrImgEl.src) {
            try {
                const qr = await loadImg(qrImgEl.src);
                ctx.drawImage(qr, 709, 299, 126, 123);
            } catch (e) {}
        }

        const link = document.createElement("a");
        link.download = `Kartu-Member-IGGO-Depan-${idMember}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
    } catch (err) {
        console.error(err);
        alert("Gagal mengunduh kartu.");
    }
}

function adminDownloadBack() {
    const card = document.getElementById("memberCardBack");
    if (!card) return;
    html2canvas(card, { scale: 3, useCORS: true, backgroundColor: null }).then(canvas => {
        const link = document.createElement("a");
        link.download = `Kartu-Member-IGGO-Belakang-${currentAdminMember ? currentAdminMember.idMember : "VIP"}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
    });
}

function setAdminTxt(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val !== undefined && val !== null ? val : "-";
}
