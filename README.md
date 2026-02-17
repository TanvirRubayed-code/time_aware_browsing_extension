# ⏱️ Time-Aware Browsing

A Chrome extension that tracks and limits your daily browsing time per domain — helping you stay intentional about how you spend time online.

---

## Table of Contents

1. [Features](#features)
2. [How It Works](#how-it-works)
3. [File Structure](#file-structure)
4. [Installation](#installation)
5. [Using the Extension](#using-the-extension)
6. [Draggable Timer](#draggable-timer)
7. [Disabling Sites](#disabling-sites)
8. [Dashboard](#dashboard)
9. [Publishing & Sharing](#publishing--sharing)
10. [Troubleshooting](#troubleshooting)
11. [Privacy](#privacy)
12. [Version History](#version-history)

---

## Features

| Feature | Description |
|---|---|
| Per-domain tracking | Tracks time separately for each website |
| Activity-based | Only counts time when you're actively using the page |
| Default 30-min limit | Every domain gets 30 minutes before a limit prompt appears |
| Compact floating timer | Shows `HH:MM / HH:MM` in the top-right corner of every page |
| Draggable timer | Click and drag the timer anywhere on the page |
| 10-minute warning | Toast notification when you have 10 minutes left |
| Time-up actions | Choose to close all tabs or add more time when limit is reached |
| Disable per domain | Exclude specific sites from all tracking and alerts |
| 24-hour dashboard | Bar chart of time spent across all tracked domains |
| Daily reset | All timers and any extra time reset to 30 min default at midnight |
| Local storage only | All data stays on your device — nothing is sent anywhere |

---

## How It Works

### Activity Detection
Time is counted in 1-minute windows. The extension checks for any mouse movement, mouse clicks, keyboard input, or scrolling within each minute. If activity is detected → that minute counts. If you're idle for a full minute → the timer pauses. This means watching a video with no interaction does not count toward your time.

### Timer Display
A small floating pill appears in the **top-right corner** of every page showing:
```
00:25 / 00:30
```
The left number is time used today. The right number is your daily limit for that domain. The display updates every minute.

**Colour states:**
- 🟣 **Blue/purple** — Normal, plenty of time remaining
- 🔴 **Pink pulsing** — Warning, 10 minutes or fewer left
- 🔴 **Solid red** — Time limit reached

### Default Behaviour
Every domain starts with a **30-minute default limit per day**. After 30 minutes of active use, a popup appears asking whether you want to add more time for today or close all tabs. Any extra time you add applies to **today only** — at midnight everything resets back to 30 minutes regardless. There are no saved custom limits.

### When Time Runs Out
A modal appears with two options:
- **Close All Tabs** — closes every tab from that domain immediately
- **Add More Time** — enter a new total in minutes (e.g. 60) to extend today's allowance only

If you close all tabs and then try to navigate back to the same domain the same day, a full-screen blocked page appears explaining your limit was reached, with the option to add more time.

---

## File Structure

```
time-aware-browsing/
├── manifest.json       # Extension configuration and permissions
├── background.js       # Service worker — timers, alarms, storage, messaging
├── content.js          # Injected into every page — timer bar, activity tracking, popups
├── content.css         # Styles for the timer bar, toasts, and modals
├── popup.html          # Dashboard popup HTML
├── popup.js            # Dashboard logic — charts, disabled domains
├── popup.css           # Dashboard styles
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Installation

### Personal Use (No Store Required)

**Step 1 — Download**
Download the extension files and keep them together in a folder called `time-aware-browsing`.

**Step 2 — Open Chrome Extensions**
Type `chrome://extensions/` in your address bar and press Enter.

**Step 3 — Enable Developer Mode**
Toggle the **Developer mode** switch in the top-right corner of the extensions page. When it turns blue, three new buttons appear at the top left.

**Step 4 — Load the Extension**
Click **Load unpacked**, then navigate to and select your `time-aware-browsing` folder. Click **Select Folder**.

**Step 5 — Done**
The ⏱️ icon appears in your Chrome toolbar. Visit any website and the timer bar will appear in the top-right corner.

> **Tip:** If the icon isn't visible in the toolbar, click the puzzle piece icon 🧩 and pin Time-Aware Browsing.

### Updating After Changes
If you replace any files inside the folder, go to `chrome://extensions/` and click the **reload icon (↻)** on the extension card. Then refresh any open tabs.

---

## Using the Extension

### Setting Time Limits

Each domain gets **30 minutes of active use per day by default**. When that runs out:

1. A popup appears — choose to **add more time** or **close all tabs**
2. If you add time, enter a new total in minutes for today (e.g. 60 means 60 minutes total)
3. That extension applies **today only** — tomorrow the limit resets to 30 minutes again
4. There are no permanent or saved custom limits

### Extending Time
When your limit is reached, the popup gives you two choices:
- **Close All Tabs** — immediately closes every tab from that domain
- **Add More Time** — type the total number of minutes you want for today and confirm

### Re-visiting After Blocking
If you closed all tabs and then navigate to the same domain again the same day, a blocked page appears. You can either go back or add more time to unlock it.

### Reading the Timer
```
Hover over the timer → tooltip shows the domain name
Blue/purple         → normal usage
Pink + pulsing      → 10 minutes or less remaining (toast also appears)
Red                 → limit reached
```

---

## Draggable Timer

The timer widget is fully draggable. You can reposition it anywhere on the page.

**How to drag:**
1. Hover over the timer — the cursor changes to a grab hand (👋)
2. Click and hold — cursor changes to grabbing (✊)
3. Drag to any position on the page
4. Release to place it

**Notes:**
- The timer position resets to the top-right on every page load
- The timer floats above page content and does not affect page layout
- It works on all websites independently

---

## Disabling Sites

You can exclude any domain from all tracking, timers, and alerts. Disabled sites are completely ignored by the extension.

### What "disabled" means for a site
- ❌ No timer shown
- ❌ No time counted
- ❌ No warnings or popups
- ❌ No blocking — browse freely

### How to disable a site

1. **Navigate to the website** you want to exclude (e.g. github.com)
2. **Click the ⏱️ extension icon** in the toolbar
3. **Click the "Disabled Sites" tab**
4. The current domain is shown at the top — click the **+ button** next to it
5. The domain is instantly added to the list and the timer disappears from that page

```
┌─────────────────────────────────────────┐
│ CURRENT DOMAIN                          │
│ github.com                           [+]│  ← click +
├─────────────────────────────────────────┤
│ coursera.org         [Enable]  [×]      │
│ stackoverflow.com    [Enable]  [×]      │
└─────────────────────────────────────────┘
```

A toast message confirms: **"github.com added to disabled list"**

The + button grays out and shows a checkmark ✓ once the domain is disabled.

### How to re-enable a site

In the Disabled Sites tab, find the domain and click **Enable**. The timer reappears on any open tabs from that domain immediately.

### How to remove a site from the list

Click the **×** button next to the domain. This removes it from the list and re-enables tracking.

### Good candidates for disabling
- Work tools: `github.com`, `gitlab.com`, `notion.so`, `figma.com`
- Documentation: `developer.mozilla.org`, `docs.python.org`
- Essential services: `gmail.com`, `calendar.google.com`
- Educational platforms: `coursera.org`, `khanacademy.org`

---

## Dashboard

Click the **⏱️ extension icon** to open the dashboard popup.

### Dashboard Tab
Shows your browsing activity for the current day:
- **Total Time** — combined minutes across all tracked domains
- **Sites Tracked** — number of domains with recorded activity
- **Usage Chart** — horizontal bar chart, sorted by time spent, showing each domain and how long you spent there

Disabled domains are excluded from all stats.

### Reset All Timers
At the bottom of the Dashboard tab is a **Reset All Timers** button. To prevent accidental resets it requires two clicks:
1. First click — button turns red and reads "Tap Again to Confirm"
2. Second click within 3 seconds — all daily usage data is cleared

### Disabled Sites Tab
Lists all domains where the extension is currently disabled. See the [Disabling Sites](#disabling-sites) section above.

---


## Privacy

- ✅ All data is stored **locally** using `chrome.storage.local`
- ✅ No data is ever sent to any server
- ✅ No analytics, no tracking of specific URLs — only domain names
- ✅ No account required
- ✅ Uninstalling the extension removes all stored data

---

## Version History

### v1.0.9 — Extension Context Error Fix
- Fixed `"Extension context invalidated"` error that appeared in the console after reloading the extension while a page was open
- Added `chrome.runtime?.id` pre-check in all `sendMessage` calls
- Activity listeners now self-remove when the context is invalidated, preventing repeated errors and memory leaks

### v1.0.8 — Timer Restore Fix
- Fixed: timer was not reappearing immediately after re-enabling a disabled domain
- Replaced unreliable URL-glob tab query with full tab scan filtered by hostname
- `enableTracking` now directly creates the timer bar without re-checking storage, eliminating a race condition
- All tab notifications are now awaited before updating the UI

### v1.0.7 — List Instant Update Fix
- Fixed: disabled list was not updating immediately after clicking +
- Replaced all browser `alert()` / `confirm()` dialogs with a floating toast system
- Toast appears at the bottom of the popup for all add / enable / remove actions
- Both tabs are now fully rendered on popup open so no state is lost between tab switches

### v1.0.6 — Popup Display Fix
- Fixed hidden browser dialogs appearing outside the visible popup area
- Removed all `confirm()` dialogs — remove is now single-click with inline feedback
- Reset All Timers now requires a double-click within 3 seconds to confirm

### v1.0.5 — Inline Feedback
- Replaced browser dialogs with inline messages inside the popup
- Compact × button for removing domains (no confirmation required)
- Popup max height increased to accommodate content

### v1.0.4 — One-Click Disable
- Removed manual text input for disabling domains
- Current domain is auto-detected and shown at the top of the Disabled Sites tab
- Single + button click disables the current domain instantly
- Disabled domains sorted alphabetically in the list

### v1.0.3 — Disable Per Domain
- New "Disabled Sites" tab in the popup
- Exclude any domain from all tracking, timers, and alerts
- Enable / Remove controls per domain
- Dashboard stats now exclude disabled domains

### v1.0.2 — Compact Draggable Timer
- Timer is now a small floating widget in the top-right corner
- Shows only `HH:MM / HH:MM` — no domain name in the bar
- Fully draggable — click and hold to reposition
- Hover for tooltip showing domain name
- Removed full-width bar and body padding

### v1.0.1 — Bug Fixes
- Fixed service worker registration error (status code 15)
- Removed `chrome.webNavigation.onBeforeNavigate` which caused an undefined error
- Improved content script initialisation with DOM-ready detection
- Added `chrome.runtime.lastError` checks throughout

### v1.0.0 — Initial Release
- Per-domain time tracking with activity detection
- 30-minute default limit per domain
- 10-minute warning toast
- Time limit popup with close / add-time options
- Blocked page when revisiting an exceeded domain
- 24-hour usage dashboard
- Midnight daily reset
