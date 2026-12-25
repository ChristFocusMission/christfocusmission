/**
 * Christ Focus Mission · King David Music Class attendance tracker
 * Static GitHub Pages app with localStorage persistence and CSV/JSON backup.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "christfocusmission_kingdavid_attendance_v1";
  const STATUSES = ["present", "absent", "late", "excused"];

  const state = {
    students: [],
    sessions: [],
    draft: {
      date: "",
      note: "",
      records: {}
    }
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function todayISO() {
    const d = new Date();
    const z = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }

  function monthISO(dateStr) {
    return (dateStr || "").slice(0, 7);
  }

  function formatDate(dateStr) {
    if (!dateStr) return "";
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }

  function instrumentGrade(student) {
    const parts = [student.instrument, student.grade].filter(Boolean);
    return parts.length ? parts.join(" – ") : "—";
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function csvEscape(value) {
    const s = String(value ?? "");
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type: type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove("show"), 2400);
  }

  function emptyStore() {
    return { version: 1, students: [], sessions: [] };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStore();
      const parsed = JSON.parse(raw);
      return normalizeStore(parsed);
    } catch (err) {
      console.warn("Could not read attendance records:", err);
      return emptyStore();
    }
  }

  function normalizeStore(data) {
    const store = emptyStore();
    if (!data || typeof data !== "object") return store;
    store.students = Array.isArray(data.students) ? data.students.map(normalizeStudent).filter(Boolean) : [];
    store.sessions = Array.isArray(data.sessions) ? data.sessions.map(normalizeSession).filter(Boolean) : [];
    store.sessions.sort((a, b) => b.date.localeCompare(a.date));
    return store;
  }

  function normalizeStudent(student) {
    if (!student || typeof student !== "object") return null;
    const name = String(student.name || "").trim();
    if (!name) return null;
    return {
      id: String(student.id || uid("stu")),
      name: name,
      instrument: String(student.instrument || "").trim(),
      grade: String(student.grade || "").trim(),
      parentName: String(student.parentName || "").trim(),
      phone: String(student.phone || "").trim(),
      notes: String(student.notes || "").trim(),
      archived: Boolean(student.archived),
      createdAt: student.createdAt || new Date().toISOString(),
      updatedAt: student.updatedAt || new Date().toISOString()
    };
  }

  function normalizeSession(session) {
    if (!session || typeof session !== "object" || !session.date) return null;
    const records = {};
    const source = session.records && typeof session.records === "object" ? session.records : {};
    Object.keys(source).forEach((studentId) => {
      const rec = source[studentId] || {};
      const status = STATUSES.includes(rec.status) ? rec.status : "";
      if (!status) return;
      records[studentId] = {
        status: status,
        note: String(rec.note || "").trim()
      };
    });
    return {
      id: String(session.id || uid("ses")),
      date: String(session.date),
      note: String(session.note || "").trim(),
      records: records,
      savedAt: session.savedAt || new Date().toISOString()
    };
  }

  function saveStore() {
    const payload = {
      version: 1,
      students: state.students,
      sessions: state.sessions
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function activeStudents() {
    return state.students.filter((s) => !s.archived).sort((a, b) => a.name.localeCompare(b.name));
  }

  function studentById(id) {
    return state.students.find((s) => s.id === id) || null;
  }

  function sessionByDate(date) {
    return state.sessions.find((s) => s.date === date) || null;
  }

  function filteredSessions() {
    const month = els.historyMonth.value;
    const studentId = els.historyStudent.value;
    return state.sessions.filter((session) => {
      if (month && monthISO(session.date) !== month) return false;
      if (studentId && !session.records[studentId]) return false;
      return true;
    });
  }

  function attendanceStats(studentId, sessions) {
    const counts = { present: 0, late: 0, absent: 0, excused: 0, marked: 0 };
    sessions.forEach((session) => {
      const rec = session.records[studentId];
      if (!rec) return;
      counts.marked += 1;
      counts[rec.status] += 1;
    });
    const eligible = counts.present + counts.late + counts.absent;
    const attended = counts.present + counts.late;
    const percent = eligible ? Math.round((attended / eligible) * 100) : null;
    return { ...counts, eligible, attended, percent };
  }

  function pctClass(percent) {
    if (percent === null) return "";
    if (percent >= 85) return "good";
    if (percent >= 70) return "mid";
    return "low";
  }

  function setTab(name) {
    document.querySelectorAll(".tab").forEach((tab) => {
      const selected = tab.id === "tab-" + name;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === "panel-" + name);
    });
    if (name === "attendance") renderAttendance();
    if (name === "history") renderHistory();
    if (name === "roster") renderRoster();
  }

  function renderRoster() {
    const query = els.rosterSearch.value.trim().toLowerCase();
    const filter = els.rosterFilter.value;
    const rows = state.students
      .filter((student) => {
        if (filter === "active" && student.archived) return false;
        if (filter === "archived" && !student.archived) return false;
        if (!query) return true;
        const hay = [student.name, student.instrument, student.grade, student.parentName, student.phone, student.notes]
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    els.rosterBody.innerHTML = rows.map((student) => {
      return (
        "<tr>" +
          "<td data-label='Student'>" + escapeHtml(student.name) + (student.notes ? "<div class='muted'>" + escapeHtml(student.notes) + "</div>" : "") + "</td>" +
          "<td data-label='Instrument / Grade'>" + escapeHtml(instrumentGrade(student)) + "</td>" +
          "<td data-label='Parent / Guardian'>" + escapeHtml(student.parentName || "—") + "</td>" +
          "<td data-label='Phone'>" + escapeHtml(student.phone || "—") + "</td>" +
          "<td data-label='Status'><span class='badge " + (student.archived ? "badge-archived" : "badge-active") + "'>" + (student.archived ? "Archived" : "Active") + "</span></td>" +
          "<td data-label='Actions'><div class='row-actions'>" +
            "<button class='btn btn-ghost btn-sm' type='button' data-edit='" + escapeHtml(student.id) + "'>Edit</button>" +
            (student.archived
              ? "<button class='btn btn-ghost btn-sm' type='button' data-restore='" + escapeHtml(student.id) + "'>Restore</button>" +
                "<button class='btn btn-danger btn-sm' type='button' data-remove='" + escapeHtml(student.id) + "'>Remove</button>"
              : "<button class='btn btn-ghost btn-sm' type='button' data-archive='" + escapeHtml(student.id) + "'>Archive</button>") +
          "</div></td>" +
        "</tr>"
      );
    }).join("");

    const empty = rows.length === 0;
    els.rosterEmpty.classList.toggle("hidden", !empty);
    els.rosterBody.closest("table").classList.toggle("hidden", empty);
  }

  function openStudentModal(student) {
    els.studentModalTitle.textContent = student ? "Edit student" : "Add student";
    els.studentId.value = student ? student.id : "";
    els.studentName.value = student ? student.name : "";
    els.studentInstrument.value = student ? student.instrument : "Electronic Keyboard";
    els.studentGrade.value = student ? student.grade : "";
    els.studentParent.value = student ? student.parentName : "";
    els.studentPhone.value = student ? student.phone : "";
    els.studentNotes.value = student ? student.notes : "";
    els.studentModal.classList.add("open");
    els.studentName.focus();
  }

  function closeStudentModal() {
    els.studentModal.classList.remove("open");
    els.studentForm.reset();
  }

  function saveStudent(event) {
    event.preventDefault();
    const name = els.studentName.value.trim();
    if (!name) {
      toast("Student name is required.");
      return;
    }
    const payload = {
      name: name,
      instrument: els.studentInstrument.value.trim(),
      grade: els.studentGrade.value.trim(),
      parentName: els.studentParent.value.trim(),
      phone: els.studentPhone.value.trim(),
      notes: els.studentNotes.value.trim(),
      updatedAt: new Date().toISOString()
    };
    const id = els.studentId.value;
    if (id) {
      const student = studentById(id);
      if (!student) return;
      Object.assign(student, payload);
      toast("Student updated.");
    } else {
      state.students.push({
        id: uid("stu"),
        archived: false,
        createdAt: new Date().toISOString(),
        ...payload
      });
      toast("Student added.");
    }
    saveStore();
    closeStudentModal();
    renderRoster();
    fillStudentFilter();
    loadDraftForDate(els.sessionDate.value || todayISO());
  }

  function archiveStudent(id) {
    const student = studentById(id);
    if (!student) return;
    if (!confirm("Archive " + student.name + "? They will be hidden from new attendance sheets, and past records will stay.")) return;
    student.archived = true;
    student.updatedAt = new Date().toISOString();
    saveStore();
    renderRoster();
    loadDraftForDate(els.sessionDate.value || todayISO());
    toast("Student archived.");
  }

  function restoreStudent(id) {
    const student = studentById(id);
    if (!student) return;
    student.archived = false;
    student.updatedAt = new Date().toISOString();
    saveStore();
    renderRoster();
    loadDraftForDate(els.sessionDate.value || todayISO());
    toast("Student restored.");
  }

  function removeStudent(id) {
    const student = studentById(id);
    if (!student) return;
    if (!confirm("Remove " + student.name + " permanently? Past attendance marks for this student will also be deleted.")) return;
    state.students = state.students.filter((s) => s.id !== id);
    state.sessions.forEach((session) => {
      delete session.records[id];
    });
    saveStore();
    renderRoster();
    fillStudentFilter();
    loadDraftForDate(els.sessionDate.value || todayISO());
    toast("Student removed.");
  }

  function loadDraftForDate(date) {
    const existing = sessionByDate(date);
    const records = {};
    activeStudents().forEach((student) => {
      const saved = existing && existing.records[student.id];
      records[student.id] = {
        status: saved ? saved.status : "",
        note: saved ? saved.note : ""
      };
    });
    state.draft = {
      date: date,
      note: existing ? existing.note : "",
      records: records
    };
    els.sessionNote.value = state.draft.note;
  }

  function renderAttendance() {
    const students = activeStudents();
    els.attendanceEmpty.classList.toggle("hidden", students.length > 0);
    els.attendanceList.innerHTML = students.map((student) => {
      const rec = state.draft.records[student.id] || { status: "", note: "" };
      const buttons = STATUSES.map((status) => {
        const label = status.charAt(0).toUpperCase() + status.slice(1);
        return "<button class='status-btn" + (rec.status === status ? " on" : "") + "' type='button' data-student='" + escapeHtml(student.id) + "' data-status='" + status + "'>" + label + "</button>";
      }).join("");
      return (
        "<article class='student-card'>" +
          "<div class='student-head'>" +
            "<div><h3>" + escapeHtml(student.name) + "</h3><div class='muted'>" + escapeHtml(instrumentGrade(student)) + "</div></div>" +
            "<span class='badge badge-" + (rec.status || "unmarked") + "'>" + (rec.status ? rec.status : "Unmarked") + "</span>" +
          "</div>" +
          "<div class='status-row'>" + buttons + "</div>" +
          "<div class='session-note'>" +
            "<label for='note-" + escapeHtml(student.id) + "'>Student note (optional)</label>" +
            "<input id='note-" + escapeHtml(student.id) + "' type='text' maxlength='160' data-note='" + escapeHtml(student.id) + "' value='" + escapeHtml(rec.note) + "' placeholder='e.g. Left early, forgot book'>" +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  function markStatus(studentId, status) {
    if (!state.draft.records[studentId]) state.draft.records[studentId] = { status: "", note: "" };
    state.draft.records[studentId].status = status;
    renderAttendance();
  }

  function markAllPresent() {
    activeStudents().forEach((student) => {
      if (!state.draft.records[student.id]) state.draft.records[student.id] = { status: "", note: "" };
      state.draft.records[student.id].status = "present";
    });
    renderAttendance();
  }

  function saveAttendance() {
    const date = els.sessionDate.value;
    if (!date) {
      toast("Choose a class date.");
      return;
    }
    const students = activeStudents();
    if (!students.length) {
      toast("Add students before saving attendance.");
      return;
    }
    const unmarked = students.filter((student) => !(state.draft.records[student.id] && state.draft.records[student.id].status));
    if (unmarked.length) {
      toast("Mark every student before saving. " + unmarked.length + " still unmarked.");
      return;
    }
    const records = {};
    students.forEach((student) => {
      records[student.id] = {
        status: state.draft.records[student.id].status,
        note: (state.draft.records[student.id].note || "").trim()
      };
    });
    const existing = sessionByDate(date);
    if (existing) {
      existing.note = els.sessionNote.value.trim();
      existing.records = { ...existing.records, ...records };
      existing.savedAt = new Date().toISOString();
    } else {
      state.sessions.push({
        id: uid("ses"),
        date: date,
        note: els.sessionNote.value.trim(),
        records: records,
        savedAt: new Date().toISOString()
      });
    }
    state.sessions.sort((a, b) => b.date.localeCompare(a.date));
    saveStore();
    toast("Attendance saved for " + formatDate(date) + ".");
  }

  function fillStudentFilter() {
    const current = els.historyStudent.value;
    const options = ['<option value="">All students</option>'].concat(
      state.students
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((student) => "<option value='" + escapeHtml(student.id) + "'>" + escapeHtml(student.name) + (student.archived ? " (archived)" : "") + "</option>")
    );
    els.historyStudent.innerHTML = options.join("");
    if ([...els.historyStudent.options].some((opt) => opt.value === current)) {
      els.historyStudent.value = current;
    }
  }

  function renderHistory() {
    fillStudentFilter();
    const sessions = filteredSessions();
    const studentId = els.historyStudent.value;
    const students = state.students
      .filter((student) => !studentId || student.id === studentId)
      .sort((a, b) => a.name.localeCompare(b.name));

    const totalClasses = sessions.length;
    const activeCount = activeStudents().length;
    let presentMarks = 0;
    let eligibleMarks = 0;
    students.forEach((student) => {
      const stats = attendanceStats(student.id, sessions);
      presentMarks += stats.attended;
      eligibleMarks += stats.eligible;
    });
    const overall = eligibleMarks ? Math.round((presentMarks / eligibleMarks) * 100) + "%" : "—";

    els.historyStats.innerHTML =
      "<div class='stat'><b>" + totalClasses + "</b><span>Classes held</span></div>" +
      "<div class='stat'><b>" + activeCount + "</b><span>Active students</span></div>" +
      "<div class='stat'><b>" + state.students.filter((s) => s.archived).length + "</b><span>Archived students</span></div>" +
      "<div class='stat'><b>" + overall + "</b><span>Overall attendance</span></div>";

    els.summaryBody.innerHTML = students.map((student) => {
      const stats = attendanceStats(student.id, sessions);
      const pct = stats.percent === null ? "—" : stats.percent + "%";
      return (
        "<tr>" +
          "<td data-label='Student'>" + escapeHtml(student.name) + "<div class='muted'>" + escapeHtml(instrumentGrade(student)) + "</div></td>" +
          "<td data-label='Present'>" + stats.present + "</td>" +
          "<td data-label='Late'>" + stats.late + "</td>" +
          "<td data-label='Absent'>" + stats.absent + "</td>" +
          "<td data-label='Excused'>" + stats.excused + "</td>" +
          "<td data-label='Attendance'><span class='pct " + pctClass(stats.percent) + "'>" + pct + "</span></td>" +
        "</tr>"
      );
    }).join("");

    const noSummary = students.length === 0;
    els.summaryEmpty.classList.toggle("hidden", !noSummary);
    els.summaryBody.closest("table").classList.toggle("hidden", noSummary);

    els.sessionLog.innerHTML = sessions.map((session) => {
      const marks = Object.keys(session.records).map((id) => {
        const student = studentById(id);
        const rec = session.records[id];
        const name = student ? student.name : "Removed student";
        return "<tr><td>" + escapeHtml(name) + "</td><td><span class='badge badge-" + rec.status + "'>" + rec.status + "</span></td><td class='muted'>" + escapeHtml(rec.note || "—") + "</td></tr>";
      }).join("");
      const counts = { present: 0, absent: 0, late: 0, excused: 0 };
      Object.values(session.records).forEach((rec) => { counts[rec.status] += 1; });
      return (
        "<details class='card session-item'>" +
          "<summary><span>" + escapeHtml(formatDate(session.date)) + "</span><span class='muted'>" +
            counts.present + " present · " + counts.late + " late · " + counts.absent + " absent · " + counts.excused + " excused" +
          "</span></summary>" +
          (session.note ? "<p class='help'>" + escapeHtml(session.note) + "</p>" : "") +
          "<div class='table-wrap'><table><thead><tr><th>Student</th><th>Status</th><th>Note</th></tr></thead><tbody>" + marks + "</tbody></table></div>" +
          "<div class='row-actions' style='margin-top:12px'>" +
            "<button class='btn btn-ghost btn-sm' type='button' data-open-session='" + escapeHtml(session.date) + "'>Edit this class</button>" +
            "<button class='btn btn-danger btn-sm' type='button' data-delete-session='" + escapeHtml(session.id) + "'>Delete session</button>" +
          "</div>" +
        "</details>"
      );
    }).join("");
    els.sessionsEmpty.classList.toggle("hidden", sessions.length > 0);
  }

  function deleteSession(id) {
    const session = state.sessions.find((s) => s.id === id);
    if (!session) return;
    if (!confirm("Delete the attendance session for " + formatDate(session.date) + "?")) return;
    state.sessions = state.sessions.filter((s) => s.id !== id);
    saveStore();
    if (els.sessionDate.value === session.date) loadDraftForDate(session.date);
    renderHistory();
    toast("Session deleted.");
  }

  function exportCsv() {
    const lines = [];
    lines.push(["Christ Focus Mission", "King David Music Class attendance"].map(csvEscape).join(","));
    lines.push(["Exported", new Date().toISOString()].map(csvEscape).join(","));
    lines.push("");
    lines.push(["Student roster"].map(csvEscape).join(","));
    lines.push(["Student name", "Instrument", "Grade", "Parent / Guardian", "Phone", "Notes", "Status"].map(csvEscape).join(","));
    state.students.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((student) => {
      lines.push([
        student.name,
        student.instrument,
        student.grade,
        student.parentName,
        student.phone,
        student.notes,
        student.archived ? "Archived" : "Active"
      ].map(csvEscape).join(","));
    });
    lines.push("");
    lines.push(["Attendance log"].map(csvEscape).join(","));
    lines.push(["Date", "Student name", "Instrument / Grade", "Status", "Student note", "Session note"].map(csvEscape).join(","));
    state.sessions.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((session) => {
      Object.keys(session.records).forEach((id) => {
        const student = studentById(id);
        const rec = session.records[id];
        lines.push([
          session.date,
          student ? student.name : "Removed student",
          student ? instrumentGrade(student) : "",
          rec.status,
          rec.note,
          session.note
        ].map(csvEscape).join(","));
      });
    });
    lines.push("");
    lines.push(["Attendance summary"].map(csvEscape).join(","));
    lines.push(["Student name", "Present", "Late", "Absent", "Excused", "Attendance %"].map(csvEscape).join(","));
    state.students.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((student) => {
      const stats = attendanceStats(student.id, state.sessions);
      lines.push([
        student.name,
        stats.present,
        stats.late,
        stats.absent,
        stats.excused,
        stats.percent === null ? "" : stats.percent
      ].map(csvEscape).join(","));
    });
    downloadFile("king-david-music-class-attendance-" + todayISO() + ".csv", lines.join("\n"), "text/csv;charset=utf-8");
    toast("CSV exported.");
  }

  function exportJson() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      organisation: "Christ Focus Mission",
      className: "King David Music Class",
      students: state.students,
      sessions: state.sessions
    };
    downloadFile("king-david-music-class-backup-" + todayISO() + ".json", JSON.stringify(payload, null, 2), "application/json");
    toast("JSON backup exported.");
  }

  function importJson() {
    const file = els.importJson.files && els.importJson.files[0];
    if (!file) {
      toast("Choose a JSON backup file first.");
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const store = normalizeStore(parsed);
        if (!store.students.length && !store.sessions.length) {
          toast("That file does not contain roster or attendance records.");
          return;
        }
        if (!confirm("Import this backup and replace the records currently stored in this browser?")) return;
        state.students = store.students;
        state.sessions = store.sessions;
        saveStore();
        loadDraftForDate(els.sessionDate.value || todayISO());
        renderRoster();
        renderHistory();
        toast("Backup imported.");
      } catch (err) {
        toast("Could not read that backup file.");
      }
    };
    reader.readAsText(file);
  }

  function bind() {
    els.toast = $("toast");
    els.rosterSearch = $("roster-search");
    els.rosterFilter = $("roster-filter");
    els.rosterBody = $("roster-body");
    els.rosterEmpty = $("roster-empty");
    els.studentModal = $("student-modal");
    els.studentForm = $("student-form");
    els.studentModalTitle = $("student-modal-title");
    els.studentId = $("student-id");
    els.studentName = $("student-name");
    els.studentInstrument = $("student-instrument");
    els.studentGrade = $("student-grade");
    els.studentParent = $("student-parent");
    els.studentPhone = $("student-phone");
    els.studentNotes = $("student-notes");
    els.sessionDate = $("session-date");
    els.sessionNote = $("session-note");
    els.attendanceList = $("attendance-list");
    els.attendanceEmpty = $("attendance-empty");
    els.historyMonth = $("history-month");
    els.historyStudent = $("history-student");
    els.historyStats = $("history-stats");
    els.summaryBody = $("summary-body");
    els.summaryEmpty = $("summary-empty");
    els.sessionLog = $("session-log");
    els.sessionsEmpty = $("sessions-empty");
    els.importJson = $("import-json");

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => setTab(tab.id.replace("tab-", "")));
    });

    $("btn-add-student").addEventListener("click", () => openStudentModal(null));
    $("btn-cancel-student").addEventListener("click", closeStudentModal);
    els.studentForm.addEventListener("submit", saveStudent);
    els.studentModal.addEventListener("click", (event) => {
      if (event.target === els.studentModal) closeStudentModal();
    });
    els.rosterSearch.addEventListener("input", renderRoster);
    els.rosterFilter.addEventListener("change", renderRoster);
    els.rosterBody.addEventListener("click", (event) => {
      const edit = event.target.closest("[data-edit]");
      const archive = event.target.closest("[data-archive]");
      const restore = event.target.closest("[data-restore]");
      const remove = event.target.closest("[data-remove]");
      if (edit) openStudentModal(studentById(edit.getAttribute("data-edit")));
      if (archive) archiveStudent(archive.getAttribute("data-archive"));
      if (restore) restoreStudent(restore.getAttribute("data-restore"));
      if (remove) removeStudent(remove.getAttribute("data-remove"));
    });

    els.sessionDate.addEventListener("change", () => {
      loadDraftForDate(els.sessionDate.value);
      renderAttendance();
    });
    $("btn-mark-all-present").addEventListener("click", markAllPresent);
    $("btn-save-attendance").addEventListener("click", saveAttendance);
    els.attendanceList.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-status]");
      if (!btn) return;
      markStatus(btn.getAttribute("data-student"), btn.getAttribute("data-status"));
    });
    els.attendanceList.addEventListener("input", (event) => {
      const input = event.target.closest("[data-note]");
      if (!input) return;
      const id = input.getAttribute("data-note");
      if (!state.draft.records[id]) state.draft.records[id] = { status: "", note: "" };
      state.draft.records[id].note = input.value;
    });

    els.historyMonth.addEventListener("change", renderHistory);
    els.historyStudent.addEventListener("change", renderHistory);
    $("btn-clear-filters").addEventListener("click", () => {
      els.historyMonth.value = "";
      els.historyStudent.value = "";
      renderHistory();
    });
    els.sessionLog.addEventListener("click", (event) => {
      const open = event.target.closest("[data-open-session]");
      const del = event.target.closest("[data-delete-session]");
      if (open) {
        els.sessionDate.value = open.getAttribute("data-open-session");
        loadDraftForDate(els.sessionDate.value);
        setTab("attendance");
      }
      if (del) deleteSession(del.getAttribute("data-delete-session"));
    });

    $("btn-export-csv").addEventListener("click", exportCsv);
    $("btn-export-json").addEventListener("click", exportJson);
    $("btn-import-json").addEventListener("click", importJson);

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && els.studentModal.classList.contains("open")) closeStudentModal();
    });
  }

  function canonicalizePath() {
    const path = location.pathname;
    if (path.endsWith("/index.html")) {
      history.replaceState(null, "", path.replace(/\/index\.html$/, "/") + location.search + location.hash);
    }
  }

  function init() {
    bind();
    canonicalizePath();
    const store = loadStore();
    state.students = store.students;
    state.sessions = store.sessions;
    els.sessionDate.value = todayISO();
    loadDraftForDate(els.sessionDate.value);
    renderRoster();
    fillStudentFilter();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
