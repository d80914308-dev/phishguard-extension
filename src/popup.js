// PhishGuard Popup Script

(function () {
  "use strict";

  var LEVEL_COLORS = {
    critical: "#ff3b5c",
    high: "#ff8c42",
    medium: "#ffd166",
    low: "#06d6a0",
    safe: "#06d6a0"
  };

  var LEVEL_LABELS = {
    critical: "CRITICAL",
    high: "HIGH",
    medium: "MEDIUM",
    low: "LOW",
    safe: "SAFE"
  };

  function riskLevel(score) {
    if (score >= 40) return "critical";
    if (score >= 25) return "high";
    if (score >= 15) return "medium";
    if (score > 0) return "low";
    return "safe";
  }

  // ── Load settings ──────────────────────────────────────────────────────────
  var toggle = document.getElementById("enableToggle");

  chrome.storage.sync.get({ enabled: true }, function (s) {
    toggle.checked = s.enabled;
  });

  toggle.addEventListener("change", function () {
    chrome.storage.sync.set({ enabled: toggle.checked });
  });

  // ── Load tab data ──────────────────────────────────────────────────────────
  chrome.runtime.sendMessage({ type: "GET_TAB_DATA" }, function (response) {
    if (!response) return;

    var stats = response.stats;
    var links = response.links;

    document.getElementById("statTotal").textContent = stats.total;
    document.getElementById("statCritical").textContent = stats.critical;
    document.getElementById("statHigh").textContent = stats.high;
    document.getElementById("statMedium").textContent = stats.medium;

    var listEl = document.getElementById("linksList");

    // Filter to only risky links (score > 0)
    var riskyLinks = links.filter(function (l) { return l.score > 0; });

    if (riskyLinks.length === 0) {
      if (stats.total === 0) {
        listEl.innerHTML = '<div class="empty-state">Hover over links on the page to scan them.</div>';
      } else {
        listEl.innerHTML = '<div class="empty-state">No risky links found on this page. All clear!</div>';
      }
      return;
    }

    document.getElementById("linksLabel").textContent =
      "RISKY LINKS (" + riskyLinks.length + ")";

    listEl.innerHTML = "";

    riskyLinks.forEach(function (link) {
      var level = link.level || riskLevel(link.score);
      var color = LEVEL_COLORS[level];

      var item = document.createElement("div");
      item.className = "link-item";

      // Score pill
      var pill = document.createElement("div");
      pill.className = "link-score-pill";
      pill.style.background = color;
      pill.textContent = link.score;
      item.appendChild(pill);

      // Info
      var info = document.createElement("div");
      info.className = "link-info";

      var text = document.createElement("div");
      text.className = "link-text";
      text.textContent = link.displayText || link.url;
      text.title = link.displayText || link.url;
      info.appendChild(text);

      var domain = document.createElement("div");
      domain.className = "link-domain";
      domain.textContent = "\u2192 " + (link.domain || link.url);
      domain.title = link.url;
      info.appendChild(domain);

      item.appendChild(info);

      // Level badge
      var badge = document.createElement("span");
      badge.className = "link-badge";
      badge.style.background = color;
      badge.textContent = LEVEL_LABELS[level];
      item.appendChild(badge);

      listEl.appendChild(item);
    });
  });
})();
