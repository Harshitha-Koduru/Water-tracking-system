/**
 * HydroTrack — app.js
 * Daily Water Intake Tracker
 *
 * Features:
 *  • Log water in three sizes (150 / 250 / 500 ml)
 *  • Undo last log
 *  • Animated progress bar with goal detection
 *  • Automatic midnight reset + manual reset
 *  • Browser notification reminders every 2 hours
 *  • Weekly history bar chart (last 7 days)
 *  • Custom daily goal (saved in localStorage)
 *  • All state persisted via localStorage
 */

'use strict';

/* ============================================================
   CONSTANTS
   ============================================================ */

/** How many ml count as one "glass" in the counter display. */
const ML_PER_GLASS = 250;

/** Default daily goal (glasses). */
const DEFAULT_GOAL = 8;

/** How many past days to show in the history chart. */
const HISTORY_DAYS = 7;

/** Minimum gap between reminder notifications (milliseconds). */
const REMINDER_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2 hours

/** How often to poll for midnight cross-over and reminder checks (ms). */
const TICK_INTERVAL_MS = 60 * 1000; // every 60 seconds

/** Motivational quotes shown when the daily goal is reached. */
const MOTIVATIONAL_QUOTES = [
  'Hydration is the foundation of a healthy life!',
  'Your body thanks you — keep it up!',
  'Consistency builds champions. Well done!',
  'Water is the driving force of nature. Great job!',
  'Every drop counts. You are doing amazing!',
  'Outstanding! Your cells are celebrating!',
  'You are a hydration hero today!',
  'Keep shining — your dedication is truly inspiring!',
  'Great discipline! Your future self will thank you.',
  'Well done! Water is your superpower.',
];

/** localStorage keys — centralised to avoid typo bugs. */
const LS = {
  DATE:      'wt_date',      // YYYY-MM-DD string for the current tracking day
  ML:        'wt_ml',        // total ml logged today (integer)
  GOAL:      'wt_goal',      // daily goal in glasses (integer)
  LAST_LOG:  'wt_last_log',  // Unix timestamp of last log entry
  HISTORY:   'wt_history',   // JSON array of past-day objects
  NOTIF:     'wt_notif',     // 'true' | 'false'
  LOG_STACK: 'wt_log_stack', // JSON array used as an undo stack
};

/* ============================================================
   APPLICATION STATE
   (single source of truth; always mirrors localStorage)
   ============================================================ */

let state = {
  date:       '',            // today's date string (YYYY-MM-DD)
  ml:         0,             // ml logged so far today
  goal:       DEFAULT_GOAL,  // daily goal in number of glasses
  lastLog:    null,          // timestamp of last log (number) or null
  history:    [],            // [{date, ml, goal}, …] for past days
  notifOn:    false,         // whether reminder notifications are active
  logStack:   [],            // undo stack: each entry is ml value added
  selectedMl: 250,           // drink size currently selected in the UI
};

/** Timer IDs so we can clear them when needed. */
let tickIntervalId = null;

/* ============================================================
   UTILITY HELPERS
   ============================================================ */

/**
 * Returns today's date as a "YYYY-MM-DD" string (local time).
 */
function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Formats a "YYYY-MM-DD" string into a human-readable date like
 * "Wednesday, February 21, 2026".
 */
function formatFullDate(dateStr) {
  // Append time to avoid timezone ambiguity issues.
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    year:    'numeric',
    month:   'long',
    day:     'numeric',
  });
}

/**
 * Returns a short 3-letter day label ("Mon", "Tue", …) for a date string.
 */
function getDayAbbr(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
}

/**
 * Converts a ml value into a whole-glass count.
 * e.g. 550 ml → 2 glasses (250 ml each)
 */
function mlToGlasses(ml) {
  return Math.floor(ml / ML_PER_GLASS);
}

/**
 * Returns a 0-100 percentage (capped at 100) representing how close
 * the user is to their daily goal.
 */
function calcPercentage(ml, goalGlasses) {
  const goalMl = goalGlasses * ML_PER_GLASS;
  return Math.min(100, Math.round((ml / goalMl) * 100));
}

/**
 * Returns a random motivational quote from the array.
 */
function randomQuote() {
  return MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)];
}

/* ============================================================
   LOCALSTORAGE — LOAD & SAVE
   ============================================================ */

/**
 * Reads all persisted values from localStorage into `state`.
 * Handles the case where a new day has started since the last visit.
 */
function loadState() {
  const today = getTodayStr();

  // Goal and notifications can always be read first.
  state.goal    = parseInt(localStorage.getItem(LS.GOAL), 10) || DEFAULT_GOAL;
  state.notifOn = localStorage.getItem(LS.NOTIF) === 'true';
  state.history = JSON.parse(localStorage.getItem(LS.HISTORY) || '[]');

  const savedDate = localStorage.getItem(LS.DATE);

  if (savedDate === today) {
    // Same day — restore in-progress totals.
    state.date     = today;
    state.ml       = parseInt(localStorage.getItem(LS.ML), 10) || 0;
    state.lastLog  = parseInt(localStorage.getItem(LS.LAST_LOG), 10) || null;
    state.logStack = JSON.parse(localStorage.getItem(LS.LOG_STACK) || '[]');
  } else {
    // Different day — archive the previous day before resetting.
    if (savedDate) {
      const prevMl   = parseInt(localStorage.getItem(LS.ML), 10) || 0;
      const prevGoal = parseInt(localStorage.getItem(LS.GOAL), 10) || DEFAULT_GOAL;
      archiveDay(savedDate, prevMl, prevGoal);
    }
    // Fresh state for today.
    state.date     = today;
    state.ml       = 0;
    state.lastLog  = null;
    state.logStack = [];
  }
}

/**
 * Writes the entire current state back to localStorage.
 */
function saveState() {
  localStorage.setItem(LS.DATE,      state.date);
  localStorage.setItem(LS.ML,        String(state.ml));
  localStorage.setItem(LS.GOAL,      String(state.goal));
  localStorage.setItem(LS.LAST_LOG,  state.lastLog != null ? String(state.lastLog) : '');
  localStorage.setItem(LS.NOTIF,     String(state.notifOn));
  localStorage.setItem(LS.HISTORY,   JSON.stringify(state.history));
  localStorage.setItem(LS.LOG_STACK, JSON.stringify(state.logStack));
}

/* ============================================================
   HISTORY MANAGEMENT
   ============================================================ */

/**
 * Saves (or updates) a completed day entry in the history array.
 * Keeps the array trimmed to at most HISTORY_DAYS entries.
 */
function archiveDay(date, ml, goal) {
  // Remove any existing entry for this date before re-inserting.
  state.history = state.history.filter(h => h.date !== date);
  state.history.push({ date, ml, goal });

  // Sort oldest-first, then trim to the max number of days.
  state.history.sort((a, b) => a.date.localeCompare(b.date));
  if (state.history.length > HISTORY_DAYS) {
    state.history = state.history.slice(-HISTORY_DAYS);
  }
}

/**
 * Upserts today's progress into the history array so the chart
 * always reflects the current day's real-time data.
 */
function upsertTodayHistory() {
  archiveDay(state.date, state.ml, state.goal);
}

/* ============================================================
   CORE ACTIONS
   ============================================================ */

/**
 * Logs the given amount of water (in ml).
 * @param {number} ml
 */
function logWater(ml) {
  const prevGlasses = mlToGlasses(state.ml);

  state.ml      += ml;
  state.lastLog  = Date.now();
  state.logStack.push(ml);

  upsertTodayHistory();
  saveState();
  updateUI();

  // If we just crossed the goal threshold, show the banner.
  const newGlasses = mlToGlasses(state.ml);
  if (newGlasses >= state.goal && prevGlasses < state.goal) {
    showGoalBanner();
  }

  animateLogButton();
}

/**
 * Removes the most recently logged entry (pops the undo stack).
 */
function undoLast() {
  if (state.logStack.length === 0) return;

  const lastMl = state.logStack.pop();
  state.ml = Math.max(0, state.ml - lastMl);

  // Hide goal banner if we dropped below the goal.
  if (mlToGlasses(state.ml) < state.goal) {
    hideGoalBanner();
  }

  upsertTodayHistory();
  saveState();
  updateUI();
}

/**
 * Resets today's count to zero after user confirmation.
 */
function resetDay() {
  if (!window.confirm("Reset today's water intake to zero?")) return;

  state.ml       = 0;
  state.lastLog  = null;
  state.logStack = [];

  hideGoalBanner();
  upsertTodayHistory();
  saveState();
  updateUI();
}

/* ============================================================
   MIDNIGHT RESET — called every tick
   ============================================================ */

/**
 * Checks whether the calendar day has changed since the last tick.
 * If it has, archives the previous day and resets progress for today.
 */
function checkMidnightReset() {
  const today = getTodayStr();
  if (state.date === today) return; // Still the same day.

  // Archive and reset.
  archiveDay(state.date, state.ml, state.goal);

  state.date     = today;
  state.ml       = 0;
  state.lastLog  = null;
  state.logStack = [];

  hideGoalBanner();
  saveState();
  updateUI();

  // Refresh the header date display.
  document.getElementById('current-date').textContent = formatFullDate(today);
}

/* ============================================================
   NOTIFICATION / REMINDER SYSTEM
   ============================================================ */

/**
 * Asks the browser for notification permission.
 * Returns true if granted, false otherwise.
 */
async function requestNotifPermission() {
  if (!('Notification' in window)) {
    showNotifStatus('Your browser does not support notifications.');
    return false;
  }

  if (Notification.permission === 'granted') return true;

  if (Notification.permission === 'denied') {
    showNotifStatus('Notifications are blocked. Enable them in your browser settings.');
    return false;
  }

  const result = await Notification.requestPermission();
  return result === 'granted';
}

/**
 * Checks whether a reminder notification should be sent,
 * and sends it if the conditions are met.
 * Called on every tick when notifications are enabled.
 */
function checkReminder() {
  if (!state.notifOn) return;
  if (Notification.permission !== 'granted') return;

  const now     = Date.now();
  const lastLog = state.lastLog;

  // Send reminder if: never logged today, or last log was > 2 hours ago.
  const shouldRemind = !lastLog || (now - lastLog >= REMINDER_INTERVAL_MS);
  if (!shouldRemind) return;

  const glasses   = mlToGlasses(state.ml);
  const remaining = Math.max(0, state.goal - glasses);

  const body = remaining > 0
    ? `You've had ${glasses} glass${glasses !== 1 ? 'es' : ''} today. ${remaining} more to reach your goal!`
    : `You've already hit your goal of ${state.goal} glasses — great job staying hydrated!`;

  new Notification('💧 Time to hydrate!', { body });

  // Bump lastLog so we don't immediately re-trigger on the next tick.
  state.lastLog = now;
  saveState();
}

/**
 * Displays a temporary status message below the notification toggle.
 */
function showNotifStatus(message) {
  const el = document.getElementById('notif-status');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => { el.hidden = true; }, 5000);
}

/* ============================================================
   TICK — runs every TICK_INTERVAL_MS
   ============================================================ */

function tick() {
  checkMidnightReset();
  checkReminder();
}

/* ============================================================
   UI — UPDATE FUNCTIONS
   ============================================================ */

/**
 * Re-renders every dynamic element in the UI to match `state`.
 */
function updateUI() {
  updateCounter();
  updateProgressBar();
  updateUndoButton();
  renderHistory();
}

/**
 * Updates the glass counter, the ml sub-text, and the goal number.
 */
function updateCounter() {
  const glasses  = mlToGlasses(state.ml);
  const goalMl   = state.goal * ML_PER_GLASS;

  document.getElementById('glass-count').textContent   = glasses;
  document.getElementById('counter-goal').textContent  = state.goal;
  document.getElementById('ml-text').textContent       = `${state.ml} ml of ${goalMl} ml`;
}

/**
 * Sets the progress bar width, percentage label, and ARIA attribute.
 */
function updateProgressBar() {
  const pct   = calcPercentage(state.ml, state.goal);
  const fill  = document.getElementById('progress-fill');
  const label = document.getElementById('progress-label');
  const track = document.getElementById('progress-track');

  fill.style.width = `${pct}%`;
  label.textContent = `${pct}%`;
  track.setAttribute('aria-valuenow', pct);

  // Turn the bar green when the goal is reached.
  fill.classList.toggle('progress-fill--complete', pct >= 100);
}

/**
 * Enables/disables the Undo button based on the undo stack.
 */
function updateUndoButton() {
  document.getElementById('undo-btn').disabled = state.logStack.length === 0;
}

/**
 * Shows the goal-reached congratulatory banner with a random quote.
 */
function showGoalBanner() {
  const banner = document.getElementById('goal-banner');
  document.getElementById('motivational-quote').textContent = randomQuote();
  banner.hidden = false;
}

/**
 * Hides the goal-reached banner.
 */
function hideGoalBanner() {
  document.getElementById('goal-banner').hidden = true;
}

/**
 * Adds a brief ripple animation to the log button on press.
 */
function animateLogButton() {
  const btn = document.getElementById('log-btn');
  btn.classList.remove('log-btn--pulse'); // reset if already running
  // Void reflow to restart the animation.
  void btn.offsetWidth;
  btn.classList.add('log-btn--pulse');
  setTimeout(() => btn.classList.remove('log-btn--pulse'), 400);
}

/* ============================================================
   UI — WEEKLY HISTORY CHART
   ============================================================ */

/**
 * Builds the 7-day bar chart inside #history-grid.
 * Today's bar uses real-time state; past days come from history[].
 */
function renderHistory() {
  const grid = document.getElementById('history-grid');
  grid.innerHTML = '';

  // Merge past history + today into one sorted array, deduplicated.
  const map = new Map();
  for (const entry of state.history) map.set(entry.date, entry);
  // Always ensure today's live data is included.
  map.set(state.date, { date: state.date, ml: state.ml, goal: state.goal });

  // Sort by date ascending, take the last HISTORY_DAYS entries.
  const entries = Array.from(map.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-HISTORY_DAYS);

  for (const entry of entries) {
    const isToday  = entry.date === state.date;
    const glasses  = mlToGlasses(entry.ml);
    const pct      = calcPercentage(entry.ml, entry.goal);
    const label    = isToday ? 'Today' : getDayAbbr(entry.date);

    const col = document.createElement('div');
    col.className = `history-day${isToday ? ' history-day--today' : ''}`;
    col.setAttribute('role', 'listitem');
    col.setAttribute('aria-label', `${label}: ${glasses} glasses (${pct}%)`);

    col.innerHTML = `
      <div class="history-bar-wrap">
        <div class="history-bar" style="height:${pct}%"></div>
      </div>
      <div class="history-glasses">${glasses}</div>
      <div class="history-label">${label}</div>
    `;

    grid.appendChild(col);
  }
}

/* ============================================================
   SETTINGS PANEL
   ============================================================ */

function openSettings() {
  document.getElementById('goal-input').value = state.goal;
  document.getElementById('settings-panel').classList.add('settings-panel--open');
  document.getElementById('settings-overlay').classList.add('overlay--show');
  document.getElementById('settings-panel').setAttribute('aria-hidden', 'false');
  document.getElementById('close-settings').focus();
}

function closeSettings() {
  document.getElementById('settings-panel').classList.remove('settings-panel--open');
  document.getElementById('settings-overlay').classList.remove('overlay--show');
  document.getElementById('settings-panel').setAttribute('aria-hidden', 'true');
  document.getElementById('settings-toggle').focus();
}

/**
 * Validates and saves the new daily goal.
 */
function saveSettings() {
  const input   = document.getElementById('goal-input');
  const newGoal = parseInt(input.value, 10);

  if (!newGoal || newGoal < 1 || newGoal > 30) {
    input.setCustomValidity('Please enter a number between 1 and 30.');
    input.reportValidity();
    return;
  }
  input.setCustomValidity('');

  state.goal = newGoal;
  upsertTodayHistory();
  saveState();
  updateUI();

  // Re-evaluate banner visibility with the new goal.
  if (mlToGlasses(state.ml) >= state.goal && state.ml > 0) {
    showGoalBanner();
  } else {
    hideGoalBanner();
  }

  closeSettings();
}

/* ============================================================
   EVENT LISTENERS
   ============================================================ */

function attachEventListeners() {

  /* ── Log button ── */
  document.getElementById('log-btn').addEventListener('click', () => {
    logWater(state.selectedMl);
  });

  /* ── Undo button ── */
  document.getElementById('undo-btn').addEventListener('click', undoLast);

  /* ── Reset button ── */
  document.getElementById('reset-btn').addEventListener('click', resetDay);

  /* ── Drink size chips ── */
  document.querySelectorAll('.size-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      // Deactivate all chips.
      document.querySelectorAll('.size-chip').forEach(c => {
        c.classList.remove('size-chip--active');
        c.setAttribute('aria-pressed', 'false');
      });
      // Activate the clicked chip.
      chip.classList.add('size-chip--active');
      chip.setAttribute('aria-pressed', 'true');

      state.selectedMl = parseInt(chip.dataset.ml, 10);

      // Update log button label to reflect the selected size.
      document.querySelector('.log-btn-text').textContent = `Log ${state.selectedMl} ml`;
    });
  });

  /* ── Settings panel ── */
  document.getElementById('settings-toggle').addEventListener('click', openSettings);
  document.getElementById('close-settings').addEventListener('click', closeSettings);
  document.getElementById('settings-overlay').addEventListener('click', closeSettings);
  document.getElementById('save-settings').addEventListener('click', saveSettings);

  // Close settings with Escape key.
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeSettings();
  });

  /* ── Goal stepper buttons ── */
  document.getElementById('goal-minus').addEventListener('click', () => {
    const input = document.getElementById('goal-input');
    const val   = parseInt(input.value, 10);
    if (val > 1) input.value = val - 1;
  });

  document.getElementById('goal-plus').addEventListener('click', () => {
    const input = document.getElementById('goal-input');
    const val   = parseInt(input.value, 10);
    if (val < 30) input.value = val + 1;
  });

  /* ── Notification toggle ── */
  document.getElementById('notif-toggle').addEventListener('change', async e => {
    if (e.target.checked) {
      const granted = await requestNotifPermission();
      if (granted) {
        state.notifOn = true;
        showNotifStatus('Reminders on! You\'ll be nudged every 2 hours.');
      } else {
        e.target.checked = false; // revert the toggle
        state.notifOn = false;
      }
    } else {
      state.notifOn = false;
      showNotifStatus('Reminders turned off.');
    }
    saveState();
  });

  /* ── Keyboard shortcut: press W to log water quickly ── */
  document.addEventListener('keydown', e => {
    // Only trigger when the user isn't typing in a text field.
    const tag = document.activeElement.tagName;
    if ((e.key === 'w' || e.key === 'W') && tag !== 'INPUT' && !e.ctrlKey && !e.metaKey) {
      logWater(state.selectedMl);
    }
  });
}

/* ============================================================
   INITIALIZATION
   ============================================================ */

/**
 * Entry point — called once the DOM is ready.
 */
function init() {
  // 1. Restore state from localStorage (handles midnight roll-over).
  loadState();

  // 2. Display today's date in the header.
  document.getElementById('current-date').textContent = formatFullDate(state.date);

  // 3. Sync notification toggle with saved preference.
  document.getElementById('notif-toggle').checked = state.notifOn;

  // 4. If the goal was already met when we loaded (e.g. mid-day refresh), show banner.
  if (state.ml > 0 && mlToGlasses(state.ml) >= state.goal) {
    showGoalBanner();
  }

  // 5. Render the full UI.
  updateUI();

  // 6. Wire up all interactive elements.
  attachEventListeners();

  // 7. Start the recurring tick for midnight checks and reminders.
  tickIntervalId = setInterval(tick, TICK_INTERVAL_MS);
}

// Bootstrap when the DOM is ready.
document.addEventListener('DOMContentLoaded', init);
