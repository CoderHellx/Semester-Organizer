/**
 * Installing the app on a phone/laptop ("Add to Home Screen") and background reminders.
 * The real work happens in public/sw.js (the service worker).
 */

// Chrome/Edge/Android fire this event when the app can be installed. We keep it so a
// button in Settings can show the install dialog later.
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

export function startPwa() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // don't show Chrome's own banner; we offer it in Settings
    installEvent = e as InstallEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    changed();
  });
  // Only in the built site: during development the service worker would cache stale code.
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  }
}

export const onPwaChange = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

export const isInstalled = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const canInstall = () => installEvent !== null;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export async function install() {
  if (!installEvent) return;
  await installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  changed();
}

// ---------- reminders ----------

/** Background reminders need: Android Chrome/Edge + the app installed + notification permission. */
export function remindersSupported() {
  return "serviceWorker" in navigator && "Notification" in window && "periodicSync" in ServiceWorkerRegistration.prototype;
}

export async function enableReminders(): Promise<string> {
  if (!remindersSupported()) return "This browser can't send background reminders. Use the calendar file instead.";
  if ((await Notification.requestPermission()) !== "granted") return "Notifications are blocked. Allow them in the browser's site settings.";
  const reg = await navigator.serviceWorker.ready;
  try {
    // About twice a day the phone wakes the app up to check for things due today/tomorrow.
    await (reg as unknown as { periodicSync: { register: (tag: string, o: { minInterval: number }) => Promise<void> } }).periodicSync.register("due-soon", {
      minInterval: 12 * 60 * 60 * 1000,
    });
  } catch {
    return "Reminders need the app to be installed first (Install app above).";
  }
  reg.active?.postMessage("check-reminders");
  return "✓ Reminders on. You'll get a notification for things due today or tomorrow.";
}
