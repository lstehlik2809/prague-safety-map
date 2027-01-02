import { Capacitor, registerPlugin } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { LocalNotifications } from "@capacitor/local-notifications";
const BG = registerPlugin("BackgroundGeolocation");
export const native = Capacitor.isNativePlatform();
// GitHub Pages serves static assets. Only the optional agent integration needs a server.
export const base =
  native || location.hostname.endsWith(".github.io")
    ? "https://prague-safety-map.louies2809.chatgpt.site"
    : location.origin;
export function untrack(id) {
  if (native) BG.removeWatcher({ id }).catch(() => {});
  else navigator.geolocation.clearWatch(id);
}
export async function track(receive, error, cs, isActive) {
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") throw Error("permissions");
  if (Capacitor.getPlatform() === "android") {
    const gps = await Geolocation.requestPermissions({
      permissions: ["location"],
    });
    if (gps.location !== "granted") throw Error("permissions");
  }
  if (!isActive()) return;
  return BG.addWatcher(
    {
      backgroundTitle: "Prague Safety Map",
      backgroundMessage: cs
        ? "Upozornění podle polohy jsou zapnutá. Klepněte pro správu."
        : "Area alerts are using your location. Tap to manage.",
      requestPermissions: true,
      stale: false,
      distanceFilter: 30,
    },
    (location, err) => {
      if (!isActive()) return;
      if (err || !location) {
        error({ code: err?.code === "NOT_AUTHORIZED" ? 1 : 2 });
        return;
      }
      receive({ coords: location });
    },
  );
}
export function once(opts) {
  return Geolocation.getCurrentPosition(opts);
}
export async function notify(title, body) {
  if (native)
    await LocalNotifications.schedule({
      notifications: [{ title, body, largeBody: body, id: 3191 }],
    });
}
