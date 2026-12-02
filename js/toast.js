/**
 * ==============================================================
 * IGGO KULINER — TOAST NOTIFICATION COMPONENT
 * Pengganti alert() bawaan browser agar UX lebih modern & rapi
 * ==============================================================
 */
function showToast(message, type = "success") {
    let container = document.getElementById("iggoToastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "iggoToastContainer";
        container.className = "fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0";
        document.body.appendChild(container);
    }

    const styles = {
        success: "bg-emerald-900 text-white border-emerald-500",
        error: "bg-red-900 text-white border-red-500",
        info: "bg-iggo-maroondark text-amber-100 border-iggo-gold"
    };
    const icons = {
        success: "✓",
        error: "✕",
        info: "ℹ"
    };

    const toast = document.createElement("div");
    toast.className = `pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border shadow-xl text-xs font-medium transition-all duration-300 translate-x-4 opacity-0 ${styles[type] || styles.info}`;
    toast.innerHTML = `
        <span class="font-bold text-sm leading-none mt-0.5">${icons[type] || icons.info}</span>
        <span class="flex-1 leading-relaxed">${message}</span>
    `;

    container.appendChild(toast);
    requestAnimationFrame(() => {
        toast.classList.remove("translate-x-4", "opacity-0");
    });

    setTimeout(() => {
        toast.classList.add("translate-x-4", "opacity-0");
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// Indikator Status Koneksi Internet (Offline / Online) & Registrasi PWA Service Worker
window.addEventListener("offline", () => {
    showToast("Koneksi internet terputus. Beberapa fitur sinkronisasi tertunda.", "error");
});

window.addEventListener("online", () => {
    showToast("Koneksi internet kembali terhubung.", "success");
});

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {});
    });
}
