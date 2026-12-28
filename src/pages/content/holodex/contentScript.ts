import { inject, Options } from "@utils";
import injectPath from "./holodex-inject?script&module";

const THUMB_UP_PATH_PREFIX = "M23,10C23,8.89 22.1,8 21,8H14.68";

let isLikeButtonEnabled = true;

// Inject the main-world flags into Holodex
void inject(injectPath);

function syncLikeButtonVisibility() {
  const thumbPaths = document.querySelectorAll<SVGPathElement>(
    `button.v-btn svg path[d^="${THUMB_UP_PATH_PREFIX}"]`
  );

  thumbPaths.forEach((path) => {
    const button = path.closest("button");
    if (!button) return;

    if (isLikeButtonEnabled) {
      button.style.removeProperty("display");
    } else {
      button.style.setProperty("display", "none", "important");
    }
  });
}

// Read initial state using your Options helper (defaults to schema.remoteYoutubeLikeButton = true)
Options.get("remoteYoutubeLikeButton").then((enabled) => {
  isLikeButtonEnabled = enabled;
  syncLikeButtonVisibility();
});

// Listen for live changes from Options / Popup without requiring a page refresh
Options.onChange("remoteYoutubeLikeButton", (enabled) => {
  isLikeButtonEnabled = enabled;
  syncLikeButtonVisibility();
});

// Watch for Holodex's Vue SPA mounting or re-rendering the toolbar
const observer = new MutationObserver(() => {
  if (!isLikeButtonEnabled) {
    syncLikeButtonVisibility();
  }
});

if (document.documentElement) {
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}
