/*
 * Service worker: makes the app open without internet, and (on Android, when the app
 * is installed) shows "due tomorrow" reminders in the background.
 *
 * Offline strategy:
 *  - pages: try the network first (so you always get the newest version), use the saved copy when offline
 *  - files in assets/ have a hash in their name and never change, so the saved copy is used first
 * Only this site's own files are saved. Calls to AI services always go to the network.
 */
const CACHE = "so-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Save the page and the scripts/styles it loads, so the very first visit already works offline.
      const res = await fetch("./", { cache: "no-store" });
      const html = await res.clone().text();
      await cache.put("./", res);
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|webmanifest))"/g)].map((m) => m[1]);
      await Promise.all(assets.map((a) => cache.add(a).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE && key.startsWith("so-v")) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          (await caches.open(CACHE)).put("./", res.clone());
          return res;
        } catch {
          return (await caches.match("./")) || Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })(),
  );
});

// ---------- reminders (Android Chrome/Edge, installed app only) ----------

/** Read all rows of one table from the app's database (the app stores data with Dexie in IndexedDB). */
function readAll(dbName, store) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(dbName);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(store)) return resolve([]);
      const req = db.transaction(store).objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function remind() {
  const [semesters, courses, graded] = await Promise.all(["semesters", "courses", "graded"].map((s) => readAll("semester-organizer", s)));
  const active = new Set(semesters.filter((s) => !s.archived).map((s) => s.id));
  const code = new Map(courses.filter((c) => active.has(c.semesterId)).map((c) => [c.id, c.code]));
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const due = graded.filter((g) => !g.done && g.date && code.has(g.courseId) && (g.date === iso(today) || g.date === iso(tomorrow)));
  if (!due.length) return;

  // Remember what was already announced, so each item is announced once per day.
  const cache = await caches.open("so-reminders");
  const seenRes = await cache.match("seen");
  const seen = seenRes ? await seenRes.json() : {};
  const fresh = due.filter((g) => seen[g.id] !== iso(today));
  if (!fresh.length) return;
  for (const g of fresh) seen[g.id] = iso(today);
  await cache.put("seen", new Response(JSON.stringify(seen)));

  const line = (g) => `${code.get(g.courseId)}: ${g.title} (${g.date === iso(today) ? "today" : "tomorrow"})`;
  await self.registration.showNotification(fresh.length === 1 ? "Due soon" : `${fresh.length} things due soon`, {
    body: fresh.slice(0, 4).map(line).join("\n"),
    icon: "icon-192.png",
    tag: "due-soon",
  });
}

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "due-soon") event.waitUntil(remind());
});

self.addEventListener("message", (event) => {
  if (event.data === "check-reminders") event.waitUntil(remind());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window" });
      if (wins[0]) return wins[0].focus();
      return self.clients.openWindow("./#/now");
    })(),
  );
});
