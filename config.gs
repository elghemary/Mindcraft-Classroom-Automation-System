// ============================================================
// MINDCRAFT SYSTEM — config.gs
// Edit ONLY this file when settings change
// ============================================================

// ─────────────────────────────────────────
// SHEET IDs
// Get from URL: spreadsheets/d/[THIS PART]/edit
// ─────────────────────────────────────────
const SHEET_IDS = {
  operations:  "YOUR_OPERATIONS_SHEET_ID",
  rolesCoins:  "YOUR_ROLES_COINS_SHEET_ID",
  curriculum:  "YOUR_CURRICULUM_SHEET_ID",
  archive:     "YOUR_ARCHIVE_SHEET_ID",
};

// ─────────────────────────────────────────
// TAB NAMES — must match exactly
// ─────────────────────────────────────────
const TABS = {
  // Operations Sheet
  students:     "Students",
  classes:      "Classes",
  schedule:     "Schedule",
  sessions:     "Sessions",
  attendance:   "Attendance",

  // Roles & Coins Sheet
  roleLog:      "Role Log",
  submissions:  "Submissions",
  coins:        "Coins",
  tasks:        "Tasks",

  // Curriculum Sheet
  objectives:   "Objectives",
  objectiveLog: "Objective Log",   // ← if your tab has a trailing space, add it here
  guideLinks:   "Guide Links",

  // Archive tabs are created dynamically as "Archive-Mar-2026" etc.
};

// ─────────────────────────────────────────
// C LEVEL MAPPING
// G1–G6 = C1 | G7–G12 = C2 | G13–G19 = C3
// ─────────────────────────────────────────
const C_LEVELS = {
  C1: ["G1","G2","G3","G4","G5","G6"],
  C2: ["G7","G8","G9","G10","G11","G12"],
  C3: ["G13","G14","G15","G16","G17","G18","G19"],
};

function getCLevelForGroup(groupId) {
  for (const [level, groups] of Object.entries(C_LEVELS)) {
    if (groups.includes(groupId)) return level;
  }
  return "Unknown";
}

// ─────────────────────────────────────────
// ROLES
// ─────────────────────────────────────────
const ROLES = ["📸 Photographer", "📝 Journalist", "🔢 Mathematician", "🤝 Helper"];

// ─────────────────────────────────────────
// CALENDAR
// Must match the exact name of your Google Calendar
// ─────────────────────────────────────────
const CALENDAR_NAME = "Mindcraft";
const GROUP_PATTERN = /\bG(\d{1,2})\b/;

// ─────────────────────────────────────────
// SLACK
// Get webhook URL at: api.slack.com/apps
// ─────────────────────────────────────────
const SLACK = {
  webhookUrl: "YOUR_SLACK_WEBHOOK_URL",
  channels: {
    briefing:   "#daily-briefing",
    tasks:      "#tasks",
    milestones: "#milestones",
    sessions:   "#sessions",
    reports:    "#reports",
  }
};

// ─────────────────────────────────────────
// MANAGER REPORT
// ─────────────────────────────────────────
const MANAGER = {
  driveFolderId: "YOUR_MONTHLY_REPORTS_FOLDER_ID",
  email:         "manager@email.com",
  name:          "Manager Name",
};

// ─────────────────────────────────────────
// ANTHROPIC API — optional, for AI in reports
// Get key at: console.anthropic.com
// ─────────────────────────────────────────
const ANTHROPIC_API_KEY = "YOUR_ANTHROPIC_API_KEY";

// ─────────────────────────────────────────
// SHEET CACHING
// Opens each spreadsheet only ONCE per
// execution — major speed improvement
// ─────────────────────────────────────────
let _ssCache = {};

function getSS(sheetId) {
  if (!_ssCache[sheetId]) {
    try {
      _ssCache[sheetId] = SpreadsheetApp.openById(sheetId);
    } catch(e) {
      Logger.log("❌ Cannot open sheet: " + sheetId + " — " + e.message);
      return null;
    }
  }
  return _ssCache[sheetId];
}

function getSheet(sheetId, tabName) {
  const ss = getSS(sheetId);
  if (!ss) return null;
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) { Logger.log("❌ Tab not found: [" + tabName + "]"); return null; }
  return sheet;
}

// Shortcuts — use these everywhere in main.gs
function ops(tabName)  { return getSheet(SHEET_IDS.operations, tabName); }
function rc(tabName)   { return getSheet(SHEET_IDS.rolesCoins, tabName); }
function curr(tabName) { return getSheet(SHEET_IDS.curriculum, tabName); }
function arch(tabName) { return getSheet(SHEET_IDS.archive, tabName); }

// ─────────────────────────────────────────
// DATE / TIME HELPERS
// ─────────────────────────────────────────
function getCalendarTz() {
  const cal = CalendarApp.getCalendarsByName(CALENDAR_NAME)[0];
  return cal ? cal.getTimeZone() : Session.getScriptTimeZone();
}

function formatCellDate(value) {
  try { return Utilities.formatDate(new Date(value), getCalendarTz(), "yyyy-MM-dd"); }
  catch(e) { return ""; }
}

function formatCellTime(value) {
  if (value instanceof Date) return Utilities.formatDate(value, getCalendarTz(), "HH:mm");
  return value.toString().replace(/^'/, "");
}

function getTodayStr() {
  return Utilities.formatDate(new Date(), getCalendarTz(), "yyyy-MM-dd");
}

function getWeekNumber() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  return Math.ceil((((now - start) / 86400000) + start.getDay() + 1) / 7);
}

function getWeekLabel() {
  const now = new Date();
  return now.getFullYear() + "-W" + String(getWeekNumber()).padStart(2, "0");
}

function getMonthLabel() {
  return Utilities.formatDate(new Date(), getCalendarTz(), "MMM-yyyy");
}
