# 💧 HydroTrack — Daily Water Intake Tracker

A simple, responsive web app to help you track your daily water intake, visualise your progress, and stay hydrated — all without any frameworks or external dependencies.

---

## Features

| Feature | Details |
|---|---|
| **Water logging** | Log water in three sizes: Small (150 ml), Medium (250 ml), Large (500 ml) |
| **Undo** | Remove the last logged entry if you make a mistake |
| **Custom daily goal** | Set your own goal (1–30 glasses). Default is 8 glasses (2 L) |
| **Progress bar** | Animated bar updates in real time; turns green when the goal is reached |
| **Congratulatory banner** | A random motivational quote appears when you hit your goal |
| **Daily reset** | Count resets automatically at midnight. Manual reset button also available |
| **Reminder notifications** | Uses the browser Notification API to remind you every 2 hours if you forget |
| **Weekly history** | Mini bar chart showing the last 7 days of intake |
| **Persistent state** | All data stored in `localStorage` — survives page refreshes and browser restarts |
| **Keyboard shortcut** | Press **W** anywhere on the page to quickly log water |

---

## How to Run

No build step or server required. Just open the file directly in a browser:

```
double-click index.html
```

Or serve it with any static file server, for example:

```bash
# Python 3
python -m http.server 8080

# Node.js (npx)
npx serve .
```

Then open `http://localhost:8080` in your browser.

---

## File Structure

```
water-tracker/
├── index.html   — App markup (semantic HTML5, accessible)
├── style.css    — All styles (CSS custom properties, mobile-first)
├── app.js       — All logic (vanilla JS, no dependencies)
└── README.md    — This file
```

---

## Usage

1. **Log water** — Click **Log 250 ml** (or choose a different size first) each time you drink a glass.
2. **Undo** — Clicked by mistake? Hit **↩ Undo Last** to remove the most recent entry.
3. **Set your goal** — Click the ⚙ gear icon in the header, adjust the number, then **Save Settings**.
4. **Enable reminders** — Toggle on *Hydration Reminders*. Your browser will ask for notification permission. Once granted, you'll receive a nudge if you haven't logged water for 2 hours.
5. **Reset the day** — Use **🔄 Reset Day** to clear today's count and start over.

---

## Known Limitations

- **Notifications require the tab to be open.** Browser notifications via `Notification API` only work while the page is active in the browser. Background reminders when the tab is closed require a Service Worker (PWA), which is not implemented in this version.
- **Midnight reset is polling-based.** The app checks for a day change every 60 seconds, so the reset may happen up to one minute after midnight.
- **No cloud sync.** Data lives only in the current browser's `localStorage`. It will not sync across devices or browsers.
- **localStorage limits.** `localStorage` has a ~5 MB limit per origin, but the data stored here is tiny (< 1 KB), so this is not a concern in practice.

---

## Browser Support

Works in all modern browsers (Chrome, Firefox, Edge, Safari).
Internet Explorer is not supported.

---

## Stretch Goals (Not Yet Implemented)

- PWA / installable app with offline support and background notifications via Service Worker
- Deploy to GitHub Pages
- Weekly summary export (CSV)
