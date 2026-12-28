// Service worker de la PWA. Dos cachés:
// · Shell «muro-<versión>»: HTML, manifest y bundles de Vite. Cada versión publicada tiene la suya
//   (pwa.ts registra «sw.js?v=<versión>») y al activarse una nueva se borran las anteriores.
// · Pesados «muro-pesados»: los ficheros de public/assets (modelos, texturas, HDRI, entornos de circuito).
//   Sobrevive a las publicaciones. Cada fichero se guarda con el hash de su contenido en la clave
//   («assets/env-tracks/spa.json?h=<hash>», según dist/pesados.json, que genera vite.config.ts), así que
//   tras una publicación solo se vuelven a bajar los que cambian. Los de un circuito se expulsan por LRU
//   (los últimos MAX_CIRCUITOS circuitos o MAX_MB_CIRCUITOS, lo que llegue antes; nunca el que está en uso);
//   los comunes («comun») no se expulsan.
// Sin red y sin el fichero en caché, la petición falla y el juego cae a su versión procedural.
const VERSION = new URL(self.location.href).searchParams.get("v") || "v2";
const CACHE = "muro-" + VERSION;
const PESADOS = "muro-pesados";
const MAX_CIRCUITOS = 6;
const MAX_MB_CIRCUITOS = 200;
const BASE = new URL("./", self.location.href).href; // carpeta del service worker (base "./" de Vite)
const MAN_URL = BASE + "pesados.json";
const LRU_URL = BASE + "__lru-pesados__";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icono-192.png"];
const STATIC_RE = /\/assets\/|\.(?:js|css|glb|webp|hdr|wasm|woff2?|png|svg|json)$/i;

// ---------- manifiesto de pesados ----------

let manP = null;
/** Manifiesto de esta versión (de la caché del shell; si no está, de la red). null si no hay. */
function manifiesto() {
  if (!manP) {
    manP = caches.open(CACHE)
      .then((c) => c.match(MAN_URL).then((hit) => hit || fetch(MAN_URL, { cache: "no-cache" }).then((r) => {
        if (r.ok) c.put(MAN_URL, r.clone());
        return r;
      })))
      .then((r) => (r && r.ok ? r.json() : null))
      .catch(() => null)
      .then((m) => {
        if (!m || !m.ficheros) { manP = null; return null; } // reintentar en la próxima petición
        return m;
      });
  }
  return manP;
}

/** Ruta relativa a la base y hash de una clave de la caché pesada. */
function parteClave(key) {
  const u = new URL(key);
  if (!u.href.startsWith(BASE)) return null;
  return { ruta: u.href.slice(BASE.length).replace(/[?#].*$/, ""), h: u.searchParams.get("h") };
}

// ---------- LRU de circuitos ----------

let lru = null; // { [circuito]: último uso (ms) }
let cola = Promise.resolve();
/** Serializa los cambios de la caché pesada que leen y escriben el LRU. */
function enCola(fn) {
  const p = cola.then(fn, fn);
  cola = p.catch(() => {});
  return p;
}

function leeLru(c) {
  if (lru) return Promise.resolve(lru);
  return c.match(LRU_URL).then((r) => (r ? r.json() : {})).catch(() => ({})).then((o) => (lru = o || {}));
}

function guardaLru(c) {
  return c.put(LRU_URL, new Response(JSON.stringify(lru), { headers: { "Content-Type": "application/json" } }));
}

/** Marca el circuito como usado ahora; si se ha guardado un fichero nuevo, expulsa los circuitos sobrantes. */
function toca(grupo, man, nuevo) {
  if (grupo === "comun") return Promise.resolve();
  return enCola(() => caches.open(PESADOS).then((c) => leeLru(c).then(() => {
    const ahora = Date.now();
    const viejo = lru[grupo] || 0;
    lru[grupo] = ahora;
    const tareas = [];
    if (nuevo || ahora - viejo > 60000) tareas.push(guardaLru(c));
    if (nuevo) tareas.push(expulsa(c, man, grupo));
    return Promise.all(tareas);
  })));
}

/** Expulsa los circuitos menos usados que pasan de MAX_CIRCUITOS o MAX_MB_CIRCUITOS, salvo «actual». */
function expulsa(c, man, actual) {
  return c.keys().then((keys) => {
    const porGrupo = {}; // circuito → { claves, bytes }
    for (const k of keys) {
      if (k.url === LRU_URL) continue;
      const p = parteClave(k.url);
      const e = p && man.ficheros[p.ruta];
      if (!e || e.g === "comun") continue;
      const g = (porGrupo[e.g] ||= { claves: [], bytes: 0 });
      g.claves.push(k);
      g.bytes += e.b;
    }
    const orden = Object.keys(porGrupo).sort((a, b) =>
      (a === actual ? -1 : b === actual ? 1 : (lru[b] || 0) - (lru[a] || 0)));
    const fuera = [];
    let n = 0, bytes = 0;
    for (const g of orden) {
      n += 1;
      bytes += porGrupo[g].bytes;
      if (g !== actual && (n > MAX_CIRCUITOS || bytes > MAX_MB_CIRCUITOS * 1024 * 1024)) fuera.push(g);
    }
    if (!fuera.length) return;
    for (const g of fuera) delete lru[g];
    return Promise.all([
      ...fuera.flatMap((g) => porGrupo[g].claves.map((k) => c.delete(k))),
      guardaLru(c),
    ]);
  });
}

/** Borra de la caché pesada lo que ya no está en el manifiesto. Un fichero con otro hash se queda hasta que se
 *  baje el nuevo (pesado() lo sustituye entonces): sin red, mejor la versión anterior que nada. */
function purgaPesados(man) {
  if (!man) return Promise.resolve();
  return enCola(() => caches.open(PESADOS).then((c) => c.keys().then((keys) =>
    Promise.all(keys.filter((k) => {
      if (k.url === LRU_URL) return false;
      const p = parteClave(k.url);
      const e = p && man.ficheros[p.ruta];
      return !e;
    }).map((k) => c.delete(k))))));
}

// ---------- estrategias ----------

/** Fichero de public/assets: caché pesada por hash; si no está en el manifiesto, como un estático más. */
function pesado(req, ruta) {
  return manifiesto().then((man) => {
    const e = man && man.ficheros[ruta];
    if (!e) return cacheFirst(req);
    const clave = BASE + ruta + "?h=" + e.h;
    return caches.open(PESADOS).then((c) => c.match(clave).then((hit) => {
      if (hit) { toca(e.g, man, false); return hit; }
      // «no-cache»: revalida con el servidor por si la caché HTTP guarda una versión anterior del fichero
      return fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then((r) => {
        if (r.status === 200) {
          const copy = r.clone();
          enCola(() => c.keys(BASE + ruta, { ignoreSearch: true })
            .then((viejas) => Promise.all(viejas.filter((k) => k.url !== clave).map((k) => c.delete(k))))
            .then(() => c.put(clave, copy)))
            .then(() => toca(e.g, man, true))
            .catch(() => {});
        }
        return r;
      }).catch((err) =>
        // sin red: mejor la versión anterior del fichero que nada
        c.match(BASE + ruta, { ignoreSearch: true }).then((viejo) => { if (viejo) return viejo; throw err; }));
    }));
  });
}

function networkFirst(req) {
  // «no-cache»: GitHub Pages deja guardar el HTML 10 minutos, y el de la versión anterior pide código que ya no existe
  return fetch(req.mode === "navigate" ? req.url : req, { cache: "no-cache", credentials: "same-origin" })
    .then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return r;
    })
    .catch(() => caches.open(CACHE).then((c) =>
      c.match(req).then((hit) => hit || (req.mode === "navigate" ? c.match("./index.html") : undefined))
    ));
}

function cacheFirst(req) {
  return caches.open(CACHE).then((c) =>
    c.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok) { const copy = r.clone(); c.put(req, copy); }
      return r;
    }))
  );
}

// ---------- ciclo de vida ----------

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all([
        c.addAll(SHELL),
        fetch(MAN_URL, { cache: "no-cache" }).then((r) => (r.ok ? c.put(MAN_URL, r) : undefined)),
      ]))
      .catch(() => { /* no bloquear la instalación si un recurso de respaldo falla */ })
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("muro-") && k !== CACHE && k !== PESADOS).map((k) => caches.delete(k))))
    .then(() => manifiesto())
    .then((man) => purgaPesados(man))
    .then(() => self.clients.claim())
));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  const isNav = e.request.mode === "navigate" || p.endsWith("/") || p.endsWith("/index.html") || p.endsWith("/manifest.webmanifest") || (p.endsWith("/manifest.json") && !url.href.startsWith(BASE + "assets/"));
  if (isNav) { e.respondWith(networkFirst(e.request)); return; }
  const rel = url.href.startsWith(BASE) ? url.href.slice(BASE.length).replace(/[?#].*$/, "") : "";
  const soloVersion = !url.search || [...url.searchParams.keys()].every((k) => k === "v" || k === "h");
  if (rel.startsWith("assets/") && soloVersion) { e.respondWith(pesado(e.request, rel)); return; }
  if (STATIC_RE.test(p)) { e.respondWith(cacheFirst(e.request)); return; }
  e.respondWith(networkFirst(e.request));
});
