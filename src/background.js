// PhishGuard Background Service Worker
// Tracks per-tab link analysis results, manages badge, serves popup data

"use strict";

// ── Per-tab data store ───────────────────────────────────────────────────────
var tabData = new Map(); // tabId -> { links: Map<url, data>, stats }

function getTabEntry(tabId) {
  if (!tabData.has(tabId)) {
    tabData.set(tabId, {
      links: new Map(),
      stats: { total: 0, critical: 0, high: 0, medium: 0, low: 0, safe: 0 }
    });
  }
  return tabData.get(tabId);
}

function riskLevel(score) {
  if (score >= 40) return "critical";
  if (score >= 25) return "high";
  if (score >= 15) return "medium";
  if (score > 0) return "low";
  return "safe";
}

// ── Badge colors ─────────────────────────────────────────────────────────────
var BADGE_COLORS = {
  critical: "#ff3b5c",
  high: "#ff8c42",
  medium: "#ffd166",
  low: "#06d6a0",
  safe: "#06d6a0",
  none: "#888888"
};

function updateBadge(tabId) {
  var entry = tabData.get(tabId);
  if (!entry) {
    chrome.action.setBadgeText({ text: "", tabId: tabId });
    return;
  }

  var stats = entry.stats;
  var riskyCount = stats.critical + stats.high + stats.medium;

  if (riskyCount === 0) {
    chrome.action.setBadgeText({ text: "", tabId: tabId });
    return;
  }

  // Show count of risky links
  chrome.action.setBadgeText({
    text: riskyCount > 99 ? "99+" : String(riskyCount),
    tabId: tabId
  });

  // Color = worst level found
  var worstLevel = "safe";
  if (stats.critical > 0) worstLevel = "critical";
  else if (stats.high > 0) worstLevel = "high";
  else if (stats.medium > 0) worstLevel = "medium";

  chrome.action.setBadgeBackgroundColor({
    color: BADGE_COLORS[worstLevel],
    tabId: tabId
  });
}

// ── Message handling ─────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (msg.type === "LINK_ANALYZED" && sender.tab) {
    var tabId = sender.tab.id;
    var entry = getTabEntry(tabId);
    var data = msg.data;

    // Only count each URL once
    if (!entry.links.has(data.url)) {
      entry.links.set(data.url, data);
      entry.stats.total++;
      var level = data.level || riskLevel(data.score);
      if (entry.stats[level] !== undefined) {
        entry.stats[level]++;
      }
      updateBadge(tabId);
    }
    return;
  }

  if (msg.type === "GET_TAB_DATA") {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs[0]) {
        sendResponse({ links: [], stats: { total: 0, critical: 0, high: 0, medium: 0, low: 0, safe: 0 } });
        return;
      }
      var entry = tabData.get(tabs[0].id);
      if (!entry) {
        sendResponse({ links: [], stats: { total: 0, critical: 0, high: 0, medium: 0, low: 0, safe: 0 } });
        return;
      }
      // Convert links Map to sorted array
      var linksArray = Array.from(entry.links.values()).sort(function (a, b) {
        return b.score - a.score;
      });
      sendResponse({ links: linksArray, stats: entry.stats });
    });
    return true; // async response
  }

  if (msg.type === "GET_SETTINGS") {
    chrome.storage.sync.get({ enabled: true }, function (s) {
      sendResponse(s);
    });
    return true;
  }

  if (msg.type === "SET_SETTINGS") {
    chrome.storage.sync.set(msg.settings);
    return;
  }
});

// ── Tab lifecycle cleanup ────────────────────────────────────────────────────
chrome.tabs.onRemoved.addListener(function (tabId) {
  tabData.delete(tabId);
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo) {
  // Clear data on navigation
  if (changeInfo.status === "loading") {
    tabData.delete(tabId);
    chrome.action.setBadgeText({ text: "", tabId: tabId });
  }
});
