# 🤖 Mindcraft System v3.0 — Setup Guide

Complete setup from scratch. Estimated time: **45–60 minutes**.

---

## Overview

The system uses **2 script files** and **4 Google Sheets**:

| File | Purpose |
|------|---------|
| `config.gs` | All settings — sheet IDs, roles, Slack, manager info |
| `main.gs` | All functions — never needs editing |

| Sheet | Purpose |
|-------|---------|
| Mindcraft — Operations | Students, classes, schedule, sessions, attendance |
| Mindcraft — Roles & Coins | Role log, submissions, coins, tasks, dashboard |
| Mindcraft — Curriculum | Objectives, objective log, guide links |
| Mindcraft — Archive | Monthly archive (tabs created automatically) |

---

## Step 1 — Create the 4 Google Sheets

Create 4 new Google Sheets with these **exact names**:

1. `Mindcraft — Operations`
2. `Mindcraft — Roles & Coins`
3. `Mindcraft — Curriculum`
4. `Mindcraft — Archive`

For each sheet, copy its ID from the URL:
```
https://docs.google.com/spreadsheets/d/[COPY THIS PART]/edit
```

Save all 4 IDs — you'll paste them into `config.gs` in Step 3.

---

## Step 2 — Create the Tabs

### Mindcraft — Operations (5 tabs)

**Tab: Students**

| Col | Header | Notes |
|-----|--------|-------|
| A | Code | Auto-generated (MC01, MC02…) |
| B | Name | Type here to trigger auto-code |
| C | Class ID | G1, G2… G19 |
| D | Active | TRUE or FALSE |
| E | Level | Same as Class ID |
| F | C Level | C1 / C2 / C3 |
| G | Notes | Optional |
| H | Coin Count | Auto-updated by script |

> Row 1 = headers. Data starts at Row 3. Row 2 can be a sample you delete later.

---

**Tab: Classes**

| Col | Header | Example |
|-----|--------|---------|
| A | Class ID | G1 |
| B | Class Name | Group 1 |
| C | C Level | C1 |
| D | Type | Center / Collaboration |
| E | Notes | Optional |

C Level mapping:
- G1–G6 → C1
- G7–G12 → C2
- G13–G19 → C3

---

**Tab: Schedule**

Auto-populated by calendar sync. Do not edit manually.

Headers: `Class ID | Day | Time | Date | Location | Type | C Level | Active`

---

**Tab: Sessions**

Auto-filled by script. Do not edit.

Headers: `Session ID | Class ID | Timestamp | Status | C Level | Student Codes`

---

**Tab: Attendance**

Auto-filled by script. Do not edit.

Headers: `Date | Session ID | Class ID | Student Code | Student Name | Status`

---

### Mindcraft — Roles & Coins (4 tabs)

**Tab: Role Log**

Headers: `Session ID | Class ID | Code | Name | Role | Validated | Coin Ready | Date | Notes`

**Tab: Submissions**

Leave empty — auto-populated when you link the Google Form.

**Tab: Coins**

Headers: `Date | Student Code | Student Name | Class | Coin Type | Source Detail | Session ID | Total Coins`

**Tab: Tasks**

Headers: `Task | Due Date | Status | Created`

> A **Dashboard** tab is also created automatically the first time you run Refresh Dashboard.

---

### Mindcraft — Curriculum (3 tabs)

**Tab: Objectives**

Headers: `Week | C Level | Objective # | Objective Text | Date Added | Notes`

Example row: `2026-W10 | C1 | 1 | Students can build a basic motor sequence | 2026-03-04 |`

---

**Tab: Objective Log**

Headers: `Date | Session ID | Class ID | Student Code | Student Name | C Level | Week | Objective | Verified`

> ⚠️ Check the exact name of this tab after creating it. If it has a trailing space (`Objective Log `), update `TABS.objectiveLog` in `config.gs` to match.

---

**Tab: Guide Links**

Headers: `Week | C Level | Google Doc URL | Date Added`

---

### Mindcraft — Archive

Leave completely empty. The script creates tabs automatically each month in the format `Archive-Mar-2026`.

---

## Step 3 — Add the Scripts

The scripts live inside the **Mindcraft — Roles & Coins** sheet.

1. Open **Mindcraft — Roles & Coins**
2. Go to **Extensions → Apps Script**
3. You'll see a default file called `Code.gs`
4. Rename it to `main` (click the three dots next to the file → Rename)
5. Click **+** next to Files → **New script** → name it `config`
6. In `config.gs`: delete everything → paste the full contents of `config.gs`
7. In `main.gs`: delete everything → paste the full contents of `main.gs`

---

## Step 4 — Fill in config.gs

Open `config.gs` and fill in every placeholder:

### Sheet IDs
```javascript
const SHEET_IDS = {
  operations:  "YOUR_OPERATIONS_SHEET_ID",
  rolesCoins:  "YOUR_ROLES_COINS_SHEET_ID",
  curriculum:  "YOUR_CURRICULUM_SHEET_ID",
  archive:     "YOUR_ARCHIVE_SHEET_ID",
};
```

### Slack Webhook
```javascript
const SLACK = {
  webhookUrl: "YOUR_SLACK_WEBHOOK_URL",
  ...
```

To get a webhook URL:
1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Create New App → From Scratch → name it "Mindcraft Bot"
3. Left sidebar → **Incoming Webhooks** → toggle ON
4. Click **Add New Webhook to Workspace** → choose `#sessions` → Allow
5. Copy the webhook URL

Create these Slack channels before running:
`#daily-briefing` · `#sessions` · `#milestones` · `#reports` · `#tasks`

---

### Manager Info
```javascript
const MANAGER = {
  driveFolderId: "ID_OF_YOUR_MONTHLY_REPORTS_DRIVE_FOLDER",
  email:         "manager@email.com",
  name:          "Manager Name",
};
```

To get the Drive folder ID:
1. Create a folder in Google Drive: `Mindcraft Monthly Reports`
2. Right-click → Share → add manager's email as Viewer
3. Open the folder → copy the ID from the URL

---

### Anthropic API Key (optional — for AI analysis in reports)
```javascript
const ANTHROPIC_API_KEY = "YOUR_ANTHROPIC_API_KEY";
```
Get your key at [console.anthropic.com](https://console.anthropic.com).  
If you leave the placeholder, reports still generate — just without the AI analysis section.

---

### Objective Log tab name
If your **Objective Log** tab has a trailing space, update this line:
```javascript
objectiveLog: "Objective Log ",  // ← with trailing space if needed
```
To check: in your Curriculum sheet, double-click the tab name and count the characters.

---

## Step 5 — Initialize the Menu

1. In Apps Script, click **Run → onOpen**
2. Grant all permissions Google asks for
3. Go back to your sheet — you'll see the **🤖 Mindcraft** menu in the toolbar

---

## Step 6 — Setup Triggers

1. Click **🤖 Mindcraft → ⚙ Setup → ⚙ Setup Triggers (run once)**
2. Accept any additional permissions

This creates 5 automatic triggers:

| Trigger | Time | What it does |
|---------|------|-------------|
| `syncCalendarToSchedule` | 7am daily | Syncs calendar events to Schedule tab |
| `sendDailySlackBriefing` | 2pm daily | Posts sessions + pending items to Slack |
| `sendSessionReminders` | Every 15 min | Sends 10-min warning + pre-session brief |
| `monthEndRoutine` | 10pm daily | On last day of month: generates report + archives |
| `sendWeeklyTrendReport` | Sunday 9am | Posts comprehension trends to Slack |

---

## Step 7 — Connect Google Calendar

Calendar events must be titled **exactly** `G1`, `G2`, … `G19` — nothing else.  
The **Location** field in each event = school name (or leave blank for Mindcraft Center).

Test the sync:
1. Click **🤖 Mindcraft → 📅 Sessions → Sync Calendar Now**
2. Check the **Schedule** tab in the Operations sheet
3. Your sessions should appear with C Level populated

---

## Step 8 — Link the Google Form

1. Open your role submission Google Form
2. Go to **Responses → Link to Sheets**
3. Choose **Select existing spreadsheet** → pick **Mindcraft — Roles & Coins**
4. Name the tab exactly: `Submissions`
5. Back in Apps Script → click **Run → linkFormTrigger**

---

## Step 9 — Add Your Students

1. Open **Mindcraft — Operations → Students tab**
2. Type each student's name in **Column B**
3. A code (MC01, MC02…) auto-generates in Column A
4. Fill in Class ID (Column C) and set Active to TRUE (Column D)

If you're adding many students at once (bulk paste):
- Paste names in Column B first
- Then run **🤖 Mindcraft → 👥 Students → Generate Missing Codes**

---

## Step 10 — Sync Your First Objectives

For each C level this week:

1. Open your teaching guide Google Doc
2. Make sure the objectives section is headed **exactly**: `A- Learning Objectives:`
3. Objectives must be bullet points (or sentences) directly below that heading
4. Click **🤖 Mindcraft → 📚 Curriculum → Sync Objectives from Guide**
5. Paste the Doc URL → enter `C1` → confirm
6. Repeat for C2 and C3

---

## Daily Workflow

### Automatic (no action needed)
- **7am** — Calendar syncs to Schedule tab
- **~10 min before each session** — Slack receives session ID + pre-session brief
- **2pm** — Slack receives daily briefing with sessions, pending items, leaderboard
- **Sunday 9am** — Weekly comprehension trend posted to Slack
- **Last day of month** — Report generated, PDF emailed, data archived

### At session start
1. **🤖 Mindcraft → 📅 Sessions → Mark Attendance** — enter absent codes
2. **🤖 Mindcraft → 📅 Sessions → Draw Roles** — volunteer system + dramatic reveal on screen

### After each session
1. **🤖 Mindcraft → ✅ Validate → Verify Objectives** — tick which objectives each student met
2. **🤖 Mindcraft → ✅ Validate → Validate Role Manually** — for Photographer, Journalist, Helper
3. Mathematician validates automatically via form submission

---

## Google Form Structure

Create a form titled **Mindcraft — Role Submission** with section branching:

**Page 1 (all students):**
- "Your student code" — Short answer, required
- "Session ID" — Short answer, required  
- "Your role today" — Multiple choice → branches to correct section

**Section: Photographer**
- "Paste your Google Photos / Drive link" — Short answer, required

**Section: Journalist**
- "In 2–3 sentences: what did your team try, what failed, what did you change?" — Paragraph, required

**Section: Mathematician**
- "Enter comprehension counts: Y:3 B:5 P:2" — Short answer, required
- *(Y = need practice · B = understand · P = can teach)*

**Section: Helper**
- "Who did you help and with what?" — Paragraph, required
- "Code of the student you helped (optional)" — Short answer

---

## Validation Reference

| Role | Validated by | Method |
|------|-------------|--------|
| 📸 Photographer | You | Check photo link → Validate Role Manually |
| 📝 Journalist | You | Read 2–3 sentences → Validate Role Manually |
| 🔢 Mathematician | Automatic | Script reads Y/B/P and auto-validates |
| 🤝 Helper | You | Check peer note → Validate Role Manually |

---

## Slack Channels Reference

| Channel | Receives |
|---------|---------|
| `#daily-briefing` | 2pm briefing, Sunday trend report |
| `#sessions` | Role draws, session IDs, 10-min reminders, pre-session briefs, attendance, comprehension checks |
| `#milestones` | Every coin awarded (instant) |
| `#reports` | Monthly report link, archive confirmation |
| `#tasks` | Task log entries |

---

## Troubleshooting

**"Tab not found: [Objective Log]"**  
→ Your tab probably has a trailing space. Open `config.gs` → change `"Objective Log"` to `"Objective Log "` (with a space).

**Calendar not syncing**  
→ Event titles must be exactly `G1` through `G19`, no extra text  
→ Run Sync Calendar Now manually and check Apps Script logs (Executions tab)

**Slack messages not sending**  
→ Verify webhook URL is correct in `config.gs` (no spaces, starts with `https://hooks.slack.com/`)  
→ Verify the channels exist in Slack with exact names  
→ Run `sendDailySlackBriefing()` manually from Apps Script to test

**Role draw modal not appearing**  
→ Must be run from the Sheet, not from the Apps Script editor  
→ Allow popups for `docs.google.com` in your browser settings

**"You do not have permission to call UrlFetchApp.fetch"**  
→ Re-run `setupTriggers()` and grant all permissions when prompted

**Monthly report not generating**  
→ Run `generateMonthlyReport()` manually from Apps Script and check the Execution Log for errors  
→ If AI section fails, check your Anthropic API key — the rest of the report still generates

**Archive function writes `=ROLE LOG=` as formula**  
→ This is fixed in the current version. If you see it, re-paste `main.gs`.

---

## appsscript.json (Required Permissions)

In Apps Script, click **Project Settings → Show appsscript.json** and make sure it contains:

```json
{
  "timeZone": "Africa/Casablanca",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/documents",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/script.scriptapp",
    "https://www.googleapis.com/auth/script.container.ui"
  ]
}
```

Update `timeZone` to match your timezone if needed.  
After saving this file, re-run `setupTriggers()` to re-authorize.

---

*Mindcraft System v3.0 — config.gs + main.gs · 4-sheet architecture*
