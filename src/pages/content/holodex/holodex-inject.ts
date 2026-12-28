declare global {
  interface Window {
    ARCHIVE_CHAT_OVERRIDE?: boolean;
    HOLODEX_PLUS_INSTALLED?: boolean;
    HOLODEX_PLUS_INSTALLED_V3?: boolean;
  }
}

console.log("[Holodex+] Activated");

window.ARCHIVE_CHAT_OVERRIDE = true;
window.HOLODEX_PLUS_INSTALLED = true;
window.HOLODEX_PLUS_INSTALLED_V3 = true;

export {};
