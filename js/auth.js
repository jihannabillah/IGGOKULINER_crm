/**
 * ==============================================================
 * IGGO KULINER — SUPABASE ROLE-BASED AUTHENTICATION (auth.js)
 * Mendukung 3 Role: pelanggan, kasir, admin
 * ==============================================================
 */

const AUTH_CONFIG = {
    SESSION_KEY: "iggo_auth_session",
    LOCAL_USERS_KEY: "iggo_local_users",
    ROLE_HOME: {
        pelanggan: "pelanggan.html",
        kasir: "kasir.html",
        admin: "admin.html"
    }
};

function getLocalUsers() {
    let users = [];
    try {
        const raw = localStorage.getItem(AUTH_CONFIG.LOCAL_USERS_KEY);
        if (raw) users = JSON.parse(raw);
    } catch (e) {
        users = [];
    }
    if (!Array.isArray(users) || users.length === 0) {
        users = [
            { id: "local-admin", nama: "Administrator IGGO", email: "admin@iggokuliner.com", password: "admin123", role: "admin" },
            { id: "local-kasir", nama: "Kasir Utama IGGO", email: "kasir@iggokuliner.com", password: "kasir123", role: "kasir" }
        ];
        localStorage.setItem(AUTH_CONFIG.LOCAL_USERS_KEY, JSON.stringify(users));
    }
    return users;
}

function saveLocalUsers(users) {
    localStorage.setItem(AUTH_CONFIG.LOCAL_USERS_KEY, JSON.stringify(users));
}

// Register User Baru ke Supabase Auth (Otomatis Role: "pelanggan")
async function registerUser({ nama, email, password }) {
    const cleanNama = (nama || "").trim();
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPass = (password || "").trim();

    if (!cleanNama || !cleanEmail || !cleanPass) {
        return { success: false, message: "Nama, email, dan password wajib diisi." };
    }
    if (cleanPass.length < 6) {
        return { success: false, message: "Password minimal 6 karakter." };
    }
    if (!window.supabaseClient) {
        const users = getLocalUsers();
        if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
            return { success: false, message: "Email sudah terdaftar. Silakan login." };
        }
        const newUser = {
            id: "local-" + Date.now(),
            nama: cleanNama,
            email: cleanEmail,
            password: cleanPass,
            role: "pelanggan"
        };
        users.push(newUser);
        saveLocalUsers(users);
        return { success: true, user: newUser };
    }

    const { data, error } = await window.supabaseClient.auth.signUp({
        email: cleanEmail,
        password: cleanPass,
        options: {
            data: {
                nama: cleanNama,
                role: "pelanggan"
            }
        }
    });

    if (error) {
        return { success: false, message: error.message };
    }

    return {
        success: true,
        user: {
            id: data.user ? data.user.id : "",
            nama: cleanNama,
            email: cleanEmail,
            role: "pelanggan"
        }
    };
}

// Login User via Supabase Auth & Ambil Role dari tabel profiles
async function loginUser({ email, password }) {
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPass = (password || "").trim();

    if (!cleanEmail || !cleanPass) {
        return { success: false, message: "Email dan password wajib diisi." };
    }
    if (!window.supabaseClient) {
        const users = getLocalUsers();
        const found = users.find(u => u.email.toLowerCase() === cleanEmail && u.password === cleanPass);
        if (!found) {
            return { success: false, message: "Email atau password salah." };
        }
        const sessionUser = { id: found.id, nama: found.nama, email: found.email, role: found.role };
        setSession(sessionUser);
        return {
            success: true,
            user: sessionUser,
            redirectUrl: AUTH_CONFIG.ROLE_HOME[sessionUser.role] || "pelanggan.html"
        };
    }

    const { data, error } = await window.supabaseClient.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPass
    });

    if (error) {
        return { success: false, message: "Email atau password salah." };
    }

    const userId = data.user.id;
    let profile = {
        id: userId,
        nama: data.user.user_metadata?.nama || cleanEmail.split("@")[0],
        email: cleanEmail,
        role: data.user.user_metadata?.role || "pelanggan"
    };

    // Ambil role resmi dari tabel public.profiles
    let { data: profData } = await window.supabaseClient
        .from("profiles")
        .select("id, nama, email, role")
        .eq("id", userId)
        .maybeSingle();

    if (!profData) {
        const { data: byEmail } = await window.supabaseClient
            .from("profiles")
            .select("id, nama, email, role")
            .ilike("email", cleanEmail)
            .maybeSingle();
        profData = byEmail;
    }

    if (profData && profData.role) {
        profile = profData;
    }

    setSession(profile);

    return {
        success: true,
        user: profile,
        redirectUrl: AUTH_CONFIG.ROLE_HOME[profile.role] || "pelanggan.html"
    };
}

function setSession(user) {
    const payload = {
        ...user,
        loginAt: new Date().toISOString()
    };
    localStorage.setItem(AUTH_CONFIG.SESSION_KEY, JSON.stringify(payload));
}

function getSession() {
    try {
        const raw = localStorage.getItem(AUTH_CONFIG.SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

async function logoutUser() {
    if (window.supabaseClient) {
        try {
            await window.supabaseClient.auth.signOut();
        } catch (e) {}
    }
    localStorage.removeItem(AUTH_CONFIG.SESSION_KEY);
    window.location.href = "index.html";
}

// Role-Based Auth Guard
function requireAuth(allowedRoles = []) {
    const session = getSession();
    if (!session || !session.role) {
        window.location.href = "login.html";
        return null;
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
        const home = AUTH_CONFIG.ROLE_HOME[session.role] || "pelanggan.html";
        window.location.href = home;
        return null;
    }

    return session;
}

// Render Info User + Tombol Logout di Navbar
function renderAuthNavbar(containerId = "authNavbarSlot") {
    const session = getSession();
    const slot = document.getElementById(containerId);
    if (!slot || !session) return;

    const roleColors = {
        admin: "bg-amber-400 text-stone-900",
        kasir: "bg-emerald-500 text-white",
        pelanggan: "bg-iggo-maroon text-amber-200 border border-amber-400/40"
    };
    const badgeClass = roleColors[session.role] || "bg-stone-700 text-white";

    slot.innerHTML = `
        <div class="flex items-center gap-2">
            <div class="hidden sm:flex items-center gap-1.5 bg-black/20 px-2.5 py-1 rounded-full border border-white/15">
                <span class="text-[11px] font-semibold truncate max-w-[110px]">${session.nama}</span>
                <span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${badgeClass}">${session.role}</span>
            </div>
            <button onclick="logoutUser()" title="Keluar dari akun"
                class="bg-red-700 hover:bg-red-800 text-white text-[10px] sm:text-xs font-bold px-2.5 sm:px-3 py-1.5 rounded-full transition shadow-sm flex items-center gap-1">
                <span>🚪</span><span class="hidden sm:inline">Logout</span>
            </button>
        </div>
    `;
}

// ==============================================================
// LUPA PASSWORD & ATUR ULANG PASSWORD (SUPABASE AUTH)
// ==============================================================
async function requestPasswordReset(email) {
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail) {
        return { success: false, message: "Harap masukkan alamat email Anda." };
    }

    if (!window.supabaseClient) {
        return { success: false, message: "Layanan reset password memerlukan koneksi server Supabase." };
    }

    try {
        const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
        const redirectTo = window.location.origin + (isLocal ? "/reset-password.html" : "/reset-password");
        const { error } = await window.supabaseClient.auth.resetPasswordForEmail(cleanEmail, { redirectTo });

        if (error) {
            const msg = (error.message || "").toLowerCase();
            if (msg.includes("rate limit")) {
                return { success: false, message: "Permintaan terlalu sering. Silakan tunggu beberapa menit lalu coba lagi." };
            }
            return { success: false, message: error.message || "Gagal mengirim tautan reset password." };
        }

        return {
            success: true,
            message: "Tautan atur ulang password telah dikirim ke email Anda. Silakan cek Kotak Masuk atau folder Spam."
        };
    } catch (err) {
        return { success: false, message: "Terjadi kesalahan koneksi. Silakan coba lagi." };
    }
}

async function updateUserPassword(newPassword) {
    const cleanPass = (newPassword || "").trim();
    if (cleanPass.length < 6) {
        return { success: false, message: "Password baru minimal 6 karakter." };
    }

    if (!window.supabaseClient) {
        return { success: false, message: "Koneksi server Supabase tidak tersedia." };
    }

    try {
        const { error } = await window.supabaseClient.auth.updateUser({ password: cleanPass });
        if (error) {
            return { success: false, message: error.message || "Gagal memperbarui password." };
        }
        try {
            await window.supabaseClient.auth.signOut();
        } catch (e) {}
        localStorage.removeItem(AUTH_CONFIG.SESSION_KEY);
        return { success: true, message: "Password berhasil diperbarui! Silakan masuk dengan password baru Anda." };
    } catch (err) {
        return { success: false, message: "Terjadi kesalahan saat menyimpan password baru." };
    }
}
