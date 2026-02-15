// PhishGuard Risk Engine
// Extracted from the PhishGuard web app — pure JS, no dependencies

(function () {
  "use strict";

  const KNOWN_RISKY_TLDS = new Set([
    ".tk", ".ml", ".ga", ".cf", ".gq", ".xyz", ".top", ".click",
    ".link", ".online", ".site", ".club", ".icu", ".work", ".buzz",
    ".loan", ".bid", ".win", ".men", ".stream", ".download", ".gdn"
  ]);

  const TRUSTED_BRANDS = {
    "apple": ["apple.com", "icloud.com"],
    "google": ["google.com", "gmail.com", "googlemail.com", "youtube.com"],
    "microsoft": ["microsoft.com", "live.com", "outlook.com", "hotmail.com", "office.com", "azure.com"],
    "amazon": ["amazon.com", "aws.amazon.com", "amazon.co.uk"],
    "paypal": ["paypal.com", "paypal.me"],
    "facebook": ["facebook.com", "fb.com", "instagram.com", "whatsapp.com"],
    "netflix": ["netflix.com"],
    "bank": ["chase.com", "bankofamerica.com", "wellsfargo.com", "citibank.com"],
    "ebay": ["ebay.com"],
    "twitter": ["twitter.com", "x.com"],
    "linkedin": ["linkedin.com"],
    "dropbox": ["dropbox.com"],
    "github": ["github.com"],
  };

  const LEVEL_CONFIG = {
    critical: { color: "#ff3b5c", bg: "rgba(255,59,92,0.1)", label: "CRITICAL", icon: "\u26D4" },
    high:     { color: "#ff8c42", bg: "rgba(255,140,66,0.1)", label: "HIGH",     icon: "\uD83D\uDD34" },
    medium:   { color: "#ffd166", bg: "rgba(255,209,102,0.1)", label: "MEDIUM",  icon: "\uD83D\uDFE1" },
    low:      { color: "#06d6a0", bg: "rgba(6,214,160,0.1)",   label: "LOW",     icon: "\uD83D\uDFE2" },
    safe:     { color: "#06d6a0", bg: "rgba(6,214,160,0.05)",  label: "SAFE",    icon: "\u2705" },
  };

  function extractDomain(url) {
    try {
      const u = new URL(url.startsWith("http") ? url : "https://" + url);
      return u.hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return null;
    }
  }

  function extractTLD(domain) {
    if (!domain) return "";
    const parts = domain.split(".");
    return parts.length >= 2 ? "." + parts[parts.length - 1] : "";
  }

  function analyzeLink(displayText, url) {
    const risks = [];
    const urlDomain = extractDomain(url);
    if (!urlDomain) return { risks: [{ level: "high", msg: "Could not parse URL" }], score: 80, domain: null };

    const tld = extractTLD(urlDomain);
    const displayLower = (displayText || "").toLowerCase().trim();
    const urlLower = url.toLowerCase();

    // 1. Display text looks like a URL but points elsewhere
    const displayLooksLikeUrl = /^https?:\/\//i.test(displayText) || /\.(com|org|net|io|gov|edu|co|uk)/i.test(displayText);
    if (displayLooksLikeUrl) {
      const displayDomain = extractDomain(displayText);
      if (displayDomain && urlDomain && displayDomain !== urlDomain) {
        risks.push({
          level: "critical",
          msg: "Link text shows \"" + displayDomain + "\" but actually goes to \"" + urlDomain + "\"",
          type: "mismatch"
        });
      }
    }

    // 2. Display text mentions a brand but URL doesn't match
    for (const [brand, trustedDomains] of Object.entries(TRUSTED_BRANDS)) {
      if (displayLower.includes(brand)) {
        const isOnTrustedDomain = trustedDomains.some(function (d) {
          return urlDomain === d || urlDomain.endsWith("." + d);
        });
        if (!isOnTrustedDomain) {
          risks.push({
            level: "critical",
            msg: "Text mentions \"" + brand + "\" but link goes to untrusted domain \"" + urlDomain + "\"",
            type: "brand_impersonation"
          });
        }
      }
    }

    // 3. Risky TLD
    if (KNOWN_RISKY_TLDS.has(tld)) {
      risks.push({
        level: "high",
        msg: "Domain uses high-risk TLD \"" + tld + "\" commonly used in phishing",
        type: "risky_tld"
      });
    }

    // 4. URL contains another domain in path (redirect trick)
    var redirectPattern = /\/(https?:\/\/|[a-z0-9-]+\.(com|net|org|io))/i;
    if (redirectPattern.test(urlLower)) {
      risks.push({
        level: "high",
        msg: "URL may be a redirect \u2014 contains another domain in the path",
        type: "redirect"
      });
    }

    // 5. Excessive subdomains (legit-looking prefix trick)
    var subdomainCount = urlDomain.split(".").length - 2;
    if (subdomainCount >= 2) {
      risks.push({
        level: "medium",
        msg: "Unusual subdomain depth (" + subdomainCount + " levels) \u2014 may spoof a trusted brand",
        type: "subdomain"
      });
    }

    // 6. Deceptive keywords in URL
    var deceptiveKeywords = ["login", "signin", "verify", "update", "confirm", "secure", "account", "bank", "password", "credential"];
    var foundKeyword = deceptiveKeywords.find(function (kw) { return urlLower.includes(kw); });
    if (foundKeyword && risks.length > 0) {
      risks.push({
        level: "medium",
        msg: "URL contains sensitive keyword \"" + foundKeyword + "\" \u2014 common in credential phishing",
        type: "keyword"
      });
    }

    // 7. IP address instead of domain
    if (/^\d{1,3}(\.\d{1,3}){3}/.test(urlDomain)) {
      risks.push({
        level: "critical",
        msg: "URL points to a raw IP address instead of a domain name",
        type: "ip_address"
      });
    }

    var score = risks.reduce(function (acc, r) {
      if (r.level === "critical") return acc + 40;
      if (r.level === "high") return acc + 25;
      if (r.level === "medium") return acc + 15;
      return acc + 5;
    }, 0);

    return { risks: risks, score: Math.min(score, 100), domain: urlDomain };
  }

  function riskLevel(score) {
    if (score >= 40) return "critical";
    if (score >= 25) return "high";
    if (score >= 15) return "medium";
    if (score > 0) return "low";
    return "safe";
  }

  // Expose on window for content script access
  window.PhishGuard = {
    analyzeLink: analyzeLink,
    riskLevel: riskLevel,
    extractDomain: extractDomain,
    LEVEL_CONFIG: LEVEL_CONFIG,
    KNOWN_RISKY_TLDS: KNOWN_RISKY_TLDS,
    TRUSTED_BRANDS: TRUSTED_BRANDS,
  };
})();
