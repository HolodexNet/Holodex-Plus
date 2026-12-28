import { Options, findReadyTarget, loadSVGElement } from "@utils";
import { runtime } from "webextension-polyfill";
import logoRaw from "@assets/img/logo.svg?raw";
import outlineRaw from "@assets/img/outline.svg?raw";
import multiviewRaw from "@assets/img/multiview.svg?raw";

// Injects an "Open in Holodex" button into YouTube Watch and Shorts pages
(async () => {
  console.log("[Holodex+] yt-watch script loaded");

  // --- Constants, Assets & Selectors ---
  const logo = loadSVGElement(logoRaw);
  const outline = loadSVGElement(outlineRaw);
  const multiview = loadSVGElement(multiviewRaw);

  // Nudge icon horizontally to visually center inside YouTube's circular button container
  [logo, outline].forEach((element) => {
    element.style.transform = "translateX(1.2px)";
  });

  const selectors = {
    shorts: "reel-action-bar-view-model",
    watch: "#actions #top-level-buttons-computed",
    buttonID: "#holodex-button",
    tooltip: "yt-tooltip",
    tooltipID: "#holodex-tooltip",
    segmented: "segmented-like-dislike-button-view-model",
    btnSvg: "button-view-model svg",
    likeBtnSvg: "like-button-view-model svg",
    dislikeBtnSvg: "dislike-button-view-model svg",
    actionBar: () =>
      pageType === "watch" ? selectors.watch : selectors.shorts,
    holodexButton: () => `${selectors.actionBar()} ${selectors.buttonID}`,
    required: () =>
      pageType === "watch"
        ? [
            selectors.btnSvg,
            [selectors.segmented, selectors.likeBtnSvg].join(" "),
            [selectors.segmented, selectors.dislikeBtnSvg].join(" "),
          ]
        : [selectors.btnSvg],
  };

  // --- Mutable State ---
  let isEnabled = Boolean(await Options.get("holodexButtonInYoutube"));
  let pageUrl = "";
  let pageType = "";
  let rafId: number | undefined;
  let tooltipTimer: ReturnType<typeof setTimeout> | undefined;
  let isInjecting = false;

  // --- Button Interaction Handlers ---
  function holodexBtn_Click(isMultiview = false) {
    syncPageContext();
    runtime.sendMessage({ greeting: "openHolodex", pageUrl, isMultiview });
  }

  function setHolodexLogoActive(active: boolean) {
    const svg = document.querySelector("#holodex-button button svg");
    if (svg) svg.outerHTML = (active ? logo : outline).outerHTML;
  }

  function holodexBtn_MouseEnter(evt: Event, isMultiview = false) {
    clearTimeout(tooltipTimer);
    const btn = evt.currentTarget as HTMLElement;

    const ytPopover = document.getElementById("holodex-tooltip");
    if (!ytPopover) return;

    // Position custom popover centered below the button using YouTube's native tooltip classes
    const rect = btn.getBoundingClientRect();
    const leftSide = rect.x + (rect.width - 60) / 2 + window.scrollX;
    const topSide = rect.y + rect.height + 16 + window.scrollY;

    ytPopover.classList.add(
      "ytTooltipContainerDefaultTooltipContent",
      ":popover-open"
    );
    ytPopover.style.inset = `${topSide}px auto auto ${leftSide}px`;
    ytPopover.style.boxSizing = "content-box";
    ytPopover.style.display = "block";
    ytPopover.textContent = isMultiview ? "Multiview" : "Holodex";

    tooltipTimer = setTimeout(() => {
      ytPopover.classList.remove(":popover-open");
    }, 100);
  }

  function holodexBtn_MouseLeave() {
    clearTimeout(tooltipTimer);
    const ytPopover = document.getElementById("holodex-tooltip");
    if (!ytPopover) return;

    ytPopover.classList.add("ytPopoverComponentHostClosing", ":popover-open");
    tooltipTimer = setTimeout(() => {
      ytPopover.style.removeProperty("inset");
      ytPopover.style.removeProperty("box-sizing");
      ytPopover.style.removeProperty("display");
      ytPopover.textContent = "";
      ytPopover.classList.remove(
        "ytTooltipContainerDefaultTooltipContent",
        "ytPopoverComponentHostClosing",
        ":popover-open"
      );
    }, 50);
  }

  // --- DOM Builders & Renderers ---
  async function createButton(target: Element) {
    const reference = Array.from(
      target.querySelectorAll<HTMLElement>("button-view-model")
    )
      .filter((el) => el.querySelector("svg"))
      .at(-1);
    if (!reference) return;

    const [holodexNode, multiviewNode] = [
      setupBtn(reference),
      pageType === "watch" ? setupBtn(reference, true) : null,
    ];
    if (!holodexNode) return;

    const container = multiviewNode
      ? ((() => {
          const likeDislike = target.querySelector(
            "segmented-like-dislike-button-view-model"
          ) as HTMLElement;
          if (!likeDislike) return;

          const node = document.createElement(
            "segmented-holodex-button-view-model"
          );

          for (const attr of Array.from(likeDislike.attributes))
            if (attr.name !== "id") node.setAttribute(attr.name, attr.value);

          const parent = reference.parentElement;
          if (!parent) return;
          node.style.marginLeft = window.getComputedStyle(parent).marginLeft;

          const segmentedChild = likeDislike.firstChild?.cloneNode(
            true
          ) as HTMLElement;
          if (!segmentedChild) return;

          const segmentedParent = segmentedChild.querySelector(
            "like-button-view-model"
          )?.parentElement;
          if (!segmentedParent) return;
          segmentedParent.replaceChildren(holodexNode, multiviewNode);

          node.append(segmentedChild);
          return node;
        })() ?? null)
      : holodexNode;

    if (!container) return;

    container.id = "holodex-button";
    container.removeAttribute("hidden");
    container.addEventListener("mouseenter", () => setHolodexLogoActive(true));
    container.addEventListener("mouseleave", () => setHolodexLogoActive(false));

    return container;
  }

  function setupBtn(reference: HTMLElement, isMultiview = false) {
    const node = reference.cloneNode(true) as HTMLButtonElement;
    const btn = node.querySelector("button");
    if (!btn) return null;

    btn.lastChild?.remove();
    btn.setAttribute(
      "aria-label",
      isMultiview ? "Open in Multiview" : "Open in Holodex"
    );

    if (pageType === "watch") {
      btn.classList.add(
        isMultiview
          ? "ytSpecButtonShapeNextSegmentedEnd"
          : "ytSpecButtonShapeNextSegmentedStart"
      );
      btn.classList.remove("ytSpecButtonShapeNextIconButton");
    } else {
      const label = btn.nextSibling;
      if (label) label.textContent = "Holodex";
    }

    const svg = btn.querySelector("svg");
    if (svg) svg.outerHTML = (isMultiview ? multiview : outline).outerHTML;

    btn.addEventListener("click", () => holodexBtn_Click(isMultiview));
    btn.addEventListener("focus", (evt) =>
      holodexBtn_MouseEnter(evt, isMultiview)
    );
    btn.addEventListener("blur", holodexBtn_MouseLeave);
    btn.addEventListener("mouseenter", (evt) =>
      holodexBtn_MouseEnter(evt, isMultiview)
    );
    btn.addEventListener("mouseleave", holodexBtn_MouseLeave);

    return node;
  }

  const render = {
    tooltip: async (target: Element | null) => {
      if (!target) return;
      if (document.querySelectorAll(selectors.tooltipID).length === 1) return;

      console.debug("[Holodex+] (re)rendering Holodex tooltip within", target);
      const cloneTooltip = target.firstChild?.cloneNode(true) as
        HTMLElement | undefined;
      if (!cloneTooltip) return;

      cloneTooltip.id = "holodex-tooltip";
      target.appendChild(cloneTooltip);

      console.debug(
        "[Holodex+] Holodex tooltip rendered:",
        target.querySelector(selectors.tooltipID)
      );
    },

    button: async (target: Element | null) => {
      if (!target) return;
      target
        .querySelectorAll(selectors.buttonID)
        .forEach((node) => node.remove());

      console.debug("[Holodex+] (re)rendering Holodex button within", target);
      const container = await createButton(target);
      if (!container) return;

      if (pageType === "watch") {
        target.querySelector("yt-button-view-model")?.after(container);
      } else {
        target.insertBefore(container, target.firstChild);
      }

      console.debug(
        "[Holodex+] Holodex button rendered:",
        target.querySelector(selectors.buttonID)
      );
    },
  };

  // --- Injection & Lifecycle Management ---
  function syncPageContext() {
    pageUrl = window.location.href;
    if (window.location.pathname.startsWith("/shorts/")) {
      pageType = "shorts";
    } else if (window.location.pathname.startsWith("/watch")) {
      pageType = "watch";
    } else {
      pageType = "";
    }
  }

  async function checkAndInject() {
    if (!isEnabled || isInjecting) return;

    syncPageContext();
    if (pageType !== "shorts" && pageType !== "watch") return;

    const ytdApp = document.querySelector("ytd-app");
    if (!ytdApp) return;

    isInjecting = true;
    try {
      await render.tooltip(ytdApp.querySelector(selectors.tooltip));
      if (ytdApp.querySelector(selectors.holodexButton())) return;

      const target = findReadyTarget(
        ytdApp,
        selectors.actionBar(),
        selectors.required()
      );
      if (!target) return;

      await render.button(target);
    } finally {
      isInjecting = false;
    }
  }

  // Throttle DOM mutation checks to one per animation frame
  const observer = new MutationObserver(() => {
    if (!isEnabled || rafId !== undefined) return;
    rafId = requestAnimationFrame(async () => {
      rafId = undefined;
      await checkAndInject();
    });
  });

  function startObserving() {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    checkAndInject();
  }

  function cleanup() {
    clearTimeout(tooltipTimer);
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId);
      rafId = undefined;
    }
    // Disconnect before removing nodes so the observer doesn't immediately re-inject them
    observer.disconnect();
    document
      .querySelectorAll(selectors.buttonID)
      .forEach((node) => node.remove());
    document
      .querySelectorAll(selectors.tooltipID)
      .forEach((node) => node.remove());
  }

  // --- Initialization & Event Listeners ---
  document.addEventListener("yt-navigate-finish", checkAndInject);

  if (isEnabled) {
    startObserving();
  }

  Options.onChange("holodexButtonInYoutube", (newValue) => {
    isEnabled = Boolean(newValue);

    if (isEnabled) {
      startObserving();
    } else {
      cleanup();
    }
  });
})();
