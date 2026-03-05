# Mindcraft Classroom Automation System

> **Built and actively deployed at Mindcraft Robotics Center, Tangier, Morocco.**

A full classroom management system built on Google Apps Script that automates role assignment, student tracking, objective verification, and monthly reporting across 13 robotics classes and 150+ students. The system connects Google Sheets, Calendar, Docs, Slack, and the Claude AI API into a single automated workflow — replacing a manual process that had become unsustainable, and restoring practices that had been abandoned entirely.

---

## Features

### 🎯 Smart Role Draw
- Tracks each student's role history across cycles (Photographer, Journalist, Mathematician, Helper)
- Ensures fair rotation — no student gets the same role twice until everyone has completed the cycle
- Respects volunteer preferences and auto-excludes absent students
- Custom animated reveal UI projected in the classroom (countdown, card flip, confetti, sound)

### 📋 Objective Tracking from Google Docs
- Reads teaching guides written in Google Docs automatically
- Extracts learning objectives from a standard heading (`A- Learning Objectives:`)
- Stores objectives per C level per week in a Curriculum sheet
- Post-session verification per student takes under 2 minutes

### 🪙 Coin Reward System
- Students earn coins for validated roles and team challenges
- Duplicate prevention, running totals, instant Slack notifications
- Automatic leaderboard updated on every award

### 💬 Slack Automation
- Pre-session brief 10 min before each class (student count, comprehension history, role cycle status, this week's objectives)
- 2pm daily briefing with today's sessions and pending validations
- Instant coin award notifications
- Weekly comprehension trend report every Sunday (🟨🟦🟪 emoji bars per class)
- Session reminders with session ID to write on board

### 📊 Monthly Report Generation
- Auto-generated on last day of each month
- Covers: attendance, comprehension trends (Y/B/P), role completion, coin summary, objectives verification
- AI-written analysis section via Claude API
- Exported as PDF → saved to shared Drive folder → emailed to manager automatically

### 🗄 Auto-Archive
- Monthly data archived automatically and active tabs cleared
- Full history preserved without cluttering the working environment

---

## Architecture

```
Google Calendar ──► Schedule Sync
Google Docs     ──► Objective Extraction
                        │
                        ▼
            ┌───────────────────────┐
            │   Google Apps Script  │
            │   config.gs + main.gs │
            └───────────────────────┘
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
   Operations    Roles & Coins   Curriculum
     Sheet          Sheet          Sheet
  (Students,     (Role Log,    (Objectives,
  Schedule,       Coins,       Obj Log,
  Attendance)    Submissions)  Guide Links)
                               
          └─────────────┬─────────────┘
                        ▼
                  Archive Sheet
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
        Slack         Gmail       Google Drive
   (Briefings,    (Monthly PDF   (Report Storage,
    Reminders,     to Manager)    Shared Folder)
    Coins)
                        │
                        ▼
                  Claude AI API
               (Report Analysis)
```

---

## Stack

| Tool | Purpose |
|------|---------|
| Google Apps Script | Core automation engine |
| Google Sheets (×4) | Data layer |
| Google Calendar API | Session scheduling |
| Google Docs API | Objective extraction |
| Google Drive API | Report storage |
| Slack Webhooks | Real-time notifications |
| Gmail API | Monthly report delivery |
| Claude AI API | Narrative analysis |

---

## Setup

### 1. Create 4 Google Sheets
- `Mindcraft — Operations`
- `Mindcraft — Roles & Coins`
- `Mindcraft — Curriculum`
- `Mindcraft — Archive`

### 2. Add the scripts
In your **Roles & Coins** sheet go to Extensions → Apps Script. Create two files:
- Paste `config.gs` content into `config.gs`
- Paste `main.gs` content into `main.gs`

### 3. Configure `config.gs`
```javascript
const SHEET_IDS = {
  operations:  "YOUR_OPERATIONS_SHEET_ID",
  rolesCoins:  "YOUR_ROLES_COINS_SHEET_ID",
  curriculum:  "YOUR_CURRICULUM_SHEET_ID",
  archive:     "YOUR_ARCHIVE_SHEET_ID",
};

const MANAGER = {
  driveFolderId: "YOUR_SHARED_FOLDER_ID",
  email:         "manager@email.com",
  name:          "Manager Name",
};

const ANTHROPIC_API_KEY = "YOUR_API_KEY"; // optional
```

### 4. Set up tabs
See the full tab structure and headers in [SETUP.md](./SETUP.md)

### 5. Run setup
- Run `setupTriggers` once to create all automated triggers
- Run `linkFormTrigger` after linking your Google Form
- Run `generateMissingCodes` after adding students

### 6. Authorize permissions
Add these scopes to `appsscript.json`:
```json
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
```

---

## C Level Mapping

| C Level | Age Group | Classes |
|---------|-----------|---------|
| C1 | Youngest | G1 – G6 |
| C2 | Middle | G7 – G12 |
| C3 | Oldest | G13 – G19 |

---

## Daily Workflow

| Time | What happens |
|------|-------------|
| 7am | Calendar syncs automatically to Schedule tab |
| 10 min before session | Slack pre-session brief fires automatically |
| Session start | Mark attendance → Draw roles |
| During session | Students complete roles, submit via Google Form |
| After session | Verify objectives → Validate roles manually |
| 2pm | Slack daily briefing sent automatically |
| Sunday 9am | Weekly comprehension trend sent to Slack |
| Last day of month | Report generated, archived, emailed to manager |

---

## Status

Currently in active deployment at **Mindcraft Robotics Center, Tangier, Morocco** — March 2026.

---

## Author

**Farah El Ghemary** — Lead Robotics Mentor, Mindcraft Center  
[Your website] · [LinkedIn] · [Email]
