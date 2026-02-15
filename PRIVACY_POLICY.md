# Privacy Policy — PhishGuard

**Last updated: February 15, 2026**

## Overview

PhishGuard is a browser extension that analyzes links on web pages to detect potential phishing threats. This privacy policy explains how PhishGuard handles your data.

## Data Collection

**PhishGuard does not collect, store, transmit, or share any personal data.**

Specifically:

- **No browsing history** is collected or stored
- **No URLs** are sent to external servers
- **No personal information** is gathered
- **No analytics or tracking** of any kind
- **No cookies** are set by the extension
- **No user accounts** are required

## How PhishGuard Works

All link analysis is performed **entirely on your device** using a local heuristic engine built into the extension. When you hover over a link, PhishGuard examines the link's URL and display text using pattern matching to assess risk. This analysis happens in your browser's memory and is never transmitted anywhere.

Analyzed link data is cached temporarily in your browser's memory for performance. This cache is cleared when you close or navigate away from a tab.

## Data Storage

PhishGuard stores only your extension preferences (such as the enable/disable toggle) using Chrome's built-in `chrome.storage.sync` API. This data contains no personal information and is limited to:

- Whether the extension is enabled or disabled

## Permissions

PhishGuard requests the following browser permissions:

- **"Access your data on all websites"** (`<all_urls>`) — Required to run the link analysis content script on web pages you visit. PhishGuard reads link elements on the page to analyze them. No page content is collected or transmitted.
- **"Storage"** — Used to save your extension preferences locally.
- **"Active Tab"** — Used to display link analysis results for the currently active tab.

## Third-Party Services

PhishGuard does not use any third-party services, APIs, or servers. The extension operates fully offline after installation.

## Children's Privacy

PhishGuard does not knowingly collect any data from anyone, including children under 13.

## Changes to This Policy

If this privacy policy is updated, the changes will be reflected in the "Last updated" date above. Significant changes will be communicated through the extension's update notes on the Chrome Web Store.

## Contact

If you have questions about this privacy policy, please open an issue on our GitHub repository or contact us at:

**[Your email address here]**
