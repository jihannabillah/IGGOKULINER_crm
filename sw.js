const CACHE_NAME = "iggo-kuliner-v1";
const ASSETS_TO_CACHE = [
    "/",
    "/index.html",
    "/login.html",
    "/register.html",
    "/pelanggan.html",
    "/kasir.html",
    "/admin.html",
    "/pass.html",
    "/css/style.css",
    "/assets/logo-iggo.jpg"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE)).catch(() => {})
    );
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    event.respondWith(
        fetch(event.request).catch(() => caches.match(event.request))
    );
});
