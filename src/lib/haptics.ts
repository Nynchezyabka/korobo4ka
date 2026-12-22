/** Лёгкий виброотклик на телефонах, где он поддерживается. На остальных — тихо ничего не делает. */
export function haptic(kind: "light" | "success" = "light") {
  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    navigator.vibrate(kind === "success" ? [18, 40, 28] : 12);
  } catch {
    /* отклик не обязателен */
  }
}
