// ============================================================
// MINDCRAFT SYSTEM — main.gs
// All functions live here. Settings are in config.gs
// ============================================================

// ─────────────────────────────────────────
// CUSTOM MENU
// ─────────────────────────────────────────
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🤖 Mindcraft")

    .addSubMenu(SpreadsheetApp.getUi().createMenu("📅 Sessions")
      .addItem("🎯 Draw Roles (Tirage au Sort)", "openRoleDraw")
      .addItem("✅ Mark Attendance", "markAttendance")
      .addItem("📥 Process Submissions Manually", "processSubmissionsManually")
      .addItem("📅 Sync Calendar Now", "syncCalendarToSchedule"))

    .addSubMenu(SpreadsheetApp.getUi().createMenu("✅ Validate")
      .addItem("✅ Validate Role Manually", "validateRoleManually")
      .addItem("🏆 Award Challenge Coin", "awardChallengeCoin")
      .addItem("🎯 Verify Objectives", "openObjectiveVerification"))

    .addSubMenu(SpreadsheetApp.getUi().createMenu("📚 Curriculum")
      .addItem("📥 Sync Objectives from Guide", "syncObjectivesFromGuide")
      .addItem("🔗 Add Guide Link", "addGuideLink"))

    .addSubMenu(SpreadsheetApp.getUi().createMenu("📊 Reports")
      .addItem("🔄 Refresh Dashboard", "refreshDashboard")
      .addItem("💬 Send 2pm Briefing to Slack", "sendDailySlackBriefing")
      .addItem("📋 Generate Monthly Report", "generateMonthlyReport")
      .addItem("🗄 Archive This Month", "archiveMonthlyData"))

    .addSubMenu(SpreadsheetApp.getUi().createMenu("👥 Students")
      .addItem("🔑 Generate Missing Codes", "generateMissingCodes"))

    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu("⚙ Setup")
      .addItem("⚙ Setup Triggers (run once)", "setupTriggers")
      .addItem("🔗 Link Form Trigger (run once)", "linkFormTrigger"))

    .addToUi();
}

// ─────────────────────────────────────────
// TRIGGER SETUP
// ─────────────────────────────────────────
function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));

  ScriptApp.newTrigger("syncCalendarToSchedule").timeBased().atHour(7).everyDays(1).create();
  ScriptApp.newTrigger("sendDailySlackBriefing").timeBased().atHour(14).everyDays(1).create();
  ScriptApp.newTrigger("sendSessionReminders").timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger("monthEndRoutine").timeBased().atHour(22).everyDays(1).create();
  ScriptApp.newTrigger("sendWeeklyTrendReport").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(9).create();

  Logger.log("✅ All triggers created.");
}

function linkFormTrigger() {
  const ss = SpreadsheetApp.openById(SHEET_IDS.rolesCoins);
  ScriptApp.newTrigger("onFormSubmit").forSpreadsheet(ss).onFormSubmit().create();
  Logger.log("✅ Form trigger linked.");
}

// ─────────────────────────────────────────
// GENERATE MISSING STUDENT CODES
// Run after adding students in bulk
// ─────────────────────────────────────────
function generateMissingCodes() {
  const studSheet = ops(TABS.students);
  const data = studSheet.getDataRange().getValues();

  let maxNum = 0;
  data.slice(2).forEach(r => {
    if (r[0] && r[0].toString().startsWith("MC")) {
      const num = parseInt(r[0].replace("MC", ""));
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  });

  let assigned = 0;
  data.slice(2).forEach((r, i) => {
    const rowNum = i + 3;
    if (r[1] && !r[0]) {
      maxNum++;
      const newCode = "MC" + String(maxNum).padStart(2, "0");
      studSheet.getRange(rowNum, 1).setValue(newCode).setBackground("#FFF2CC");
      assigned++;
    }
  });

  SpreadsheetApp.getUi().alert("✅ " + assigned + " codes generated.");
}

// ─────────────────────────────────────────
// CALENDAR SYNC → Operations Sheet
// ─────────────────────────────────────────
function syncCalendarToSchedule() {
  const schedSheet = ops(TABS.schedule);
  const calendar = CalendarApp.getCalendarsByName(CALENDAR_NAME)[0];
  if (!calendar || !schedSheet) { Logger.log("❌ Calendar or sheet not found."); return; }

  const tz = calendar.getTimeZone();
  const today = new Date();
  const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  const events = calendar.getEvents(today, nextWeek);

  const lastRow = schedSheet.getLastRow();
  if (lastRow > 1) schedSheet.getRange(2, 1, lastRow - 1, 8).clearContent();

  const rows = [];
  events.forEach(event => {
    const title = event.getTitle().trim();
    const match = title.match(GROUP_PATTERN);
    if (!match) return;

    const classId    = "G" + match[1];
    const startTime  = event.getStartTime();
    const dayName    = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][startTime.getDay()];
    const timeStr    = "'" + Utilities.formatDate(startTime, tz, "HH:mm");
    const dateStr    = "'" + Utilities.formatDate(startTime, tz, "yyyy-MM-dd");
    const location   = event.getLocation() || "Mindcraft Center";
    const sessionType = location.toLowerCase().includes("mindcraft") ? "Center" : "Collaboration";
    const cLevel     = getCLevelForGroup(classId);

    rows.push([classId, dayName, timeStr, dateStr, location, sessionType, cLevel, true]);
  });

  if (rows.length > 0) {
    schedSheet.getRange(2, 1, rows.length, 8).setValues(rows);
  }

  Logger.log("✅ Calendar synced. " + rows.length + " sessions found.");
}

// ─────────────────────────────────────────
// ATTENDANCE — batch write
// ─────────────────────────────────────────
function markAttendance() {
  const classId = Browser.inputBox("✅ Mark Attendance", "Enter Class ID (e.g. G2):", Browser.Buttons.OK_CANCEL);
  if (!classId || classId === "cancel") return;

  const sessionId = Browser.inputBox("✅ Mark Attendance", "Enter Session ID:", Browser.Buttons.OK_CANCEL);
  if (!sessionId || sessionId === "cancel") return;

  const studSheet = ops(TABS.students);
  const attSheet  = ops(TABS.attendance);
  if (!studSheet || !attSheet) return;

  const studData = studSheet.getDataRange().getValues();
  const classStudents = studData.slice(2).filter(r => r[2] === classId && r[3] === true);

  if (classStudents.length === 0) {
    Browser.msgBox("No active students found for class " + classId);
    return;
  }

  const absentInput = Browser.inputBox(
    "✅ Mark Attendance",
    "Students in " + classId + ":\n" +
    classStudents.map(s => s[0] + " — " + s[1]).join("\n") +
    "\n\nAbsent codes (comma-separated) or blank if all present:",
    Browser.Buttons.OK_CANCEL
  );

  const absentList = (absentInput && absentInput !== "cancel" && absentInput.trim() !== "")
    ? absentInput.split(",").map(s => s.trim()).filter(Boolean) : [];

  const today = new Date();
  const rows = classStudents.map(s => [
    today, sessionId, classId, s[0], s[1],
    absentList.includes(s[0]) ? "Absent" : "Present"
  ]);

  const lastRow = attSheet.getLastRow();
  attSheet.getRange(lastRow + 1, 1, rows.length, 6).setValues(rows);

  const presentCount = classStudents.length - absentList.length;
  sendSlackMessage(SLACK.channels.sessions,
    "✅ *Attendance — " + classId + "*\n" +
    "Present: *" + presentCount + "/" + classStudents.length + "*\n" +
    (absentList.length > 0 ? "Absent: " + absentList.join(", ") : "Full attendance! 🎉")
  );

  SpreadsheetApp.getUi().alert("✅ " + presentCount + "/" + classStudents.length + " present.");
}

// ─────────────────────────────────────────
// ROLE DRAW
// ─────────────────────────────────────────
function openRoleDraw() {
  const classId = Browser.inputBox("🎯 MINDCRAFT ROLE DRAW", "Enter Class ID (e.g. G2):", Browser.Buttons.OK_CANCEL);
  if (!classId || classId === "cancel") return;

  const exceptions = Browser.inputBox("⚠️ Exceptions", "Enter student codes to exclude (comma-separated), or leave blank:", Browser.Buttons.OK_CANCEL);
  const excList = (exceptions && exceptions !== "cancel")
    ? exceptions.split(",").map(s => s.trim()).filter(Boolean) : [];

  // Auto-add absent students
  const attSheet = ops(TABS.attendance);
  if (attSheet) {
    const attData = attSheet.getDataRange().getValues();
    const todayStr = getTodayStr();
    attData.slice(1).forEach(r => {
      if (r[2] === classId && formatCellDate(r[0]) === todayStr && r[5] === "Absent") {
        if (!excList.includes(r[3])) excList.push(r[3]);
      }
    });
  }

  const students = getEligibleStudents(classId, excList);
  if (students.length === 0) { Browser.msgBox("No eligible students found for class " + classId); return; }

  const volunteerMap = {};
  ROLES.forEach(role => {
    const input = Browser.inputBox(
      "👋 Volunteers for " + role,
      "Enter codes of students who want this role\n(comma-separated, or leave blank for full draw):",
      Browser.Buttons.OK_CANCEL
    );
    volunteerMap[role] = (input && input !== "cancel" && input.trim() !== "")
      ? input.split(",").map(s => s.trim()).filter(Boolean) : [];
  });

  const assignments = performDraw(classId, students, volunteerMap);
  if (!assignments) return;

  showDramaticReveal(classId, assignments, students);
  logAssignments(classId, assignments);
}

// ─────────────────────────────────────────
// GET ELIGIBLE STUDENTS
// ─────────────────────────────────────────
function getEligibleStudents(classId, exceptions) {
  const studSheet    = ops(TABS.students);
  const roleLogSheet = rc(TABS.roleLog);
  if (!studSheet || !roleLogSheet) return [];

  const studData = studSheet.getDataRange().getValues();
  const allStudents = [];
  for (let i = 2; i < studData.length; i++) {
    const [code, name, cls, active] = studData[i];
    if (cls === classId && active === true && !exceptions.includes(code)) {
      allStudents.push({ code, name });
    }
  }

  const logData = roleLogSheet.getDataRange().getValues();
  const roleHistory = {};
  allStudents.forEach(s => roleHistory[s.code] = new Set());

  for (let i = 1; i < logData.length; i++) {
    const [, cls, code, , role, validated] = logData[i];
    if (cls === classId && validated === true && roleHistory[code] !== undefined) {
      roleHistory[code].add(role);
    }
  }

  const cycleComplete = allStudents.every(s => ROLES.every(r => roleHistory[s.code].has(r)));
  if (cycleComplete) {
    allStudents.forEach(s => roleHistory[s.code] = new Set());
    Logger.log("🔄 New cycle started for " + classId);
  }

  allStudents.forEach(s => {
    s.doneRoles = roleHistory[s.code];
    s.remainingRoles = ROLES.filter(r => !s.doneRoles.has(r));
  });

  return allStudents;
}

// ─────────────────────────────────────────
// PERFORM DRAW
// ─────────────────────────────────────────
function performDraw(classId, students, volunteerMap) {
  const assignments = {};
  const assignedStudents = new Set();
  const shuffle = arr => arr.sort(() => Math.random() - 0.5);

  ROLES.forEach(role => {
    const volunteers = (volunteerMap[role] || []).filter(code => {
      const s = students.find(s => s.code === code);
      return s && !assignedStudents.has(code);
    });

    let pool;
    if (volunteers.length === 1) {
      pool = volunteers;
    } else if (volunteers.length > 1) {
      pool = shuffle([...volunteers]);
    } else {
      const eligible = students.filter(s => !assignedStudents.has(s.code) && s.remainingRoles.includes(role));
      pool = shuffle(eligible.length > 0 ? eligible : students.filter(s => !assignedStudents.has(s.code)));
    }

    if (pool.length > 0) {
      const winner = typeof pool[0] === "string" ? students.find(s => s.code === pool[0]) : pool[0];
      if (winner) { assignments[winner.code] = role; assignedStudents.add(winner.code); }
    }
  });

  return assignments;
}

// ─────────────────────────────────────────
// DRAMATIC REVEAL UI
// ─────────────────────────────────────────
function showDramaticReveal(classId, assignments, students) {
  const roleColors = {
    "📸 Photographer": "#FF6B6B",
    "📝 Journalist":   "#4ECDC4",
    "🔢 Mathematician":"#FFE66D",
    "🤝 Helper":       "#A8E6CF"
  };

  const revealData = Object.entries(assignments).map(([code, role]) => {
    const student = students.find(s => s.code === code);
    return { name: student ? student.name : code, role, color: roleColors[role] || "#FFFFFF" };
  });

  const sessionId = "S-" + classId + "-" + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd-HHmm");

  const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8">
<style>
  *{margin:0;padding:0;box-sizing:border-box;}
  body{background:#1a1a2e;font-family:'Arial Black',Arial,sans-serif;color:white;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;}
  #title{font-size:2.5em;letter-spacing:4px;color:#FFD700;margin-bottom:10px;text-transform:uppercase;}
  #classId{font-size:1.2em;color:#aaa;margin-bottom:20px;letter-spacing:2px;}
  #sessionId{font-size:0.9em;color:#666;margin-bottom:40px;background:#222;padding:8px 20px;border-radius:20px;letter-spacing:1px;}
  #cards{display:flex;flex-wrap:wrap;gap:20px;justify-content:center;max-width:900px;}
  .card{width:200px;height:220px;border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transform:scale(0.5) rotateY(90deg);transition:all 0.6s cubic-bezier(0.175,0.885,0.32,1.275);box-shadow:0 10px 40px rgba(0,0,0,0.5);}
  .card.revealed{opacity:1;transform:scale(1) rotateY(0deg);}
  .card-role{font-size:2em;margin-bottom:10px;}
  .card-role-name{font-size:0.85em;font-weight:bold;text-align:center;color:rgba(0,0,0,0.8);padding:0 10px;text-transform:uppercase;letter-spacing:1px;}
  .card-name{font-size:1.3em;font-weight:bold;color:rgba(0,0,0,0.9);margin-top:12px;text-align:center;padding:0 10px;}
  #countdown{font-size:6em;color:#FFD700;margin-bottom:20px;display:none;animation:pulse 1s ease-in-out infinite;}
  @keyframes pulse{0%,100%{transform:scale(1);}50%{transform:scale(1.1);}}
  #startBtn{background:linear-gradient(135deg,#FFD700,#FF6B35);color:#1a1a2e;border:none;padding:20px 50px;font-size:1.5em;font-weight:bold;border-radius:50px;cursor:pointer;letter-spacing:2px;text-transform:uppercase;box-shadow:0 5px 20px rgba(255,215,0,0.4);transition:transform 0.2s;}
  #startBtn:hover{transform:scale(1.05);}
  #confetti{position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;}
</style></head><body>
<canvas id="confetti"></canvas>
<div id="title">🎯 Tirage au Sort</div>
<div id="classId">Class ${classId}</div>
<div id="sessionId">Session ID: ${sessionId}</div>
<div id="countdown"></div>
<div id="cards"></div><br><br>
<button id="startBtn" onclick="startReveal()">✨ Reveal Roles</button>
<script>
const data=${JSON.stringify(revealData)};let revealed=0;
function startReveal(){document.getElementById('startBtn').style.display='none';const cd=document.getElementById('countdown');cd.style.display='block';let count=3;cd.textContent=count;const t=setInterval(()=>{count--;if(count===0){clearInterval(t);cd.style.display='none';buildCards();revealNext();}else cd.textContent=count;},800);}
function buildCards(){const c=document.getElementById('cards');data.forEach((item,i)=>{const card=document.createElement('div');card.className='card';card.id='card-'+i;card.style.background=item.color;card.innerHTML='<div class="card-role">'+item.role.split(' ')[0]+'</div><div class="card-role-name">'+item.role.split(' ').slice(1).join(' ')+'</div><div class="card-name">'+item.name+'</div>';c.appendChild(card);});}
function revealNext(){if(revealed>=data.length){launchConfetti();return;}const card=document.getElementById('card-'+revealed);if(card){card.classList.add('revealed');try{const ctx=new AudioContext(),osc=ctx.createOscillator(),g=ctx.createGain();osc.connect(g);g.connect(ctx.destination);osc.frequency.setValueAtTime(440+revealed*80,ctx.currentTime);g.gain.setValueAtTime(0.1,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.3);osc.start();osc.stop(ctx.currentTime+0.3);}catch(e){}}revealed++;setTimeout(revealNext,700);}
function launchConfetti(){const canvas=document.getElementById('confetti'),ctx=canvas.getContext('2d');canvas.width=window.innerWidth;canvas.height=window.innerHeight;const p=Array.from({length:120},()=>({x:Math.random()*canvas.width,y:-10,r:Math.random()*8+4,color:['#FFD700','#FF6B6B','#4ECDC4','#A8E6CF','#FFE66D'][Math.floor(Math.random()*5)],speed:Math.random()*3+2,angle:Math.random()*6.28,spin:(Math.random()-0.5)*0.2}));function draw(){ctx.clearRect(0,0,canvas.width,canvas.height);p.forEach(p=>{ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle=p.color;ctx.fillRect(-p.r/2,-p.r/2,p.r,p.r);ctx.restore();p.y+=p.speed;p.angle+=p.spin;if(p.y>canvas.height){p.y=-10;p.x=Math.random()*canvas.width;}});if(revealed>=data.length)requestAnimationFrame(draw);}draw();setTimeout(()=>ctx.clearRect(0,0,canvas.width,canvas.height),4000);}
</script></body></html>`;

  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput(html).setWidth(960).setHeight(620),
    "🎯 Role Draw — " + classId
  );
  PropertiesService.getScriptProperties().setProperty("lastSessionId", sessionId);
}

// ─────────────────────────────────────────
// LOG ASSIGNMENTS — batch write
// ─────────────────────────────────────────
function logAssignments(classId, assignments) {
  const sessSheet    = ops(TABS.sessions);
  const roleLogSheet = rc(TABS.roleLog);
  const studSheet    = ops(TABS.students);
  if (!sessSheet || !roleLogSheet || !studSheet) return;

  const sessionId = PropertiesService.getScriptProperties().getProperty("lastSessionId") ||
    "S-" + classId + "-" + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd-HHmm");

  sessSheet.appendRow([sessionId, classId, new Date(), "Open", getCLevelForGroup(classId), Object.keys(assignments).join(",")]);

  const studData = studSheet.getDataRange().getValues();
  const now = new Date();
  const rows = Object.entries(assignments).map(([code, role]) => {
    const student = studData.find(r => r[0] === code);
    return [sessionId, classId, code, student ? student[1] : code, role, false, false, now, ""];
  });

  if (rows.length > 0) {
    const lastRow = roleLogSheet.getLastRow();
    roleLogSheet.getRange(lastRow + 1, 1, rows.length, 9).setValues(rows);
  }

  sendSlackMessage(SLACK.channels.sessions,
    "🎯 *Role draw — " + classId + "* (" + getCLevelForGroup(classId) + ")\n" +
    "Session ID: `" + sessionId + "`\n" +
    Object.entries(assignments).map(([code, role]) => "• " + role + " → " + code).join("\n")
  );
}

// ─────────────────────────────────────────
// FORM SUBMISSION HANDLER
// ─────────────────────────────────────────
function onFormSubmit(e) {
  const roleLogSheet = rc(TABS.roleLog);
  if (!roleLogSheet) return;
  const [timestamp, studentCode, sessionId, submittedRole, notes] = e.values;

  const logData = roleLogSheet.getDataRange().getValues();
  for (let i = 1; i < logData.length; i++) {
    const [logSession, , logCode, , logRole] = logData[i];
    if (logSession === sessionId && logCode === studentCode && logRole === submittedRole) {
      roleLogSheet.getRange(i + 1, 6).setValue("Pending");
      roleLogSheet.getRange(i + 1, 9).setValue(notes || "");
      if (submittedRole === "🔢 Mathematician") autoValidateMathematician(sessionId, studentCode, notes);
      break;
    }
  }
}

// ─────────────────────────────────────────
// PROCESS SUBMISSIONS MANUALLY
// ─────────────────────────────────────────
function processSubmissionsManually() {
  const subSheet     = rc(TABS.submissions);
  const roleLogSheet = rc(TABS.roleLog);
  if (!subSheet || !roleLogSheet) return;

  const subs    = subSheet.getDataRange().getValues();
  const logData = roleLogSheet.getDataRange().getValues();
  let processed = 0;

  subs.slice(1).forEach(sub => {
    const [, studentCode, sessionId, submittedRole, notes] = sub;
    for (let i = 1; i < logData.length; i++) {
      const [logSession, , logCode, , logRole, validated] = logData[i];
      if (logSession === sessionId && logCode === studentCode && logRole === submittedRole && validated === false) {
        roleLogSheet.getRange(i + 1, 6).setValue("Pending");
        roleLogSheet.getRange(i + 1, 9).setValue(notes || "");
        if (submittedRole === "🔢 Mathematician") autoValidateMathematician(sessionId, studentCode, notes);
        processed++;
        break;
      }
    }
  });

  SpreadsheetApp.getUi().alert("✅ Processed " + processed + " submission(s).");
}

// ─────────────────────────────────────────
// MATHEMATICIAN AUTO-VALIDATION
// ─────────────────────────────────────────
function autoValidateMathematician(sessionId, studentCode, notes) {
  const roleLogSheet = rc(TABS.roleLog);
  const sessSheet    = ops(TABS.sessions);
  if (!roleLogSheet || !sessSheet) return;

  const sessData = sessSheet.getDataRange().getValues();
  let classId = null;
  for (let i = 1; i < sessData.length; i++) {
    if (sessData[i][0] === sessionId) { classId = sessData[i][1]; break; }
  }

  const yMatch = notes && notes.match(/Y[:\s]*(\d+)/i);
  const bMatch = notes && notes.match(/B[:\s]*(\d+)/i);
  const pMatch = notes && notes.match(/P[:\s]*(\d+)/i);
  const yellow = yMatch ? parseInt(yMatch[1]) : 0;
  const blue   = bMatch ? parseInt(bMatch[1]) : 0;
  const purple = pMatch ? parseInt(pMatch[1]) : 0;
  const total  = yellow + blue + purple;

  const logData = roleLogSheet.getDataRange().getValues();
  for (let i = 1; i < logData.length; i++) {
    const [logSession, , logCode, , logRole] = logData[i];
    if (logSession === sessionId && logCode === studentCode && logRole === "🔢 Mathematician") {
      roleLogSheet.getRange(i + 1, 6).setValue(true);
      roleLogSheet.getRange(i + 1, 9).setValue("Auto-validated. Y:" + yellow + " B:" + blue + " P:" + purple);
      awardCoin(studentCode, sessionId, "Role", "🔢 Mathematician");
      break;
    }
  }

  if (classId && total > 0) {
    const yPct = Math.round(yellow/total*100);
    const bPct = Math.round(blue/total*100);
    const pPct = Math.round(purple/total*100);
    const bar  = "🟨".repeat(Math.round(yellow/2)) + "🟦".repeat(Math.round(blue/2)) + "🟪".repeat(Math.round(purple/2));
    sendSlackMessage(SLACK.channels.sessions,
      "📊 *Comprehension Check — " + classId + " (" + getCLevelForGroup(classId) + ")*\n" + bar + "\n" +
      "🟨 " + yellow + " (" + yPct + "%) | 🟦 " + blue + " (" + bPct + "%) | 🟪 " + purple + " (" + pPct + "%)"
    );
  }
}

// ─────────────────────────────────────────
// MANUAL ROLE VALIDATION
// ─────────────────────────────────────────
function validateRoleManually() {
  const roleLogSheet = rc(TABS.roleLog);
  if (!roleLogSheet) return;

  const code      = Browser.inputBox("Student code:");
  const sessionId = Browser.inputBox("Session ID:");
  const role      = Browser.inputBox("Role (e.g. 📸 Photographer):");
  if (!code || !sessionId || !role) return;

  const logData = roleLogSheet.getDataRange().getValues();
  for (let i = 1; i < logData.length; i++) {
    const [logSession, , logCode, , logRole] = logData[i];
    if (logSession === sessionId && logCode === code && logRole === role) {
      roleLogSheet.getRange(i + 1, 6).setValue(true);
      const coined = awardCoin(code, sessionId, "Role", role);
      SpreadsheetApp.getUi().alert("✅ Validated: " + role + " for " + code + "\n" + (coined ? "🪙 Coin awarded!" : "⚠️ Coin already exists."));
      return;
    }
  }
  SpreadsheetApp.getUi().alert("❌ Entry not found.");
}

// ─────────────────────────────────────────
// COIN SYSTEM
// ─────────────────────────────────────────
function ensureCoinsTab() {
  const coinsSheet = rc(TABS.coins);
  if (!coinsSheet) return null;
  if (coinsSheet.getLastRow() === 0) {
    coinsSheet.getRange("A1:H1").setValues([[
      "Date","Student Code","Student Name","Class","Coin Type","Source Detail","Session ID","Total Coins"
    ]]).setFontWeight("bold").setBackground("#FFD700");
  }
  return coinsSheet;
}

function awardCoin(studentCode, sessionId, type, source) {
  const coinsSheet = ensureCoinsTab();
  const studSheet  = ops(TABS.students);
  if (!coinsSheet || !studSheet) return false;

  const existing = coinsSheet.getDataRange().getValues();
  for (let i = 1; i < existing.length; i++) {
    if (existing[i][1] === studentCode && existing[i][6] === sessionId && existing[i][5] === source) {
      Logger.log("⚠️ Duplicate coin blocked: " + studentCode);
      return false;
    }
  }

  const studData = studSheet.getDataRange().getValues();
  let studentName = studentCode, studentClass = "";
  for (let i = 2; i < studData.length; i++) {
    if (studData[i][0] === studentCode) { studentName = studData[i][1]; studentClass = studData[i][2]; break; }
  }

  const currentTotal = existing.slice(1).filter(r => r[1] === studentCode).length;
  const newTotal = currentTotal + 1;

  coinsSheet.appendRow([new Date(), studentCode, studentName, studentClass, type, source, sessionId, newTotal]);

  for (let i = 2; i < studData.length; i++) {
    if (studData[i][0] === studentCode) {
      studSheet.getRange(i + 1, 8).setValue(newTotal);
      break;
    }
  }

  sendSlackMessage(SLACK.channels.milestones,
    "🪙 *New coin!* *" + studentName + "* (" + studentCode + ") — " + source + "\nTotal: *" + newTotal + "*"
  );
  return true;
}

function awardChallengeCoin() {
  const sessionId = Browser.inputBox("🏆 Challenge Coin", "Enter Session ID:", Browser.Buttons.OK_CANCEL);
  if (!sessionId || sessionId === "cancel") return;

  const teamInput = Browser.inputBox("🏆 Challenge Coin", "Enter student codes (comma-separated):", Browser.Buttons.OK_CANCEL);
  if (!teamInput || teamInput === "cancel") return;

  const challengeName = Browser.inputBox("🏆 Challenge Coin", "Enter challenge name:", Browser.Buttons.OK_CANCEL);
  if (!challengeName || challengeName === "cancel") return;

  const codes = teamInput.split(",").map(s => s.trim()).filter(Boolean);
  let awarded = 0;
  codes.forEach(code => { if (awardCoin(code, sessionId, "Challenge", "🏆 " + challengeName)) awarded++; });

  SpreadsheetApp.getUi().alert("✅ Challenge coin awarded to " + awarded + " student(s).");
}

// ─────────────────────────────────────────
// SYNC OBJECTIVES FROM GOOGLE DOC
// ─────────────────────────────────────────
function syncObjectivesFromGuide() {
  const docUrl = Browser.inputBox("📚 Sync Objectives", "Paste the Google Doc URL:", Browser.Buttons.OK_CANCEL);
  if (!docUrl || docUrl === "cancel") return;

  const cLevel = Browser.inputBox("📚 Sync Objectives", "C level (C1, C2, or C3):", Browser.Buttons.OK_CANCEL);
  if (!cLevel || cLevel === "cancel") return;

  try {
    const docId = docUrl.match(/\/d\/([a-zA-Z0-9-_]+)/)[1];
    const doc   = DocumentApp.openById(docId);
    const text  = doc.getBody().getText();

    const objStart = text.indexOf("A- Learning Objectives:");
    if (objStart === -1) {
      SpreadsheetApp.getUi().alert("❌ Could not find 'A- Learning Objectives:' in the document.");
      return;
    }

    const afterHeading = text.substring(objStart + "A- Learning Objectives:".length);
    const nextSection  = afterHeading.search(/\s[B-Z]-\s[A-Z]/);
    const objSection   = nextSection > -1 ? afterHeading.substring(0, nextSection) : afterHeading;

    const objectives = objSection
      .replace(/\.\s+([A-Z])/g, ".\n$1")
      .split("\n")
      .map(line => line.replace(/^[\s•\-\*]+/, "").trim())
      .filter(line => line.length > 10 && !line.match(/^[B-Z]-\s/));

    if (objectives.length === 0) {
      SpreadsheetApp.getUi().alert("❌ No objectives found. Check the heading and bullet points.");
      return;
    }

    const objSheet = curr(TABS.objectives);
    if (!objSheet) return;

    const weekLabel = getWeekLabel();
    const today = new Date();
    const rows = objectives.map((obj, i) => [weekLabel, cLevel, i + 1, obj, today, ""]);
    const lastRow = objSheet.getLastRow();
    objSheet.getRange(lastRow + 1, 1, rows.length, 6).setValues(rows);

    const linkSheet = curr(TABS.guideLinks);
    if (linkSheet) linkSheet.appendRow([weekLabel, cLevel, docUrl, today]);

    sendSlackMessage(SLACK.channels.sessions,
      "📚 *Objectives synced* for *" + cLevel + "* — " + weekLabel + "\n" +
      objectives.map((o, i) => (i+1) + ". " + o).join("\n")
    );

    SpreadsheetApp.getUi().alert("✅ " + objectives.length + " objectives synced for " + cLevel + "!");

  } catch(e) {
    SpreadsheetApp.getUi().alert("❌ Error: " + e.message);
  }
}

function addGuideLink() {
  const url = Browser.inputBox("🔗 Add Guide Link", "Paste Google Doc URL:", Browser.Buttons.OK_CANCEL);
  if (!url || url === "cancel") return;
  const cLevel = Browser.inputBox("🔗 Add Guide Link", "C level (C1/C2/C3):", Browser.Buttons.OK_CANCEL);
  if (!cLevel || cLevel === "cancel") return;
  const linkSheet = curr(TABS.guideLinks);
  if (linkSheet) linkSheet.appendRow([getWeekLabel(), cLevel, url, new Date()]);
  SpreadsheetApp.getUi().alert("✅ Guide link saved for " + cLevel + " — " + getWeekLabel());
}

// ─────────────────────────────────────────
// OBJECTIVE VERIFICATION — batch write
// ─────────────────────────────────────────
function openObjectiveVerification() {
  const classId = Browser.inputBox("🎯 Verify Objectives", "Enter Class ID (e.g. G2):", Browser.Buttons.OK_CANCEL);
  if (!classId || classId === "cancel") return;

  const sessionId = Browser.inputBox("🎯 Verify Objectives", "Enter Session ID:", Browser.Buttons.OK_CANCEL);
  if (!sessionId || sessionId === "cancel") return;

  const cLevel    = getCLevelForGroup(classId);
  const weekLabel = getWeekLabel();

  const objSheet    = curr(TABS.objectives);
  const studSheet   = ops(TABS.students);
  const objLogSheet = curr(TABS.objectiveLog);
  if (!objSheet || !studSheet || !objLogSheet) return;

  const objectives = objSheet.getDataRange().getValues().slice(1)
    .filter(r => r[0] === weekLabel && r[1] === cLevel).map(r => r[3]);

  if (objectives.length === 0) {
    SpreadsheetApp.getUi().alert("❌ No objectives for " + cLevel + " this week (" + weekLabel + ").\nRun 'Sync Objectives from Guide' first.");
    return;
  }

  const studData      = studSheet.getDataRange().getValues();
  const classStudents = studData.slice(2).filter(r => r[2] === classId && r[3] === true);

  if (classStudents.length === 0) {
    SpreadsheetApp.getUi().alert("No active students for " + classId);
    return;
  }

  const allRows = [];
  const today   = new Date();

  classStudents.forEach(student => {
    const code = student[0];
    const name = student[1];

    const input = Browser.inputBox(
      "🎯 " + name + " (" + code + ")",
      "Objectives:\n" + objectives.map((o, i) => (i+1) + ". " + o).join("\n") +
      "\n\nVerified numbers (e.g. 1,3) or 'all' or blank for none:",
      Browser.Buttons.OK_CANCEL
    );

    if (!input || input === "cancel") return;

    let verifiedIndices = [];
    if (input.trim().toLowerCase() === "all") {
      verifiedIndices = objectives.map((_, i) => i);
    } else if (input.trim() !== "") {
      verifiedIndices = input.split(",")
        .map(n => parseInt(n.trim()) - 1)
        .filter(n => !isNaN(n) && n >= 0 && n < objectives.length);
    }

    objectives.forEach((obj, i) => {
      allRows.push([today, sessionId, classId, code, name, cLevel, weekLabel, obj, verifiedIndices.includes(i)]);
    });
  });

  if (allRows.length > 0) {
    const lastRow = objLogSheet.getLastRow();
    objLogSheet.getRange(lastRow + 1, 1, allRows.length, 9).setValues(allRows);
  }

  const totalVerified = allRows.filter(r => r[8] === true).length;
  SpreadsheetApp.getUi().alert("✅ " + totalVerified + " objectives verified across " + classStudents.length + " students.");
}

// ─────────────────────────────────────────
// PRE-SESSION INTELLIGENCE BRIEF
// ─────────────────────────────────────────
function sendPreSessionBrief(classId, sessionId) {
  const studSheet    = ops(TABS.students);
  const roleLogSheet = rc(TABS.roleLog);
  const coinsSheet   = ensureCoinsTab();
  if (!studSheet || !roleLogSheet) return;

  const cLevel        = getCLevelForGroup(classId);
  const studData      = studSheet.getDataRange().getValues();
  const classStudents = studData.slice(2).filter(r => r[2] === classId && r[3] === true);

  const roleLogData  = roleLogSheet.getDataRange().getValues();
  const sessionNotes = roleLogData.slice(1)
    .filter(r => r[1] === classId && r[4] === "🔢 Mathematician" && r[5] === true && r[8])
    .slice(-1)[0];
  const compLine = sessionNotes
    ? "Last check: " + sessionNotes[8].replace("Auto-validated. ", "")
    : "No comprehension data yet.";

  const roleHistory = {};
  classStudents.forEach(s => roleHistory[s[0]] = new Set());
  roleLogData.slice(1).forEach(r => {
    if (r[1] === classId && r[5] === true && roleHistory[r[2]] !== undefined) roleHistory[r[2]].add(r[4]);
  });
  const needsRoles = classStudents.filter(s => ROLES.some(role => !roleHistory[s[0]].has(role)));

  const coinsData = coinsSheet ? coinsSheet.getDataRange().getValues() : [];
  const coinMap   = {};
  coinsData.slice(1).filter(r => classStudents.some(s => s[0] === r[1])).forEach(r => {
    if (!coinMap[r[1]]) coinMap[r[1]] = { name: r[2], total: 0 };
    coinMap[r[1]].total++;
  });
  const topCoin = Object.entries(coinMap).sort((a,b) => b[1].total - a[1].total)[0];

  const objSheet = curr(TABS.objectives);
  let objLine    = "No objectives synced yet for this week.";
  if (objSheet) {
    const weekObjs = objSheet.getDataRange().getValues().slice(1)
      .filter(r => r[0] === getWeekLabel() && r[1] === cLevel).map(r => r[3]);
    if (weekObjs.length > 0) objLine = weekObjs.map((o,i) => (i+1)+". "+o).join("\n");
  }

  sendSlackMessage(SLACK.channels.sessions,
    "📋 *Pre-Session Brief — " + classId + " (" + cLevel + ")*\n" +
    "━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
    "👥 Students: *" + classStudents.length + "* active\n" +
    "📊 " + compLine + "\n" +
    "🔄 Students needing roles: *" + needsRoles.length + "*\n" +
    (topCoin ? "🪙 Top coin holder: *" + topCoin[1].name + "* (" + topCoin[1].total + " coins)\n" : "") +
    "━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
    "🎯 *This week's objectives (" + cLevel + "):*\n" + objLine
  );
}

// ─────────────────────────────────────────
// SESSION REMINDERS
// ─────────────────────────────────────────
function sendSessionReminders() {
  const schedSheet = ops(TABS.schedule);
  if (!schedSheet) return;

  const now         = new Date();
  const todayStr    = getTodayStr();
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const schedData   = schedSheet.getDataRange().getValues();

  schedData.slice(1).forEach(r => {
    if (formatCellDate(r[3]) !== todayStr) return;
    const timeStr = formatCellTime(r[2]);
    const parts   = timeStr.split(":");
    if (parts.length < 2) return;
    const h = parseInt(parts[0]), m = parseInt(parts[1]);
    if (isNaN(h) || isNaN(m)) return;

    const diff = (h * 60 + m) - currentMins;
    if (diff > 8 && diff <= 15) {
      const sessionId = "S-" + r[0] + "-" + todayStr.replace(/-/g,"") + "-" + timeStr.replace(":","");
      sendSlackMessage(SLACK.channels.sessions,
        "⏰ *Session in ~10 minutes*\n" +
        "Class: *" + r[0] + "* at " + timeStr + " — " + r[4] + "\n" +
        "Session ID: `" + sessionId + "`"
      );
      sendPreSessionBrief(r[0], sessionId);
    }
  });
}

// ─────────────────────────────────────────
// WEEKLY COMPREHENSION TREND (Sunday 9am)
// ─────────────────────────────────────────
function sendWeeklyTrendReport() {
  const roleLogSheet = rc(TABS.roleLog);
  if (!roleLogSheet) return;

  const logData = roleLogSheet.getDataRange().getValues();
  const classes = [...new Set(logData.slice(1).map(r => r[1]))];
  let msg = "📈 *Weekly Comprehension Trends*\n━━━━━━━━━━━━━━━━━━━\n";

  classes.forEach(classId => {
    const entries = logData.slice(1).filter(r =>
      r[1] === classId && r[4] === "🔢 Mathematician" && r[5] === true && r[8]
    ).slice(-4);
    if (entries.length === 0) return;

    msg += "\n*" + classId + "* (" + getCLevelForGroup(classId) + "):\n";
    let trend = [];
    entries.forEach((r, i) => {
      const n = r[8];
      const y = (n.match(/Y:(\d+)/)||[,0])[1]|0;
      const b = (n.match(/B:(\d+)/)||[,0])[1]|0;
      const p = (n.match(/P:(\d+)/)||[,0])[1]|0;
      const total = y + b + p;
      if (total === 0) return;
      const bar = "🟨".repeat(Math.round(y/total*5)) + "🟦".repeat(Math.round(b/total*5)) + "🟪".repeat(Math.round(p/total*5));
      trend.push(bar);
      msg += "S" + (i+1) + ": " + bar + "\n";
    });
    if (trend.length >= 2) {
      const firstY = (trend[0].match(/🟨/g)||[]).length;
      const lastY  = (trend[trend.length-1].match(/🟨/g)||[]).length;
      msg += lastY < firstY ? "→ Trending UP ✅\n" : lastY > firstY ? "→ Needs attention ⚠️\n" : "→ Stable →\n";
    }
  });

  sendSlackMessage(SLACK.channels.briefing, msg);
}

// ─────────────────────────────────────────
// DAILY 2PM BRIEFING
// ─────────────────────────────────────────
function sendDailySlackBriefing() {
  const schedSheet   = ops(TABS.schedule);
  const roleLogSheet = rc(TABS.roleLog);
  const coinsSheet   = ensureCoinsTab();
  if (!schedSheet) return;

  const todayStr      = getTodayStr();
  const todaySessions = schedSheet.getDataRange().getValues().slice(1)
    .filter(r => formatCellDate(r[3]) === todayStr);

  let msg = "🕑 *2pm Briefing — " + todayStr + "*\n\n";

  if (todaySessions.length === 0) {
    msg += "📅 No sessions today.\n";
  } else {
    msg += "📅 *Sessions today:*\n";
    todaySessions.forEach(r => {
      msg += "🕐 *" + formatCellTime(r[2]) + "* — *" + r[0] + "* (" + r[6] + ") @ " + r[4] + "\n";
    });
  }

  if (roleLogSheet) {
    const pending = roleLogSheet.getDataRange().getValues().slice(1).filter(r => r[5] === "Pending").length;
    if (pending > 0) msg += "\n⏳ *" + pending + " role(s) pending validation*\n";
  }

  if (coinsSheet) {
    const coinMap = {};
    coinsSheet.getDataRange().getValues().slice(1).forEach(r => {
      if (!coinMap[r[1]]) coinMap[r[1]] = { name: r[2], total: 0 };
      coinMap[r[1]].total++;
    });
    const top3 = Object.entries(coinMap).sort((a,b) => b[1].total - a[1].total).slice(0,3);
    if (top3.length > 0) {
      msg += "\n🏆 *Top coin holders:*\n";
      top3.forEach(([,d], i) => {
        msg += ["🥇","🥈","🥉"][i] + " " + d.name + " — " + d.total + " coins\n";
      });
    }
  }

  sendSlackMessage(SLACK.channels.briefing, msg);
}

// ─────────────────────────────────────────
// DASHBOARD — writes to sheet tab
// ─────────────────────────────────────────
function refreshDashboard() {
  const schedSheet   = ops(TABS.schedule);
  const roleLogSheet = rc(TABS.roleLog);
  const coinsSheet   = ensureCoinsTab();

  let dash = rc("Dashboard");
  if (!dash) {
    const ss = getSS(SHEET_IDS.rolesCoins);
    dash = ss.insertSheet("Dashboard");
  }

  dash.clearContents();
  const now      = new Date();
  const todayStr = getTodayStr();

  dash.getRange("A1").setValue("🏠 MINDCRAFT DASHBOARD — " + now.toLocaleString())
    .setFontSize(14).setFontWeight("bold");

  let dRow = 3;
  dash.getRange(dRow, 1).setValue("📅 TODAY'S SESSIONS").setFontWeight("bold").setBackground("#E3F2FD");
  dRow++;
  dash.getRange(dRow, 1, 1, 5).setValues([["Class","Time","Location","Type","C Level"]]).setFontWeight("bold");
  dRow++;

  if (schedSheet) {
    const todaySessions = schedSheet.getDataRange().getValues().slice(1)
      .filter(r => formatCellDate(r[3]) === todayStr);
    if (todaySessions.length > 0) {
      const sessionRows = todaySessions.map(r => [r[0], formatCellTime(r[2]), r[4], r[5], r[6]]);
      dash.getRange(dRow, 1, sessionRows.length, 5).setValues(sessionRows).setBackground("#EBF5FB");
      dRow += sessionRows.length;
    } else {
      dash.getRange(dRow, 1).setValue("No sessions today."); dRow++;
    }
  }

  dRow += 1;
  dash.getRange(dRow, 1).setValue("⏳ PENDING VALIDATIONS").setFontWeight("bold").setBackground("#FFE0B2");
  dRow++;
  dash.getRange(dRow, 1, 1, 5).setValues([["Session","Code","Name","Role","Notes"]]).setFontWeight("bold");
  dRow++;

  if (roleLogSheet) {
    const pending = roleLogSheet.getDataRange().getValues().slice(1).filter(r => r[5] === "Pending");
    if (pending.length > 0) {
      dash.getRange(dRow, 1, pending.length, 5).setValues(pending.map(r => [r[0], r[2], r[3], r[4], r[8]])).setBackground("#FFF3E0");
      dRow += pending.length;
    } else {
      dash.getRange(dRow, 1).setValue("✅ Nothing pending.").setFontColor("#27AE60"); dRow++;
    }
  }

  dRow += 1;
  dash.getRange(dRow, 1).setValue("🏆 COIN LEADERBOARD").setFontWeight("bold").setBackground("#FFD700");
  dRow++;
  dash.getRange(dRow, 1, 1, 3).setValues([["Code","Name","Coins"]]).setFontWeight("bold");
  dRow++;

  if (coinsSheet) {
    const coinMap = {};
    coinsSheet.getDataRange().getValues().slice(1).forEach(r => {
      if (!coinMap[r[1]]) coinMap[r[1]] = { name: r[2], total: 0 };
      coinMap[r[1]].total++;
    });
    const top10 = Object.entries(coinMap).sort((a,b) => b[1].total - a[1].total).slice(0,10);
    if (top10.length > 0) {
      dash.getRange(dRow, 1, top10.length, 3).setValues(top10.map(([code, d]) => [code, d.name, d.total])).setBackground("#FFFDE7");
    }
  }

  Logger.log("✅ Dashboard refreshed.");
  SpreadsheetApp.getUi() && SpreadsheetApp.getUi().alert("✅ Dashboard updated in the Dashboard tab.");
}

// ─────────────────────────────────────────
// AI ANALYSIS via Claude API (optional)
// ─────────────────────────────────────────
function generateAIAnalysis(monthData) {
  if (!ANTHROPIC_API_KEY || ANTHROPIC_API_KEY === "YOUR_ANTHROPIC_API_KEY") {
    return "AI analysis unavailable — add your Anthropic API key to config.gs.";
  }

  const prompt = `You are an educational analyst reviewing a robotics center's monthly performance data.

Data for ${monthData.month}:
SESSIONS: ${monthData.totalSessions} sessions across ${monthData.classCount} classes
ATTENDANCE: Average ${monthData.avgAttendance}%
COMPREHENSION: Yellow ${monthData.yellowPct}% | Blue ${monthData.bluePct}% | Purple ${monthData.purplePct}%
COINS: ${monthData.totalCoins} total (${monthData.roleCoins} role, ${monthData.challengeCoins} challenge)
OBJECTIVES VERIFIED: ${monthData.objVerifiedPct}%
TOP PERFORMERS: ${monthData.topPerformers}
NEEDS ATTENTION: ${monthData.needsAttention}

Write a concise professional analysis (4-5 paragraphs) covering program health, learning progress, highlights, areas to improve, and recommendations. Warm professional tone.`;

  try {
    const response = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
      method: "post",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      payload: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }]
      })
    });
    const data = JSON.parse(response.getContentText());
    return data.content[0].text;
  } catch(e) {
    Logger.log("AI analysis error: " + e.message);
    return "AI analysis could not be generated: " + e.message;
  }
}

// ─────────────────────────────────────────
// MONTHLY REPORT GENERATION
// ─────────────────────────────────────────
function generateMonthlyReport() {
  const monthLabel   = getMonthLabel();
  const schedSheet   = ops(TABS.schedule);
  const studSheet    = ops(TABS.students);
  const attSheet     = ops(TABS.attendance);
  const roleLogSheet = rc(TABS.roleLog);
  const coinsSheet   = ensureCoinsTab();
  const objLogSheet  = curr(TABS.objectiveLog);
  if (!schedSheet || !studSheet || !roleLogSheet) { Logger.log("❌ Required sheets missing."); return; }

  const studData   = studSheet.getDataRange().getValues().slice(2);
  const attData    = attSheet ? attSheet.getDataRange().getValues().slice(1) : [];
  const logData    = roleLogSheet.getDataRange().getValues().slice(1);
  const coinsData  = coinsSheet ? coinsSheet.getDataRange().getValues().slice(1) : [];
  const objLogData = objLogSheet ? objLogSheet.getDataRange().getValues().slice(1) : [];

  const now        = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const inMonth    = d => { const date = new Date(d); return date >= monthStart && date <= monthEnd; };

  const monthLog   = logData.filter(r => inMonth(r[7]));
  const monthCoins = coinsData.filter(r => inMonth(r[0]));
  const monthAtt   = attData.filter(r => inMonth(r[0]));
  const monthObj   = objLogData.filter(r => inMonth(r[0]));

  const totalSessions  = [...new Set(monthLog.map(r => r[0]))].length;
  const classCount     = [...new Set(monthLog.map(r => r[1]))].length;
  const totalCoins     = monthCoins.length;
  const roleCoins      = monthCoins.filter(r => r[4] === "Role").length;
  const challengeCoins = monthCoins.filter(r => r[4] === "Challenge").length;
  const avgAttendance  = monthAtt.length > 0
    ? Math.round(monthAtt.filter(r => r[5] === "Present").length / monthAtt.length * 100) : 0;

  let yellow = 0, blue = 0, purple = 0;
  monthLog.filter(r => r[4] === "🔢 Mathematician" && r[5] === true && r[8]).forEach(r => {
    yellow += (r[8].match(/Y:(\d+)/)||[,0])[1]|0;
    blue   += (r[8].match(/B:(\d+)/)||[,0])[1]|0;
    purple += (r[8].match(/P:(\d+)/)||[,0])[1]|0;
  });
  const compTotal  = yellow + blue + purple;
  const yellowPct  = compTotal > 0 ? Math.round(yellow/compTotal*100) : 0;
  const bluePct    = compTotal > 0 ? Math.round(blue/compTotal*100) : 0;
  const purplePct  = compTotal > 0 ? Math.round(purple/compTotal*100) : 0;

  const objVerified    = monthObj.filter(r => r[8] === true).length;
  const objVerifiedPct = monthObj.length > 0 ? Math.round(objVerified/monthObj.length*100) : 0;

  const coinMap = {};
  monthCoins.forEach(r => {
    if (!coinMap[r[1]]) coinMap[r[1]] = { name: r[2], cls: r[3], total: 0 };
    coinMap[r[1]].total++;
  });
  const topPerformers = Object.entries(coinMap).sort((a,b) => b[1].total - a[1].total)
    .slice(0,3).map(([,d]) => d.name + " (" + d.total + ")").join(", ") || "None yet";

  const needsAttention = (() => {
    const yMap = {};
    monthLog.filter(r => r[4] === "🔢 Mathematician" && r[8]).forEach(r => {
      const y = (r[8].match(/Y:(\d+)/)||[,0])[1]|0;
      if (y > 2) { if (!yMap[r[1]]) yMap[r[1]] = 0; yMap[r[1]] += y; }
    });
    return Object.entries(yMap).sort((a,b) => b[1]-a[1]).slice(0,3).map(([cls]) => cls).join(", ") || "None identified";
  })();

  const aiAnalysis = generateAIAnalysis({
    month: monthLabel, totalSessions, classCount, avgAttendance,
    yellowPct, bluePct, purplePct, totalCoins, roleCoins, challengeCoins,
    objVerifiedPct, topPerformers, needsAttention
  });

  const doc  = DocumentApp.create("Mindcraft Monthly Report — " + monthLabel);
  const body = doc.getBody();

  const title = body.insertParagraph(0, "MINDCRAFT MONTHLY REPORT");
  title.setHeading(DocumentApp.ParagraphHeading.TITLE);
  title.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendParagraph(monthLabel).setHeading(DocumentApp.ParagraphHeading.HEADING2).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendParagraph("Generated: " + now.toLocaleString()).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendHorizontalRule();

  body.appendParagraph("1. Executive Summary").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph("Sessions: " + totalSessions + " | Classes: " + classCount + " | Avg Attendance: " + avgAttendance + "% | Coins: " + totalCoins);

  body.appendParagraph("2. Attendance").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  const attClasses = [...new Set(monthAtt.map(r => r[2]))];
  attClasses.forEach(cls => {
    const clsAtt  = monthAtt.filter(r => r[2] === cls);
    const present = clsAtt.filter(r => r[5] === "Present").length;
    body.appendParagraph(cls + ": " + present + "/" + clsAtt.length + " (" + Math.round(present/clsAtt.length*100) + "%)");
  });
  if (attClasses.length === 0) body.appendParagraph("No attendance data this month.");

  body.appendParagraph("3. Comprehension Trends (Y/B/P)").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph("🟨 Need practice: " + yellow + " (" + yellowPct + "%) | 🟦 Understand: " + blue + " (" + bluePct + "%) | 🟪 Can teach: " + purple + " (" + purplePct + "%)");

  body.appendParagraph("4. Role Completion").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  [...new Set(monthLog.map(r => r[2]))].forEach(code => {
    const student = studData.find(r => r[0] === code);
    const roles   = monthLog.filter(r => r[2] === code && r[5] === true).map(r => r[4]);
    if (roles.length > 0) body.appendParagraph((student ? student[1] : code) + " (" + code + "): " + roles.join(", "));
  });

  body.appendParagraph("5. Coin Summary").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph("Total: " + totalCoins + " (" + roleCoins + " role, " + challengeCoins + " challenge)");
  Object.entries(coinMap).sort((a,b) => b[1].total - a[1].total).forEach(([code, d]) => {
    body.appendParagraph(d.name + " (" + code + ") — " + d.total + " coins");
  });

  body.appendParagraph("6. Objectives Verification").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph("Overall: " + objVerifiedPct + "% (" + objVerified + "/" + monthObj.length + ")");
  ["C1","C2","C3"].forEach(cLevel => {
    const lvl = monthObj.filter(r => r[5] === cLevel);
    if (lvl.length === 0) return;
    const v = lvl.filter(r => r[8] === true).length;
    body.appendParagraph(cLevel + ": " + v + "/" + lvl.length + " (" + Math.round(v/lvl.length*100) + "%)");
  });

  body.appendParagraph("7. Analysis & Recommendations").setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(aiAnalysis);

  doc.saveAndClose();
  const reportUrl = doc.getUrl();

  try {
    if (MANAGER.driveFolderId && MANAGER.driveFolderId !== "YOUR_MONTHLY_REPORTS_FOLDER_ID") {
      const folder = DriveApp.getFolderById(MANAGER.driveFolderId);
      const file   = DriveApp.getFileById(doc.getId());
      folder.addFile(file);
      DriveApp.getRootFolder().removeFile(file);
    }
  } catch(e) { Logger.log("Drive folder error: " + e.message); }

  try {
    if (MANAGER.email && MANAGER.email !== "manager@email.com") {
      const pdf = DriveApp.getFileById(doc.getId()).getAs("application/pdf");
      GmailApp.sendEmail(MANAGER.email,
        "Mindcraft Monthly Report — " + monthLabel,
        "Please find attached the monthly report for " + monthLabel + ".\n\nBest regards,\nMindcraft Team",
        { attachments: [pdf], name: "Mindcraft Bot" }
      );
    }
  } catch(e) { Logger.log("Email error: " + e.message); }

  sendSlackMessage(SLACK.channels.reports,
    "📋 *Monthly Report — " + monthLabel + "*\n" +
    "Sessions: " + totalSessions + " | Attendance: " + avgAttendance + "% | Coins: " + totalCoins + "\n🔗 " + reportUrl
  );

  SpreadsheetApp.getUi() && SpreadsheetApp.getUi().alert("✅ Report generated! Check #reports in Slack.");
}

// ─────────────────────────────────────────
// MONTHLY ARCHIVE
// ─────────────────────────────────────────
function archiveMonthlyData() {
  const archSS      = SpreadsheetApp.openById(SHEET_IDS.archive);
  const monthLabel  = getMonthLabel();
  const archTabName = "Archive-" + monthLabel;

  if (archSS.getSheetByName(archTabName)) {
    SpreadsheetApp.getUi() && SpreadsheetApp.getUi().alert("⚠️ Archive for " + monthLabel + " already exists.");
    return;
  }

  const archTab    = archSS.insertSheet(archTabName);
  const now        = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const inMonth    = d => { const date = new Date(d); return date >= monthStart && date <= monthEnd; };
  let archRow = 1;

  const roleLogSheet = rc(TABS.roleLog);
  if (roleLogSheet) {
    const logData   = roleLogSheet.getDataRange().getValues();
    const headers   = logData[0];
    const monthData = logData.slice(1).filter(r => inMonth(r[7]));
    if (monthData.length > 0) {
      archTab.getRange(archRow, 1).setValue("ROLE LOG").setFontWeight("bold").setBackground("#4ECDC4");
      archRow++;
      archTab.getRange(archRow, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
      archRow++;
      archTab.getRange(archRow, 1, monthData.length, headers.length).setValues(monthData);
      archRow += monthData.length + 2;

      const remaining = [logData[0], ...logData.slice(1).filter(r => !inMonth(r[7]))];
      roleLogSheet.clearContents();
      roleLogSheet.getRange(1, 1, remaining.length, remaining[0].length).setValues(remaining);
    }
  }

  const coinsSheet = rc(TABS.coins);
  if (coinsSheet) {
    const coinsData  = coinsSheet.getDataRange().getValues();
    const headers    = coinsData[0];
    const monthCoins = coinsData.slice(1).filter(r => inMonth(r[0]));
    if (monthCoins.length > 0) {
      archTab.getRange(archRow, 1).setValue("COINS").setFontWeight("bold").setBackground("#FFD700");
      archRow++;
      archTab.getRange(archRow, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
      archRow++;
      archTab.getRange(archRow, 1, monthCoins.length, headers.length).setValues(monthCoins);
    }
  }

  sendSlackMessage(SLACK.channels.reports,
    "🗄 *Data archived for " + monthLabel + "*\n" +
    "Ready for " + Utilities.formatDate(new Date(now.getFullYear(), now.getMonth()+1, 1), getCalendarTz(), "MMMM yyyy")
  );

  SpreadsheetApp.getUi() && SpreadsheetApp.getUi().alert("✅ Archive complete for " + monthLabel + "!");
}

// ─────────────────────────────────────────
// MONTH END ROUTINE (auto-triggered daily)
// ─────────────────────────────────────────
function monthEndRoutine() {
  const now      = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  if (tomorrow.getMonth() !== now.getMonth()) {
    generateMonthlyReport();
    Utilities.sleep(30000);
    archiveMonthlyData();
  }
}

// ─────────────────────────────────────────
// SLACK
// ─────────────────────────────────────────
function sendSlackMessage(channel, text) {
  const webhookUrl = SLACK.webhookUrl;
  if (!webhookUrl || webhookUrl === "YOUR_SLACK_WEBHOOK_URL") return;
  try {
    UrlFetchApp.fetch(webhookUrl, {
      method: "post", contentType: "application/json",
      payload: JSON.stringify({ channel, text })
    });
  } catch(e) { Logger.log("Slack error: " + e.message); }
}

// ─────────────────────────────────────────
// TASK LOGGER
// ─────────────────────────────────────────
function logTask(taskText, dueDate) {
  const taskSheet = rc(TABS.tasks);
  if (!taskSheet) return;
  if (taskSheet.getLastRow() === 0) {
    taskSheet.getRange("A1:D1").setValues([["Task","Due Date","Status","Created"]]);
  }
  taskSheet.appendRow([taskText, dueDate || "", "Pending", new Date()]);
  sendSlackMessage(SLACK.channels.tasks, "✅ Task: *" + taskText + "*" + (dueDate ? " (due: " + dueDate + ")" : ""));
}
