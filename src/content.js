// PhishGuard Content Script
// Detects link hovers and shows risk score tooltips via Shadow DOM

(function () {
  "use strict";

  var PG = window.PhishGuard;
  if (!PG) {
    console.warn("[PhishGuard] Risk engine not loaded");
    return;
  }

  console.log("[PhishGuard] Content script loaded");

  // ── State ──────────────────────────────────────────────────────────────────
  var cache = new Map();
  var enabled = true;
  var debounceTimer = null;
  var currentAnchor = null;
  var tooltipContainer = null;
  var tooltipPill = null;
  var tooltipDetails = null;
  var expanded = false;
  var lastMouseX = 0;
  var lastMouseY = 0;

  // Load settings
  try {
    if (chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get({ enabled: true }, function (s) {
        enabled = s.enabled;
      });
      chrome.storage.onChanged.addListener(function (changes) {
        if (changes.enabled) enabled = changes.enabled.newValue;
      });
    }
  } catch (e) {
    // storage might not be available
  }

  // ── Tooltip Creation ───────────────────────────────────────────────────────
  function ensureTooltip() {
    if (tooltipContainer) return;

    tooltipContainer = document.createElement("div");
    tooltipContainer.id = "phishguard-root";

    // Use shadow DOM to isolate styles
    var shadow = tooltipContainer.attachShadow({ mode: "open" });

    var style = document.createElement("style");
    style.textContent = "\
      #pg-wrap { position: fixed; z-index: 2147483647; pointer-events: none; display: none; }\
      #pg-wrap.show { display: block; }\
      #pg-pill {\
        display: inline-flex; align-items: center; gap: 6px;\
        padding: 6px 12px; border-radius: 8px; color: #fff;\
        font: 700 12px -apple-system, 'Segoe UI', sans-serif;\
        box-shadow: 0 2px 16px rgba(0,0,0,0.5);\
        pointer-events: auto; cursor: pointer; white-space: nowrap;\
        border: 1px solid rgba(255,255,255,0.15);\
      }\
      #pg-pill:hover { filter: brightness(1.1); }\
      .pg-score { font: 800 15px monospace; }\
      .pg-label { font-size: 9px; letter-spacing: 1.5px; opacity: 0.9; }\
      #pg-details {\
        display: none; margin-top: 6px; background: #1a1a2e;\
        border: 1px solid rgba(255,255,255,0.12); border-radius: 8px;\
        padding: 10px 12px; max-width: 350px; pointer-events: auto;\
        box-shadow: 0 4px 24px rgba(0,0,0,0.6);\
      }\
      #pg-details.open { display: block; }\
      .pg-row { display: flex; align-items: flex-start; gap: 8px; padding: 4px 0; }\
      .pg-badge {\
        font: 700 9px monospace; letter-spacing: 0.5px;\
        padding: 2px 6px; border-radius: 3px; color: #000; flex-shrink: 0;\
      }\
      .pg-msg { color: rgba(255,255,255,0.8); font-size: 11px; font-family: -apple-system, sans-serif; }\
      .pg-domain {\
        color: rgba(255,255,255,0.4); font: 10px monospace;\
        margin-top: 8px; padding-top: 8px;\
        border-top: 1px solid rgba(255,255,255,0.08); word-break: break-all;\
      }\
    ";
    shadow.appendChild(style);

    var wrap = document.createElement("div");
    wrap.id = "pg-wrap";

    tooltipPill = document.createElement("div");
    tooltipPill.id = "pg-pill";
    wrap.appendChild(tooltipPill);

    tooltipDetails = document.createElement("div");
    tooltipDetails.id = "pg-details";
    wrap.appendChild(tooltipDetails);

    shadow.appendChild(wrap);
    document.documentElement.appendChild(tooltipContainer);

    // Click pill to expand
    tooltipPill.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      expanded = !expanded;
      if (expanded) {
        tooltipDetails.classList.add("open");
      } else {
        tooltipDetails.classList.remove("open");
      }
    });
  }

  function showTooltip(x, y, result) {
    ensureTooltip();

    var level = PG.riskLevel(result.score);
    var cfg = PG.LEVEL_CONFIG[level];
    expanded = false;

    // Update pill
    tooltipPill.style.background = cfg.color;
    tooltipPill.innerHTML = "";

    var scoreSpan = document.createElement("span");
    scoreSpan.className = "pg-score";
    scoreSpan.textContent = result.score;
    tooltipPill.appendChild(scoreSpan);

    var labelSpan = document.createElement("span");
    labelSpan.className = "pg-label";
    labelSpan.textContent = cfg.label;
    tooltipPill.appendChild(labelSpan);

    // Update details
    tooltipDetails.innerHTML = "";
    tooltipDetails.classList.remove("open");

    if (result.risks.length > 0) {
      result.risks.forEach(function (r) {
        var rc = PG.LEVEL_CONFIG[r.level] || PG.LEVEL_CONFIG.low;
        var row = document.createElement("div");
        row.className = "pg-row";

        var badge = document.createElement("span");
        badge.className = "pg-badge";
        badge.style.background = rc.color;
        badge.textContent = rc.label;
        row.appendChild(badge);

        var msg = document.createElement("span");
        msg.className = "pg-msg";
        msg.textContent = r.msg;
        row.appendChild(msg);

        tooltipDetails.appendChild(row);
      });

      if (result.domain) {
        var domainEl = document.createElement("div");
        domainEl.className = "pg-domain";
        domainEl.textContent = "\u2192 " + result.domain;
        tooltipDetails.appendChild(domainEl);
      }
    }

    // Position
    var wrap = tooltipContainer.shadowRoot.getElementById("pg-wrap");
    var pad = 14;
    var left = x + pad;
    var top = y - 50;

    if (left + 200 > window.innerWidth) left = x - 200 - pad;
    if (left < 4) left = 4;
    if (top < 4) top = y + pad;

    wrap.style.left = left + "px";
    wrap.style.top = top + "px";
    wrap.classList.add("show");
  }

  function hideTooltip() {
    if (!tooltipContainer) return;
    var wrap = tooltipContainer.shadowRoot.getElementById("pg-wrap");
    if (wrap) {
      wrap.classList.remove("show");
    }
    tooltipDetails && tooltipDetails.classList.remove("open");
    expanded = false;
  }

  // ── Analysis + Reporting ───────────────────────────────────────────────────
  function analyzeAndShow(anchor, x, y) {
    var href = anchor.href;
    if (!href) return;

    var text = (anchor.textContent || "").trim();

    // Skip non-http links
    if (!/^https?:\/\//i.test(href)) return;

    var result;
    if (cache.has(href)) {
      result = cache.get(href);
    } else {
      result = PG.analyzeLink(text, href);
      cache.set(href, result);

      // Report to background
      try {
        chrome.runtime.sendMessage({
          type: "LINK_ANALYZED",
          data: {
            url: href,
            displayText: text.substring(0, 100),
            score: result.score,
            domain: result.domain,
            riskCount: result.risks.length,
            level: PG.riskLevel(result.score),
          }
        });
      } catch (e) {
        // Extension context invalidated
      }
    }

    showTooltip(x, y, result);
  }

  // ── Hover Detection ────────────────────────────────────────────────────────
  // Track mouse position globally so we always have fresh coordinates
  document.addEventListener("mousemove", function (e) {
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }, true);

  // Use mouseover for detection — it bubbles, so we catch hovers on child elements too
  document.addEventListener("mouseover", function (e) {
    if (!enabled) return;

    var anchor = e.target.closest("a[href]");

    if (!anchor) {
      // Mouse moved to a non-link element
      if (currentAnchor && !expanded) {
        currentAnchor = null;
        clearTimeout(debounceTimer);
        hideTooltip();
      }
      return;
    }

    // Same anchor, do nothing
    if (anchor === currentAnchor) return;

    // New anchor
    currentAnchor = anchor;
    clearTimeout(debounceTimer);
    hideTooltip();

    debounceTimer = setTimeout(function () {
      if (currentAnchor === anchor) {
        analyzeAndShow(anchor, lastMouseX, lastMouseY);
      }
    }, 120);
  }, true);

  // Only hide when mouse actually leaves the anchor entirely
  // We check this by listening to mouseover on non-anchor targets
  // Also handle when mouse leaves the document
  document.addEventListener("mouseleave", function () {
    currentAnchor = null;
    clearTimeout(debounceTimer);
    hideTooltip();
  });

  // Hide on scroll
  window.addEventListener("scroll", function () {
    if (!expanded) {
      currentAnchor = null;
      clearTimeout(debounceTimer);
      hideTooltip();
    }
  }, { passive: true });

  // Hide on Escape
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      currentAnchor = null;
      clearTimeout(debounceTimer);
      hideTooltip();
    }
  });

})();
