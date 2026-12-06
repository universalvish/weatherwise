import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

export async function getNotificationPermission() {
  if (Capacitor.isNativePlatform()) {
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== "granted") {
      permission = await LocalNotifications.requestPermissions();
    }
    return permission.display;
  }

  if (!("Notification" in window)) {
    throw new Error("Notifications are not supported on this device.");
  }
  if (Notification.permission === "default") {
    return Notification.requestPermission();
  }
  return Notification.permission;
}

export async function sendWeatherNotification(title, body) {
  if (Capacitor.isNativePlatform()) {
    await LocalNotifications.schedule({
      notifications: [{
        id: Math.floor(Date.now() % 2147483647),
        title,
        body,
        schedule: { at: new Date(Date.now() + 1000) },
      }],
    });
    return;
  }

  if (!("Notification" in window) || Notification.permission !== "granted") {
    throw new Error("Allow notifications in your device or browser settings first.");
  }
  new Notification(title, { body, icon: "./icon.svg", tag: "weatherwise-alert" });
}
