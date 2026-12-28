import { Options, loadSVGElement } from "@utils";
import { runtime } from "webextension-polyfill";
import outlineRaw from "@assets/img/outline.svg?raw";
import multiviewRaw from "@assets/img/multiview.svg?raw";

// Injects "Open in Holodex" and "Open in Multiview" into YouTube video three-dots menus
(async () => {
  // Only run in the top-level YouTube frame (manifest has all_frames: true)
  if (window.top !== window.self) return;

  console.log("[Holodex+] yt-menu script loaded");

  // --- Constants & Assets ---
  const outlineIcon = loadSVGElement(outlineRaw);
  const multiviewIcon = loadSVGElement(multiviewRaw);
  const MENU_ITEM_CLASS = "holodex-yt-menu-item";
  const SHARE_SVG_PREFIXES = ["M10 3.158V7.51c", "M15 5.63", "M14 9V5"];

  const videoCardSelectors = [
    "ytd-rich-item-renderer", // Homepage & Subscriptions grid
    "ytd-video-renderer", // Search results
    "ytd-compact-video-renderer", // Watch page sidebar recommendations
    "ytd-grid-video-renderer", // Legacy channel/playlist grids
    "yt-lockup-view-model", // Newer YouTube ViewModel video cards
    "ytm-shorts-lockup-view-model", // Newer Shorts shelf cards
    "ytm-shorts-lockup-view-model-v2", // Shorts shelf cards v2
    "ytd-reel-item-renderer", // Legacy Shorts shelf cards
  ].join(", ");

  // --- Mutable State ---
  let isEnabled = await Options.get("holodexInYoutubeMenu");
  let activeVideoUrl = "";

  // --- Helper Functions ---
  function closeYouTubeMenu() {
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        bubbles: true,
      })
    );
  }

  function setMenuItemLabel(item: HTMLElement, label: string) {
    // Legacy menus: the label element hides itself while marked as empty
    const legacyLabel = item.querySelector("yt-formatted-string");
    if (legacyLabel) {
      legacyLabel.textContent = label;
      legacyLabel.removeAttribute("is-empty");
      return;
    }

    // Find the innermost element that directly holds the "Add to queue" text
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    let textNode: Node | null;
    while ((textNode = walker.nextNode())) {
      if (textNode.nodeValue && textNode.nodeValue.trim().length > 0) {
        textNode.nodeValue = label;
        return;
      }
    }
  }

  // Fills in our label and icon. Legacy menu items (ytd-menu-service-item-renderer)
  // reset their content and hide themselves once attached to the page, so this also
  // runs after insertion. It does nothing when the item is already filled in.
  function fillMenuItem(item: HTMLElement, isMultiview: boolean) {
    const label = isMultiview ? "Open in Multiview" : "Open in Holodex";
    if (
      !item.hidden &&
      item.textContent?.trim() === label &&
      item.querySelector("svg")
    )
      return;

    item.hidden = false;
    setMenuItemLabel(item, label);
    item
      .querySelector("yt-icon, .yt-icon-shape")
      ?.replaceChildren(
        (isMultiview ? multiviewIcon : outlineIcon).cloneNode(true)
      );
  }

  function createMenuItem(
    templateItem: Element,
    isMultiview: boolean
  ): HTMLElement {
    const item = templateItem.cloneNode(true) as HTMLElement;
    item.classList.add(MENU_ITEM_CLASS);
    fillMenuItem(item, isMultiview);

    item.addEventListener(
      "click",
      (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        if (!activeVideoUrl) return;

        runtime.sendMessage({
          greeting: "openHolodex",
          pageUrl: activeVideoUrl,
          isMultiview,
        });
        closeYouTubeMenu();
      },
      true
    );

    item.addEventListener("mouseenter", () => {
      item.classList.add("iron-selected");
      item.setAttribute("focused", "");
      item.style.backgroundColor =
        "var(--yt-spec-10-percent-layer, rgba(255, 255, 255, 0.1))";
    });

    item.addEventListener("mouseleave", () => {
      item.classList.remove("iron-selected");
      item.removeAttribute("focused");
      item.style.removeProperty("background-color");
    });

    return item;
  }

  // --- Menu Injection ---
  function injectMenuItems() {
    if (!isEnabled || !activeVideoUrl) return;

    const popup = document.querySelector(
      "ytd-popup-container ytd-menu-popup-renderer, ytd-popup-container tp-yt-iron-dropdown"
    );
    const listbox = popup?.querySelector(
      "tp-yt-paper-listbox, yt-list-view-model"
    );
    if (!listbox) return;

    const menuItems = Array.from(
      listbox.querySelectorAll<HTMLElement>(
        `ytd-menu-service-item-renderer:not(.${MENU_ITEM_CLASS}), yt-list-item-view-model:not(.${MENU_ITEM_CLASS})`
      )
    );
    const templateItem = menuItems[0];
    if (!templateItem) return;

    const shareItem = menuItems.find((el) => {
      const pathData = el.querySelector("svg path")?.getAttribute("d") ?? "";
      return SHARE_SVG_PREFIXES.some((prefix) => pathData.startsWith(prefix));
    });

    const existingItems = listbox.querySelectorAll<HTMLElement>(
      `.${MENU_ITEM_CLASS}`
    );
    const hasShare = Boolean(shareItem && shareItem.parentElement === listbox);

    // Exit early if both items are already in their final target position (prevents observer loops)
    if (existingItems.length === 2) {
      const inPosition = hasShare
        ? shareItem!.nextElementSibling === existingItems[0]
        : listbox.lastElementChild === existingItems[1];
      if (inPosition) {
        existingItems.forEach((el, i) => fillMenuItem(el, i === 1));
        return;
      }
    }

    // Clear any temporary/misplaced items and insert cleanly in the right spot
    existingItems.forEach((el) => el.remove());

    const holodexItem = createMenuItem(templateItem, false);
    const multiviewItem = createMenuItem(templateItem, true);

    if (hasShare) {
      shareItem!.after(holodexItem, multiviewItem);
    } else {
      listbox.append(holodexItem, multiviewItem);
    }

    fillMenuItem(holodexItem, false);
    fillMenuItem(multiviewItem, true);
  }

  // --- Popup Observer ---
  const popupObserver = new MutationObserver(() => {
    if (!isEnabled || !activeVideoUrl) return;
    injectMenuItems();
  });

  function startPopupObserver() {
    const popupContainer = document.querySelector("ytd-popup-container");
    if (popupContainer) {
      popupObserver.observe(popupContainer, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["aria-hidden", "style"],
      });
    } else {
      requestAnimationFrame(startPopupObserver);
    }
  }

  // --- Initialization & Event Listeners ---
  startPopupObserver();

  document.addEventListener(
    "click",
    (evt) => {
      if (!isEnabled) return;
      const target = evt.target as Element | null;
      if (!target) return;

      // Ignore clicks on our own injected Holodex/Multiview rows
      if (target.closest(`.${MENU_ITEM_CLASS}`)) return;

      // Check if the user clicked a button inside any video or Shorts card
      const button = target.closest('button, [role="button"]');
      const card = button?.closest(videoCardSelectors);

      if (!card) {
        // Clicked outside a video card (or a non-video menu) — clear stale URL & items
        activeVideoUrl = "";
        document
          .querySelectorAll(`.${MENU_ITEM_CLASS}`)
          .forEach((el) => el.remove());
        return;
      }

      const link = card.querySelector<HTMLAnchorElement>(
        'a[href*="/watch?v="], a[href*="/shorts/"]'
      );
      activeVideoUrl = link?.href ?? "";
    },
    true
  );

  Options.onChange("holodexInYoutubeMenu", (newValue) => {
    isEnabled = newValue;
    if (!newValue) {
      document
        .querySelectorAll(`.${MENU_ITEM_CLASS}`)
        .forEach((el) => el.remove());
    }
  });
})();
