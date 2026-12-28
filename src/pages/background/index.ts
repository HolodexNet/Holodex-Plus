import { Options, openHolodexUrl } from "@utils";
import {
  action,
  contextMenus,
  DeclarativeNetRequest,
  declarativeNetRequest,
  runtime,
  type Runtime,
} from "webextension-polyfill";

console.log("[Holodex+] background script loaded");

// --- Context Menu Management ---
async function syncContextMenus(enabled: boolean) {
  // Always clear existing items first to avoid duplicate ID errors on re-enable
  await contextMenus.removeAll();
  if (!enabled) return;

  const ytVideoPages = [
    "https://*.youtube.com/feed/*",
    "https://*.youtube.com/watch?*",
    "https://*.youtube.com/shorts/*",
  ];

  const ytChannelPages = [
    "https://*.youtube.com/channel*",
    "https://*.youtube.com/@*",
  ];

  contextMenus.create({
    id: "openLinkHolodex",
    title: "Open in Holodex",
    contexts: ["link"],
    targetUrlPatterns: [...ytVideoPages, ...ytChannelPages],
  });

  contextMenus.create({
    id: "openLinkMultiview",
    title: "Open in &Multiview",
    contexts: ["link"],
    targetUrlPatterns: ytVideoPages,
  });

  contextMenus.create({
    id: "openPageHolodex",
    title: "Open in Holodex",
    contexts: ["page"],
    documentUrlPatterns: [...ytVideoPages, ...ytChannelPages],
  });

  contextMenus.create({
    id: "openPageMultiview",
    title: "Open in &Multiview",
    contexts: ["page"],
    documentUrlPatterns: ytVideoPages,
  });
}

// --- Initialization & Option Listeners ---
runtime.onInstalled.addListener(async () => {
  // Define the rule to remove the "X-Frame-Options" header
  const rules = [
    {
      id: 1, // Unique rule ID
      priority: 1,
      action: {
        type: "modifyHeaders",
        responseHeaders: [
          {
            header: "X-Frame-Options",
            operation: "remove",
          },
        ],
      },
      condition: {
        initiatorDomains: ["youtube.com"],
        resourceTypes: ["sub_frame", "main_frame"],
      },
    },
    {
      id: 2, // Unique ID for this rule
      priority: 1, // Priority for applying the rule
      action: {
        type: "modifyHeaders",
        requestHeaders: [
          {
            header: "Origin",
            operation: "set",
            value: "https://www.youtube.com",
          },
        ],
      },
      condition: {
        urlFilter: "https://www.youtube.com/youtubei/v1/like/*",
        resourceTypes: ["xmlhttprequest"],
      },
    },
  ] satisfies DeclarativeNetRequest.Rule[];

  // Clear existing rules and add the new rule
  void declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1, 2],
    addRules: rules,
  });

  const isContextMenuEnabled = await Options.get("holodexInContextMenu");
  await syncContextMenus(isContextMenuEnabled);
});

runtime.onStartup.addListener(async () => {
  const isContextMenuEnabled = await Options.get("holodexInContextMenu");
  await syncContextMenus(isContextMenuEnabled);
});

// React immediately when the user toggles the checkbox in Options
Options.onChange("holodexInContextMenu", (newValue) => {
  void syncContextMenus(Boolean(newValue));
});

// --- Action, Context Menu & Message Handlers ---
contextMenus.onClicked.addListener(async (info, tab) => {
  const linkUrl = info.linkUrl || tab?.url;
  if (!linkUrl) return;

  const menuItem = String(info.menuItemId);
  const isMultiview = menuItem.includes("Multiview");

  await openHolodexUrl(linkUrl, tab, isMultiview);
});

action.onClicked.addListener(async (tab) => {
  if (!tab.id || !tab.url) return;
  await openHolodexUrl(tab.url, tab);
});

interface OpenHolodexMessage {
  greeting: "openHolodex";
  pageUrl: string;
  isMultiview?: boolean;
}

function isOpenHolodexMessage(msg: unknown): msg is OpenHolodexMessage {
  return (
    typeof msg === "object" &&
    msg !== null &&
    "greeting" in msg &&
    msg.greeting === "openHolodex" &&
    "pageUrl" in msg &&
    typeof msg.pageUrl === "string"
  );
}

runtime.onMessage.addListener(
  (request: unknown, sender: Runtime.MessageSender) => {
    if (isOpenHolodexMessage(request) && sender.tab) {
      return openHolodexUrl(
        request.pageUrl,
        sender.tab,
        Boolean(request.isMultiview)
      );
    }
    return undefined;
  }
);
