// Service worker para funcionamento offline (PWA)

const CACHE_NAME = "sr-anarchy-sheet-v45";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/fonts.css",
  "./css/theme.css",
  "./css/theme.css?v=45",
  "./css/animations.css",
  "./css/animations.css?v=45",
  "./css/layout.css",
  "./css/layout.css?v=45",
  "./css/components.css",
  "./css/components.css?v=45",
  "./js/vendor/supabase.js",
  "./js/vendor/supabase.js?v=45",
  "./js/bundle.js",
  "./js/bundle.js?v=45"
];

// Instalação: baixa os arquivos essenciais para o cache e ativa imediatamente
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

// Ativação: limpa versões antigas do cache e assume o controle dos clientes
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Busca: Network-First para código da aplicação (HTML, JS, CSS, JSON)
// Garante que o usuário sempre receba a versão mais recente ao dar F5 online,
// enquanto mantém suporte offline completo com fallback no cache.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // Nunca interceptar ou cachear requisições externas (Supabase Auth, REST, Realtime WebSockets)
  if (!isSameOrigin) return;

  // Se for navegação ou arquivo de código/estilo da aplicação
  const isCodeAsset = isSameOrigin && (
    event.request.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".json") ||
    url.pathname === "/" ||
    url.pathname.endsWith("/")
  );

  if (isCodeAsset) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) return cachedResponse;
            if (event.request.mode === "navigate") {
              return caches.match("./index.html");
            }
          });
        })
    );
    return;
  }

  // Para outros recursos (ex: fontes, ícones): Cache-First com fallback para rede
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request).then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (url.protocol.startsWith("http") || url.hostname.includes("fonts.gstatic.com"))
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      });
    })
  );
});
