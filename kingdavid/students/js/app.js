/**
 * Christ Focus Mission · King David Music Class attendance, fees, and progress tracker
 * Static GitHub Pages app with localStorage persistence and CSV/JSON backup.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "christfocusmission_kingdavid_attendance_v1";
  const STORE_VERSION = 4;
  const STATUSES = ["present", "absent", "late", "excused"];
  const PAYMENT_METHODS = ["UPI", "Cash", "Bank Transfer"];
  const RATINGS = ["needs-practice", "improving", "good", "mastered"];
  const FEE_TYPES = ["monthly", "registration", "exam", "other"];
  const INSTRUMENTS = ["Electronic Keyboard", "Piano", "Drums", "Guitar", "Singing", "Flute", "Violin", "Ukulele"];
  const CUSTOM_INSTRUMENT = "__custom__";
  const PAGE_TITLES = {
    roster: "Student Roster",
    attendance: "Take Attendance",
    history: "History & Summary",
    fees: "Fees",
    progress: "Progress Log",
    backup: "Backup"
  };

  const state = {
    students: [],
    sessions: [],
    fees: [],
    progress: [],
    draft: {
      date: "",
      note: "",
      records: {},
      lessons: {}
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

  function currentMonthISO() {
    return todayISO().slice(0, 7);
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

  function formatMonth(monthStr) {
    if (!monthStr) return "";
    const [y, m] = monthStr.split("-").map(Number);
    const dt = new Date(y, m - 1, 1);
    return dt.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  }

  function parseAmount(value) {
    if (value === "" || value === null || value === undefined) return null;
    const n = Number(String(value).replace(/,/g, "").trim());
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(n * 100) / 100;
  }

  function formatINR(amount) {
    const n = Number(amount || 0);
    return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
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
    return { version: STORE_VERSION, students: [], sessions: [], fees: [], progress: [] };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStore();
      const parsed = JSON.parse(raw);
      return normalizeStore(parsed);
    } catch (err) {
      console.warn("Could not read class records:", err);
      return emptyStore();
    }
  }

  function normalizeFeeType(value) {
    const raw = String(value || "").trim().toLowerCase().replace(/[_-]+/g, " ");
    if (raw === "registration" || raw === "registration fee") return "registration";
    if (raw === "exam" || raw === "exam fee") return "exam";
    if (raw === "other") return "other";
    if (raw === "monthly" || raw === "monthly fee" || raw === "month") return "monthly";
    return "monthly";
  }

  function feeTypeLabel(type) {
    if (type === "registration") return "Registration Fee";
    if (type === "exam") return "Exam Fee";
    if (type === "other") return "Other";
    return "Monthly Fee";
  }

  function normalizeStore(data) {
    const store = emptyStore();
    if (!data || typeof data !== "object") return store;
    store.students = Array.isArray(data.students) ? data.students.map(normalizeStudent).filter(Boolean) : [];
    store.sessions = Array.isArray(data.sessions) ? data.sessions.map(normalizeSession).filter(Boolean) : [];
    store.fees = Array.isArray(data.fees) ? data.fees.map(normalizeFee).filter(Boolean) : [];
    store.progress = Array.isArray(data.progress) ? data.progress.map(normalizeProgress).filter(Boolean) : [];
    store.sessions.sort((a, b) => b.date.localeCompare(a.date));
    store.fees.sort(compareFees);
    store.progress.sort((a, b) => b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId));
    return store;
  }

  function compareFees(a, b) {
    return b.month.localeCompare(a.month) || a.feeType.localeCompare(b.feeType) || a.studentId.localeCompare(b.studentId);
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
      monthlyFee: parseAmount(student.monthlyFee),
      registrationFee: parseAmount(student.registrationFee),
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

  function normalizeFee(fee) {
    if (!fee || typeof fee !== "object" || !fee.studentId) return null;
    const feeType = normalizeFeeType(fee.feeType || fee.type);
    const monthSource = fee.month || fee.paymentDate || "";
    const month = String(monthSource).slice(0, 7);
    if (!month && feeType !== "registration") return null;
    const amountPaid = parseAmount(fee.amountPaid);
    const amountDue = parseAmount(fee.amountDue);
    if (amountPaid === null && amountDue === null) return null;
    const method = PAYMENT_METHODS.includes(fee.method) ? fee.method : "";
    return {
      id: String(fee.id || uid("fee")),
      studentId: String(fee.studentId),
      month: month || currentMonthISO(),
      feeType: feeType,
      amountDue: amountDue === null ? 0 : amountDue,
      amountPaid: amountPaid === null ? 0 : amountPaid,
      paymentDate: String(fee.paymentDate || "").slice(0, 10),
      method: method,
      note: String(fee.note || "").trim(),
      updatedAt: fee.updatedAt || new Date().toISOString()
    };
  }

  function normalizeProgress(entry) {
    if (!entry || typeof entry !== "object" || !entry.studentId || !entry.date) return null;
    const taught = String(entry.taught || "").trim();
    const notes = String(entry.notes || "").trim();
    const rating = RATINGS.includes(entry.rating) ? entry.rating : "";
    if (!taught && !notes && !rating) return null;
    return {
      id: String(entry.id || uid("prg")),
      studentId: String(entry.studentId),
      date: String(entry.date).slice(0, 10),
      taught: taught,
      rating: rating,
      notes: notes,
      updatedAt: entry.updatedAt || new Date().toISOString()
    };
  }

  function saveStore() {
    const payload = {
      version: STORE_VERSION,
      students: state.students,
      sessions: state.sessions,
      fees: state.fees,
      progress: state.progress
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

  function feeRecord(studentId, month, feeType) {
    const type = normalizeFeeType(feeType);
    if (type === "registration") {
      return state.fees.find((fee) => fee.studentId === studentId && fee.feeType === "registration") || null;
    }
    return state.fees.find((fee) => fee.studentId === studentId && fee.month === month && fee.feeType === type) || null;
  }

  function progressForStudentDate(studentId, date) {
    return state.progress.find((entry) => entry.studentId === studentId && entry.date === date) || null;
  }

  function ratingLabel(rating) {
    if (rating === "needs-practice") return "Needs Practice";
    if (rating === "improving") return "Improving";
    if (rating === "good") return "Good";
    if (rating === "mastered") return "Mastered";
    return "Unrated";
  }

  function lessonHasContent(lesson) {
    return Boolean(lesson && (lesson.taught || lesson.rating || lesson.notes));
  }

  function defaultDue(student, feeType) {
    if (feeType === "registration") return student.registrationFee || 0;
    if (feeType === "monthly") return student.monthlyFee || 0;
    return 0;
  }

  function feeSnapshot(student, month, feeType) {
    const type = normalizeFeeType(feeType);
    const record = feeRecord(student.id, month, type);
    const due = record ? record.amountDue : defaultDue(student, type);
    const paid = record ? record.amountPaid : 0;
    const preset = defaultDue(student, type);
    const hasFee = due > 0 || preset > 0 || Boolean(record);
    let status = "nofee";
    if (hasFee) {
      if (paid <= 0) status = "unpaid";
      else if (paid + 0.001 < due) status = "partial";
      else status = "paid";
    }
    return {
      record: record,
      feeType: type,
      month: record ? record.month : month,
      due: due,
      paid: paid,
      balance: Math.max(0, due - paid),
      status: status,
      paymentDate: record ? record.paymentDate : "",
      method: record ? record.method : "",
      note: record ? record.note : ""
    };
  }

  function registrationRosterStatus(student) {
    const snap = feeSnapshot(student, currentMonthISO(), "registration");
    if (snap.status === "nofee") return { status: "nofee", label: "—" };
    if (snap.status === "paid") return { status: "paid", label: "Paid" };
    return { status: "pending", label: "Pending" };
  }

  function statusLabel(status, feeType) {
    if (status === "paid") return "Paid";
    if (status === "partial") return "Partial";
    if (status === "unpaid") return feeType === "registration" ? "Pending" : "Unpaid";
    if (status === "pending") return "Pending";
    return "No fee set";
  }

  function selectedFeesType() {
    const value = els.feesType && els.feesType.value;
    if (value === "all" || FEE_TYPES.includes(value)) return value;
    return "monthly";
  }

  function feeTypesForView() {
    const selected = selectedFeesType();
    return selected === "all" ? FEE_TYPES.slice() : [selected];
  }

  function includeFeeInMonthView(snap, month, feeType) {
    if (feeType === "registration") {
      if (snap.status === "nofee" && !snap.record) return false;
      return true;
    }
    if (snap.record) return snap.month === month;
    return snap.status !== "nofee";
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

  function closeSidebar() {
    els.sidebar.classList.remove("open");
    els.sidebarBackdrop.hidden = true;
    els.btnMenu.setAttribute("aria-expanded", "false");
  }

  function openSidebar() {
    els.sidebar.classList.add("open");
    els.sidebarBackdrop.hidden = false;
    els.btnMenu.setAttribute("aria-expanded", "true");
  }

  function setTab(name) {
    document.querySelectorAll(".tab").forEach((tab) => {
      const selected = tab.id === "tab-" + name;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === "panel-" + name);
    });
    if (els.pageTitle) els.pageTitle.textContent = PAGE_TITLES[name] || "King David Music Class";
    closeSidebar();
    if (name === "attendance") renderAttendance();
    if (name === "history") renderHistory();
    if (name === "roster") renderRoster();
    if (name === "fees") renderFees();
    if (name === "progress") renderProgress();
  }

  function renderRoster() {
    const query = els.rosterSearch.value.trim().toLowerCase();
    const filter = els.rosterFilter.value;
    const rows = state.students
      .filter((student) => {
        if (filter === "active" && student.archived) return false;
        if (filter === "archived" && !student.archived) return false;
        if (!query) return true;
        const hay = [student.name, student.instrument, student.grade, student.parentName, student.phone, student.notes, student.monthlyFee, student.registrationFee]
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    els.rosterBody.innerHTML = rows.map((student) => {
      const registration = registrationRosterStatus(student);
      const registrationCell = student.registrationFee
        ? escapeHtml(formatINR(student.registrationFee)) + "<div class='fee-chip'><span class='badge badge-" + registration.status + "'>" + registration.label + "</span></div>"
        : "—";
      return (
        "<tr>" +
          "<td data-label='Student'>" + escapeHtml(student.name) + (student.notes ? "<div class='muted'>" + escapeHtml(student.notes) + "</div>" : "") + "</td>" +
          "<td data-label='Instrument / Grade'>" + escapeHtml(instrumentGrade(student)) + "</td>" +
          "<td data-label='Parent / Guardian'>" + escapeHtml(student.parentName || "—") + "</td>" +
          "<td data-label='Phone'>" + escapeHtml(student.phone || "—") + "</td>" +
          "<td data-label='Monthly fee'>" + (student.monthlyFee ? escapeHtml(formatINR(student.monthlyFee)) : "—") + "</td>" +
          "<td data-label='Registration fee'>" + registrationCell + "</td>" +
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

  function setInstrumentFields(instrument) {
    const value = String(instrument || "").trim();
    if (!value || INSTRUMENTS.includes(value)) {
      els.studentInstrumentSelect.value = value || "Electronic Keyboard";
      els.studentInstrumentCustomWrap.classList.add("hidden");
      els.studentInstrument.value = "";
      return;
    }
    els.studentInstrumentSelect.value = CUSTOM_INSTRUMENT;
    els.studentInstrumentCustomWrap.classList.remove("hidden");
    els.studentInstrument.value = value;
  }

  function syncInstrumentCustomField() {
    const custom = els.studentInstrumentSelect.value === CUSTOM_INSTRUMENT;
    els.studentInstrumentCustomWrap.classList.toggle("hidden", !custom);
    if (custom) els.studentInstrument.focus();
    else els.studentInstrument.value = "";
  }

  function selectedInstrument() {
    if (els.studentInstrumentSelect.value === CUSTOM_INSTRUMENT) {
      return els.studentInstrument.value.trim();
    }
    return els.studentInstrumentSelect.value;
  }

  function openStudentModal(student) {
    els.studentModalTitle.textContent = student ? "Edit student" : "Add student";
    els.studentId.value = student ? student.id : "";
    els.studentName.value = student ? student.name : "";
    setInstrumentFields(student ? student.instrument : "Electronic Keyboard");
    els.studentGrade.value = student ? student.grade : "";
    els.studentParent.value = student ? student.parentName : "";
    els.studentPhone.value = student ? student.phone : "";
    els.studentFee.value = student && student.monthlyFee ? String(student.monthlyFee) : "";
    els.studentRegistrationFee.value = student && student.registrationFee ? String(student.registrationFee) : "";
    els.studentNotes.value = student ? student.notes : "";
    els.studentModal.classList.add("open");
    els.studentName.focus();
  }

  function closeStudentModal() {
    els.studentModal.classList.remove("open");
    els.studentForm.reset();
    els.studentInstrumentCustomWrap.classList.add("hidden");
  }

  function readOptionalAmount(input, label) {
    const value = input.value.trim();
    if (value === "") return { ok: true, amount: null };
    const amount = parseAmount(value);
    if (amount === null) {
      toast("Enter a valid " + label + " in rupees.");
      return { ok: false, amount: null };
    }
    return { ok: true, amount: amount };
  }

  function saveStudent(event) {
    event.preventDefault();
    const name = els.studentName.value.trim();
    if (!name) {
      toast("Student name is required.");
      return;
    }
    const monthly = readOptionalAmount(els.studentFee, "monthly fee");
    if (!monthly.ok) return;
    const registration = readOptionalAmount(els.studentRegistrationFee, "registration fee");
    if (!registration.ok) return;
    const instrument = selectedInstrument();
    if (els.studentInstrumentSelect.value === CUSTOM_INSTRUMENT && !instrument) {
      toast("Enter a custom instrument or class.");
      return;
    }
    const payload = {
      name: name,
      instrument: instrument,
      grade: els.studentGrade.value.trim(),
      parentName: els.studentParent.value.trim(),
      phone: els.studentPhone.value.trim(),
      notes: els.studentNotes.value.trim(),
      monthlyFee: monthly.amount,
      registrationFee: registration.amount,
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
    fillFeesStudentFilter();
    fillProgressStudentFilter();
    loadDraftForDate(els.sessionDate.value || todayISO());
    if ($("panel-fees").classList.contains("active")) renderFees();
    if ($("panel-progress").classList.contains("active")) renderProgress();
  }

  function archiveStudent(id) {
    const student = studentById(id);
    if (!student) return;
    if (!confirm("Archive " + student.name + "? They will be hidden from new attendance sheets and the current fees list, and past records will stay.")) return;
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
    if (!confirm("Remove " + student.name + " permanently? Past attendance marks, fee records, and lesson logs for this student will also be deleted.")) return;
    state.students = state.students.filter((s) => s.id !== id);
    state.sessions.forEach((session) => {
      delete session.records[id];
    });
    state.fees = state.fees.filter((fee) => fee.studentId !== id);
    state.progress = state.progress.filter((entry) => entry.studentId !== id);
    saveStore();
    renderRoster();
    fillStudentFilter();
    fillFeesStudentFilter();
    fillProgressStudentFilter();
    loadDraftForDate(els.sessionDate.value || todayISO());
    toast("Student removed.");
  }

  function loadDraftForDate(date) {
    const existing = sessionByDate(date);
    const records = {};
    const lessons = {};
    activeStudents().forEach((student) => {
      const saved = existing && existing.records[student.id];
      records[student.id] = {
        status: saved ? saved.status : "",
        note: saved ? saved.note : ""
      };
      const lesson = progressForStudentDate(student.id, date);
      lessons[student.id] = {
        taught: lesson ? lesson.taught : "",
        rating: lesson ? lesson.rating : "",
        notes: lesson ? lesson.notes : ""
      };
    });
    state.draft = {
      date: date,
      note: existing ? existing.note : "",
      records: records,
      lessons: lessons
    };
    els.sessionNote.value = state.draft.note;
  }

  function renderAttendance() {
    const students = activeStudents();
    els.attendanceEmpty.classList.toggle("hidden", students.length > 0);
    els.attendanceList.innerHTML = students.map((student) => {
      const rec = state.draft.records[student.id] || { status: "", note: "" };
      const lesson = state.draft.lessons[student.id] || { taught: "", rating: "", notes: "" };
      const buttons = STATUSES.map((status) => {
        const label = status.charAt(0).toUpperCase() + status.slice(1);
        return "<button class='status-btn" + (rec.status === status ? " on" : "") + "' type='button' data-student='" + escapeHtml(student.id) + "' data-status='" + status + "'>" + label + "</button>";
      }).join("");
      const ratingOptions = ['<option value="">Select rating</option>'].concat(
        RATINGS.map((rating) => "<option value='" + rating + "'" + (lesson.rating === rating ? " selected" : "") + ">" + ratingLabel(rating) + "</option>")
      ).join("");
      return (
        "<article class='student-card'>" +
          "<div class='student-head'>" +
            "<div><h3>" + escapeHtml(student.name) + "</h3><div class='muted'>" + escapeHtml(instrumentGrade(student)) + "</div></div>" +
            "<span class='badge badge-" + (rec.status || "unmarked") + "'>" + (rec.status ? rec.status.charAt(0).toUpperCase() + rec.status.slice(1) : "Unmarked") + "</span>" +
          "</div>" +
          "<div class='status-row'>" + buttons + "</div>" +
          "<div class='session-note'>" +
            "<label for='note-" + escapeHtml(student.id) + "'>Student note (optional)</label>" +
            "<input id='note-" + escapeHtml(student.id) + "' type='text' maxlength='160' data-note='" + escapeHtml(student.id) + "' value='" + escapeHtml(rec.note) + "' placeholder='e.g. Left early, forgot book'>" +
          "</div>" +
          "<div class='lesson-log'>" +
            "<div><label for='taught-" + escapeHtml(student.id) + "'>What was taught</label>" +
            "<input id='taught-" + escapeHtml(student.id) + "' type='text' maxlength='160' data-taught='" + escapeHtml(student.id) + "' value='" + escapeHtml(lesson.taught) + "' placeholder='e.g. C major scale, Minuet in G'></div>" +
            "<div><label for='rating-" + escapeHtml(student.id) + "'>Progress / rating</label>" +
            "<select id='rating-" + escapeHtml(student.id) + "' data-rating='" + escapeHtml(student.id) + "'>" + ratingOptions + "</select></div>" +
            "<div><label for='homework-" + escapeHtml(student.id) + "'>Progress notes &amp; next practice / homework</label>" +
            "<input id='homework-" + escapeHtml(student.id) + "' type='text' maxlength='240' data-homework='" + escapeHtml(student.id) + "' value='" + escapeHtml(lesson.notes) + "' placeholder='e.g. Practise bars 1–8 slowly'></div>" +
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
    students.forEach((student) => {
      saveLessonDraft(student.id, date);
    });
    saveStore();
    toast("Attendance and lesson logs saved for " + formatDate(date) + ".");
  }

  function saveLessonDraft(studentId, date) {
    const lesson = state.draft.lessons[studentId] || { taught: "", rating: "", notes: "" };
    const existing = progressForStudentDate(studentId, date);
    if (!lessonHasContent(lesson)) {
      if (existing) state.progress = state.progress.filter((entry) => entry.id !== existing.id);
      return;
    }
    if (existing) {
      existing.taught = (lesson.taught || "").trim();
      existing.rating = RATINGS.includes(lesson.rating) ? lesson.rating : "";
      existing.notes = (lesson.notes || "").trim();
      existing.updatedAt = new Date().toISOString();
    } else {
      state.progress.push({
        id: uid("prg"),
        studentId: studentId,
        date: date,
        taught: (lesson.taught || "").trim(),
        rating: RATINGS.includes(lesson.rating) ? lesson.rating : "",
        notes: (lesson.notes || "").trim(),
        updatedAt: new Date().toISOString()
      });
    }
    state.progress.sort((a, b) => b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId));
  }

  function studentOptions(includeArchivedLabel) {
    return state.students
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((student) => "<option value='" + escapeHtml(student.id) + "'>" + escapeHtml(student.name) + (includeArchivedLabel && student.archived ? " (archived)" : "") + "</option>");
  }

  function fillStudentFilter() {
    const current = els.historyStudent.value;
    els.historyStudent.innerHTML = ['<option value="">All students</option>'].concat(studentOptions(true)).join("");
    if ([...els.historyStudent.options].some((opt) => opt.value === current)) {
      els.historyStudent.value = current;
    }
  }

  function fillProgressStudentFilter() {
    if (!els.progressStudent) return;
    const current = els.progressStudent.value;
    els.progressStudent.innerHTML = ['<option value="">All students</option>'].concat(studentOptions(true)).join("");
    if ([...els.progressStudent.options].some((opt) => opt.value === current)) {
      els.progressStudent.value = current;
    }
  }

  function fillProgressEntryStudents(selectedId) {
    els.progressEntryStudent.innerHTML = studentOptions(true).join("");
    if (selectedId && [...els.progressEntryStudent.options].some((opt) => opt.value === selectedId)) {
      els.progressEntryStudent.value = selectedId;
    }
  }

  function filteredProgress() {
    const month = els.progressMonth.value;
    const studentId = els.progressStudent.value;
    return state.progress
      .filter((entry) => {
        if (month && monthISO(entry.date) !== month) return false;
        if (studentId && entry.studentId !== studentId) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId));
  }

  function renderProgress() {
    fillProgressStudentFilter();
    const entries = filteredProgress();
    els.progressLog.innerHTML = entries.map((entry) => {
      const student = studentById(entry.studentId);
      const name = student ? student.name : "Removed student";
      return (
        "<article class='card progress-card'>" +
          "<div class='student-head'>" +
            "<div><h3>" + escapeHtml(name) + "</h3><div class='muted'>" + escapeHtml(formatDate(entry.date)) + (student ? " · " + escapeHtml(instrumentGrade(student)) : "") + "</div></div>" +
            "<span class='badge badge-" + (entry.rating || "unmarked") + "'>" + escapeHtml(ratingLabel(entry.rating)) + "</span>" +
          "</div>" +
          "<p><b>Taught:</b> " + escapeHtml(entry.taught || "—") + "</p>" +
          "<p><b>Notes / homework:</b> " + escapeHtml(entry.notes || "—") + "</p>" +
          "<div class='row-actions' style='margin-top:12px'>" +
            "<button class='btn btn-ghost btn-sm' type='button' data-edit-progress='" + escapeHtml(entry.id) + "'>Edit</button>" +
            "<button class='btn btn-danger btn-sm' type='button' data-delete-progress='" + escapeHtml(entry.id) + "'>Delete</button>" +
          "</div>" +
        "</article>"
      );
    }).join("");
    els.progressEmpty.classList.toggle("hidden", entries.length > 0);
  }

  function openProgressModal(entry) {
    if (!state.students.length) {
      toast("Add a student before recording a lesson log.");
      return;
    }
    els.progressModalTitle.textContent = entry ? "Edit lesson log" : "Add lesson log";
    els.progressId.value = entry ? entry.id : "";
    fillProgressEntryStudents(entry ? entry.studentId : (els.progressStudent.value || ""));
    els.progressDate.value = entry ? entry.date : (els.sessionDate.value || todayISO());
    els.progressTaught.value = entry ? entry.taught : "";
    els.progressRating.value = entry ? entry.rating : "";
    els.progressNotes.value = entry ? entry.notes : "";
    els.btnDeleteProgress.classList.toggle("hidden", !entry);
    els.progressModal.classList.add("open");
    els.progressTaught.focus();
  }

  function closeProgressModal() {
    els.progressModal.classList.remove("open");
    els.progressForm.reset();
    els.btnDeleteProgress.classList.add("hidden");
  }

  function saveProgressEntry(event) {
    event.preventDefault();
    const studentId = els.progressEntryStudent.value;
    const date = els.progressDate.value;
    const taught = els.progressTaught.value.trim();
    const rating = els.progressRating.value;
    const notes = els.progressNotes.value.trim();
    if (!studentId || !date) {
      toast("Choose a student and date.");
      return;
    }
    if (!taught) {
      toast("Enter what was taught.");
      return;
    }
    if (!RATINGS.includes(rating)) {
      toast("Choose a progress rating.");
      return;
    }
    const id = els.progressId.value;
    const duplicate = state.progress.find((entry) => entry.studentId === studentId && entry.date === date && entry.id !== id);
    if (duplicate) {
      toast("This student already has a lesson log for that date. Edit the existing log instead.");
      return;
    }
    if (id) {
      const entry = state.progress.find((item) => item.id === id);
      if (!entry) return;
      entry.studentId = studentId;
      entry.date = date;
      entry.taught = taught;
      entry.rating = rating;
      entry.notes = notes;
      entry.updatedAt = new Date().toISOString();
      toast("Lesson log updated.");
    } else {
      state.progress.push({
        id: uid("prg"),
        studentId: studentId,
        date: date,
        taught: taught,
        rating: rating,
        notes: notes,
        updatedAt: new Date().toISOString()
      });
      toast("Lesson log saved.");
    }
    state.progress.sort((a, b) => b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId));
    saveStore();
    closeProgressModal();
    if (els.sessionDate.value === date) loadDraftForDate(date);
    renderProgress();
  }

  function deleteProgressEntry(id) {
    const entry = state.progress.find((item) => item.id === id);
    if (!entry) return;
    const student = studentById(entry.studentId);
    if (!confirm("Delete the lesson log for " + (student ? student.name : "this student") + " on " + formatDate(entry.date) + "?")) return;
    state.progress = state.progress.filter((item) => item.id !== id);
    saveStore();
    closeProgressModal();
    if (els.sessionDate.value === entry.date) loadDraftForDate(entry.date);
    renderProgress();
    toast("Lesson log deleted.");
  }

  function fillFeesStudentFilter() {
    if (!els.feesStudent) return;
    const current = els.feesStudent.value;
    els.feesStudent.innerHTML = ['<option value="">All students</option>'].concat(studentOptions(true)).join("");
    if ([...els.feesStudent.options].some((opt) => opt.value === current)) {
      els.feesStudent.value = current;
    }
  }

  function fillPaymentStudents(selectedId) {
    els.paymentStudentSelect.innerHTML = activeStudents().map((student) =>
      "<option value='" + escapeHtml(student.id) + "'>" + escapeHtml(student.name) + "</option>"
    ).join("");
    if (selectedId && [...els.paymentStudentSelect.options].some((opt) => opt.value === selectedId)) {
      els.paymentStudentSelect.value = selectedId;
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
        const label = rec.status.charAt(0).toUpperCase() + rec.status.slice(1);
        return "<tr><td>" + escapeHtml(name) + "</td><td><span class='badge badge-" + rec.status + "'>" + label + "</span></td><td class='muted'>" + escapeHtml(rec.note || "—") + "</td></tr>";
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

  function selectedFeesMonth() {
    return els.feesMonth.value || currentMonthISO();
  }

  function paymentBits(snap) {
    return [snap.paymentDate ? formatDate(snap.paymentDate) : "", snap.method, snap.note].filter(Boolean).join(" · ");
  }

  function feeActions(student, snap) {
    if (snap.status === "nofee") {
      if (snap.feeType === "monthly" || snap.feeType === "registration") {
        return "<button class='btn btn-ghost btn-sm' type='button' data-edit='" + escapeHtml(student.id) + "'>Set " + (snap.feeType === "registration" ? "registration fee" : "monthly fee") + "</button>";
      }
      return "<button class='btn btn-primary btn-sm' type='button' data-record-payment='" + escapeHtml(student.id) + "' data-fee-type='" + snap.feeType + "'>Record " + feeTypeLabel(snap.feeType).toLowerCase() + "</button>";
    }
    return (
      (snap.status !== "paid" ? "<button class='btn btn-primary btn-sm' type='button' data-mark-paid='" + escapeHtml(student.id) + "' data-fee-type='" + snap.feeType + "'>Mark paid</button>" : "") +
      "<button class='btn btn-ghost btn-sm' type='button' data-record-payment='" + escapeHtml(student.id) + "' data-fee-type='" + snap.feeType + "'>" + (snap.record ? "Edit payment" : "Record payment") + "</button>" +
      (snap.record ? "<button class='btn btn-danger btn-sm' type='button' data-clear-payment='" + escapeHtml(student.id) + "' data-fee-type='" + snap.feeType + "'>Clear payment</button>" : "")
    );
  }

  function feeMetaHtml(snap) {
    return (
      "<div class='fee-meta'>" +
        "<div><span>Amount due</span><b>" + (snap.status === "nofee" ? "—" : formatINR(snap.due)) + "</b></div>" +
        "<div><span>Amount paid</span><b>" + formatINR(snap.paid) + "</b></div>" +
        "<div><span>Balance</span><b>" + (snap.status === "nofee" ? "—" : formatINR(snap.balance)) + "</b></div>" +
        "<div><span>Payment</span><b>" + escapeHtml(paymentBits(snap) || "—") + "</b></div>" +
      "</div>"
    );
  }

  function collectFeeSnapshots(students, month, types) {
    const items = [];
    students.forEach((student) => {
      types.forEach((feeType) => {
        const snap = feeSnapshot(student, month, feeType);
        if (!includeFeeInMonthView(snap, month, feeType) && !(feeType === "exam" || feeType === "other")) return;
        if ((feeType === "exam" || feeType === "other") && !snap.record) return;
        items.push({ student: student, snap: snap });
      });
    });
    return items;
  }

  function renderFees() {
    fillFeesStudentFilter();
    if (!els.feesMonth.value) els.feesMonth.value = currentMonthISO();
    if (!els.feesType.value) els.feesType.value = "monthly";
    const month = selectedFeesMonth();
    const selectedType = selectedFeesType();
    const types = feeTypesForView();
    const students = activeStudents();
    let expected = 0;
    let collected = 0;
    let paidCount = 0;
    let unpaidCount = 0;

    collectFeeSnapshots(students, month, types).forEach((item) => {
      if (item.snap.status === "nofee") return;
      expected += item.snap.due;
      collected += item.snap.paid;
      if (item.snap.status === "paid") paidCount += 1;
      else unpaidCount += 1;
    });

    const typeLabel = selectedType === "all" ? "All fee types" : feeTypeLabel(selectedType);
    const outstandingLabel = selectedType === "registration" ? "pending" : "unpaid";
    els.feesStats.innerHTML =
      "<div class='stat'><b>" + formatINR(expected) + "</b><span>Total expected · " + escapeHtml(typeLabel) + "</span></div>" +
      "<div class='stat'><b>" + formatINR(collected) + "</b><span>Total collected</span></div>" +
      "<div class='stat'><b>" + formatINR(Math.max(0, expected - collected)) + "</b><span>Pending balance</span></div>" +
      "<div class='stat'><b>" + paidCount + " paid · " + unpaidCount + " " + outstandingLabel + "</b><span>Paid vs " + outstandingLabel + "</span></div>";

    if (selectedType === "registration") {
      els.feesHelp.textContent = "Registration Fee is one-time per student. Paid means the full registration fee is collected. Pending means the fee is still due. Month filters the payment history; unpaid registration fees stay visible.";
    } else if (selectedType === "exam" || selectedType === "other") {
      els.feesHelp.textContent = "Use Record fee to add " + (selectedType === "exam" ? "an Exam Fee" : "an Other fee") + " for the selected month. Paid means the full amount is collected. Partial means a balance remains.";
    } else if (selectedType === "all") {
      els.feesHelp.textContent = "All fee types for the selected month are included, plus each student’s one-time Registration Fee. Paid means the full amount is collected. Partial means a balance remains.";
    } else {
      els.feesHelp.textContent = "Paid means the full monthly fee is collected. Partial means some amount is paid and a balance remains. Students without a monthly fee are listed separately and left out of the totals.";
    }

    els.feesEmpty.classList.toggle("hidden", students.length > 0);

    if (selectedType === "all") {
      els.feesList.innerHTML = students.map((student) => {
        const lines = types.map((feeType) => {
          const snap = feeSnapshot(student, month, feeType);
          if ((feeType === "exam" || feeType === "other") && !snap.record) return "";
          if (snap.status === "nofee" && !snap.record && feeType !== "monthly" && feeType !== "registration") return "";
          return (
            "<div class='fee-line'>" +
              "<div class='fee-line-head'><strong>" + escapeHtml(feeTypeLabel(feeType)) + "</strong><span class='badge badge-" + snap.status + "'>" + statusLabel(snap.status, feeType) + "</span></div>" +
              feeMetaHtml(snap) +
              "<div class='row-actions'>" + feeActions(student, snap) + "</div>" +
            "</div>"
          );
        }).join("");
        return (
          "<article class='student-card'>" +
            "<div class='student-head'>" +
              "<div><h3>" + escapeHtml(student.name) + "</h3><div class='muted'>" + escapeHtml(instrumentGrade(student)) + " · " + escapeHtml(formatMonth(month)) + "</div></div>" +
            "</div>" +
            "<div class='fee-lines'>" + (lines || "<p class='muted'>No fees recorded for this student in the current view.</p>") + "</div>" +
          "</article>"
        );
      }).join("");
    } else if (selectedType === "exam" || selectedType === "other") {
      const recorded = students.filter((student) => feeRecord(student.id, month, selectedType));
      if (!recorded.length) {
        els.feesList.innerHTML = "<div class='empty card'><h3>No " + escapeHtml(feeTypeLabel(selectedType).toLowerCase()) + " recorded</h3><p>Use Record fee to add " + (selectedType === "exam" ? "an exam fee" : "an other fee") + " for " + escapeHtml(formatMonth(month)) + ".</p></div>";
      } else {
        els.feesList.innerHTML = recorded.map((student) => renderFeeCard(student, month, selectedType)).join("");
      }
    } else {
      els.feesList.innerHTML = students.map((student) => renderFeeCard(student, month, selectedType)).join("");
    }

    renderFeeHistory();
  }

  function renderFeeCard(student, month, feeType) {
    const snap = feeSnapshot(student, month, feeType);
    const period = feeType === "registration" ? "One-time registration" : formatMonth(month);
    return (
      "<article class='student-card'>" +
        "<div class='student-head'>" +
          "<div><h3>" + escapeHtml(student.name) + "</h3><div class='muted'>" + escapeHtml(instrumentGrade(student)) + " · " + escapeHtml(feeTypeLabel(feeType)) + " · " + escapeHtml(period) + "</div></div>" +
          "<span class='badge badge-" + snap.status + "'>" + statusLabel(snap.status, feeType) + "</span>" +
        "</div>" +
        feeMetaHtml(snap) +
        "<div class='row-actions'>" + feeActions(student, snap) + "</div>" +
      "</article>"
    );
  }

  function historyEntriesForStudent(student, monthFilter, typeFilter) {
    const entries = [];
    const types = typeFilter === "all" ? FEE_TYPES : [typeFilter];
    types.forEach((feeType) => {
      if (feeType === "registration") {
        const snap = feeSnapshot(student, monthFilter || currentMonthISO(), "registration");
        if (snap.status === "nofee" && !snap.record) return;
        if (monthFilter && snap.record && snap.record.month !== monthFilter && snap.status === "paid") return;
        entries.push({ month: snap.record ? snap.record.month : (monthFilter || currentMonthISO()), snap: snap });
        return;
      }
      const months = new Set();
      state.fees.forEach((fee) => {
        if (fee.studentId === student.id && fee.feeType === feeType) months.add(fee.month);
      });
      if (!student.archived && feeType === "monthly" && student.monthlyFee) months.add(monthFilter || selectedFeesMonth());
      if (monthFilter && feeType !== "monthly") {
        [...months].forEach((month) => {
          if (month !== monthFilter) months.delete(month);
        });
      }
      if (monthFilter && feeType === "monthly") {
        months.clear();
        months.add(monthFilter);
        state.fees.forEach((fee) => {
          if (fee.studentId === student.id && fee.feeType === "monthly" && fee.month === monthFilter) months.add(fee.month);
        });
        if (!student.archived && student.monthlyFee) months.add(monthFilter);
      }
      [...months].sort((a, b) => b.localeCompare(a)).forEach((month) => {
        const snap = feeSnapshot(student, month, feeType);
        if (snap.status === "nofee" && !snap.record) return;
        entries.push({ month: month, snap: snap });
      });
    });
    return entries;
  }

  function renderFeeHistory() {
    const studentId = els.feesStudent.value;
    const month = selectedFeesMonth();
    const typeFilter = selectedFeesType();
    const students = state.students
      .filter((student) => !studentId || student.id === studentId)
      .sort((a, b) => a.name.localeCompare(b.name));
    const rows = [];
    students.forEach((student) => {
      historyEntriesForStudent(student, month, typeFilter).forEach((entry) => {
        const snap = entry.snap;
        rows.push(
          "<tr>" +
            "<td data-label='Student'>" + escapeHtml(student.name) + "</td>" +
            "<td data-label='Fee type'>" + escapeHtml(feeTypeLabel(snap.feeType)) + "</td>" +
            "<td data-label='Month'>" + escapeHtml(snap.feeType === "registration" ? "One-time" : formatMonth(entry.month)) + "</td>" +
            "<td data-label='Due'>" + formatINR(snap.due) + "</td>" +
            "<td data-label='Paid'>" + formatINR(snap.paid) + "</td>" +
            "<td data-label='Balance'>" + formatINR(snap.balance) + "</td>" +
            "<td data-label='Status'><span class='badge badge-" + (snap.status === "unpaid" && snap.feeType === "registration" ? "pending" : snap.status) + "'>" + statusLabel(snap.status, snap.feeType) + "</span></td>" +
            "<td data-label='Payment'>" + escapeHtml(paymentBits(snap) || "—") + "</td>" +
          "</tr>"
        );
      });
    });
    els.feesHistoryBody.innerHTML = rows.join("");
    const empty = rows.length === 0;
    els.feesHistoryEmpty.classList.toggle("hidden", !empty);
    els.feesHistoryBody.closest("table").classList.toggle("hidden", empty);
  }

  function upsertFee(studentId, month, feeType, values) {
    const type = normalizeFeeType(feeType);
    const existing = feeRecord(studentId, month, type);
    if (existing) {
      Object.assign(existing, values, { month: type === "registration" ? (values.month || existing.month || month) : month, feeType: type, updatedAt: new Date().toISOString() });
      return existing;
    }
    const created = {
      id: uid("fee"),
      studentId: studentId,
      month: month,
      feeType: type,
      amountDue: values.amountDue,
      amountPaid: values.amountPaid,
      paymentDate: values.paymentDate || "",
      method: values.method || "",
      note: values.note || "",
      updatedAt: new Date().toISOString()
    };
    state.fees.push(created);
    state.fees.sort(compareFees);
    return created;
  }

  function markFeePaid(studentId, feeType) {
    const student = studentById(studentId);
    if (!student) return;
    const type = normalizeFeeType(feeType || selectedFeesType());
    const month = selectedFeesMonth();
    const snap = feeSnapshot(student, month, type);
    if (snap.status === "nofee" || snap.due <= 0) {
      toast("Set a " + feeTypeLabel(type).toLowerCase() + " amount for " + student.name + " first.");
      return;
    }
    upsertFee(studentId, month, type, {
      amountDue: snap.due,
      amountPaid: snap.due,
      paymentDate: todayISO(),
      method: snap.method || "UPI",
      note: snap.note || "",
      month: month
    });
    saveStore();
    renderRoster();
    renderFees();
    toast(student.name + " marked paid for " + feeTypeLabel(type) + ".");
  }

  function syncPaymentFormFromSelection() {
    const student = studentById(els.paymentStudentSelect.value || els.paymentStudentId.value);
    if (!student) return;
    const type = normalizeFeeType(els.paymentFeeType.value);
    const month = els.paymentMonth.value || selectedFeesMonth();
    const snap = feeSnapshot(student, month, type);
    els.paymentStudentId.value = student.id;
    els.paymentMonthField.classList.toggle("hidden", type === "registration");
    els.paymentDue.value = snap.due ? String(snap.due) : "";
    els.paymentAmount.value = snap.paid ? String(snap.paid) : "";
    els.paymentDate.value = snap.paymentDate || todayISO();
    els.paymentMethod.value = snap.method || "";
    els.paymentNote.value = snap.note || "";
    els.paymentStudentLabel.textContent = student.name + " · " + feeTypeLabel(type) + (type === "registration" ? " · one-time" : " · " + formatMonth(month));
    els.paymentModalTitle.textContent = snap.record ? "Edit payment" : "Record payment";
    els.btnClearPayment.classList.toggle("hidden", !snap.record);
  }

  function openPaymentModal(studentId, feeType, options) {
    const opts = options || {};
    if (!state.students.length) {
      toast("Add a student before recording a fee.");
      return;
    }
    const selectedType = normalizeFeeType(feeType || (selectedFeesType() === "all" ? "monthly" : selectedFeesType()));
    const student = studentById(studentId) || activeStudents()[0];
    if (!student) {
      toast("Add an active student before recording a fee.");
      return;
    }
    fillPaymentStudents(student.id);
    els.paymentStudentField.classList.toggle("hidden", !opts.chooseStudent);
    els.paymentFeeType.value = selectedType;
    els.paymentMonth.value = selectedFeesMonth();
    els.paymentStudentId.value = student.id;
    syncPaymentFormFromSelection();
    els.paymentModal.classList.add("open");
    els.paymentAmount.focus();
  }

  function closePaymentModal() {
    els.paymentModal.classList.remove("open");
    els.paymentForm.reset();
    els.btnClearPayment.classList.remove("hidden");
  }

  function savePayment(event) {
    event.preventDefault();
    const student = studentById(els.paymentStudentSelect.value || els.paymentStudentId.value);
    if (!student) return;
    const type = normalizeFeeType(els.paymentFeeType.value);
    const month = type === "registration" ? (els.paymentMonth.value || selectedFeesMonth()) : (els.paymentMonth.value || selectedFeesMonth());
    const amountDue = parseAmount(els.paymentDue.value);
    const amountPaid = parseAmount(els.paymentAmount.value);
    if (amountDue === null || amountDue <= 0) {
      toast("Enter the amount due in rupees.");
      return;
    }
    if (amountPaid === null) {
      toast("Enter the amount paid in rupees.");
      return;
    }
    if (type === "monthly" && !student.monthlyFee) {
      student.monthlyFee = amountDue;
      student.updatedAt = new Date().toISOString();
    }
    if (type === "registration" && !student.registrationFee) {
      student.registrationFee = amountDue;
      student.updatedAt = new Date().toISOString();
    }
    upsertFee(student.id, month, type, {
      amountDue: amountDue,
      amountPaid: amountPaid,
      paymentDate: els.paymentDate.value || todayISO(),
      method: els.paymentMethod.value,
      note: els.paymentNote.value.trim(),
      month: month
    });
    saveStore();
    closePaymentModal();
    renderRoster();
    renderFees();
    toast("Payment saved for " + student.name + ".");
  }

  function clearPayment(studentId, feeType) {
    const student = studentById(studentId);
    if (!student) return;
    const type = normalizeFeeType(feeType || els.paymentFeeType.value || selectedFeesType());
    const month = els.paymentMonth.value || selectedFeesMonth();
    const existing = feeRecord(studentId, month, type);
    if (!existing) {
      toast("No " + feeTypeLabel(type).toLowerCase() + " payment is recorded.");
      return;
    }
    const period = type === "registration" ? "registration fee" : formatMonth(month) + " " + feeTypeLabel(type).toLowerCase();
    if (!confirm("Clear the " + period + " payment for " + student.name + "?")) return;
    state.fees = state.fees.filter((fee) => fee.id !== existing.id);
    saveStore();
    closePaymentModal();
    renderRoster();
    renderFees();
    toast("Payment cleared.");
  }

  function exportCsv() {
    const lines = [];
    lines.push(["Christ Focus Mission", "King David Music Class attendance"].map(csvEscape).join(","));
    lines.push(["Exported", new Date().toISOString()].map(csvEscape).join(","));
    lines.push("");
    lines.push(["Student roster"].map(csvEscape).join(","));
    lines.push(["Student name", "Instrument", "Grade", "Parent / Guardian", "Phone", "Monthly fee (INR)", "Registration fee (INR)", "Registration status", "Notes", "Status"].map(csvEscape).join(","));
    state.students.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((student) => {
      const registration = registrationRosterStatus(student);
      lines.push([
        student.name,
        student.instrument,
        student.grade,
        student.parentName,
        student.phone,
        student.monthlyFee || "",
        student.registrationFee || "",
        student.registrationFee ? registration.label : "",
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
    toast("Attendance CSV exported.");
  }

  function exportFeesCsv() {
    const lines = [];
    lines.push(["Christ Focus Mission", "King David Music Class fees"].map(csvEscape).join(","));
    lines.push(["Exported", new Date().toISOString()].map(csvEscape).join(","));
    lines.push("");
    lines.push(["Student fees"].map(csvEscape).join(","));
    lines.push(["Student name", "Monthly fee (INR)", "Registration fee (INR)", "Registration status", "Status"].map(csvEscape).join(","));
    state.students.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((student) => {
      const registration = registrationRosterStatus(student);
      lines.push([
        student.name,
        student.monthlyFee || "",
        student.registrationFee || "",
        student.registrationFee ? registration.label : "",
        student.archived ? "Archived" : "Active"
      ].map(csvEscape).join(","));
    });
    lines.push("");
    lines.push(["Fee payments"].map(csvEscape).join(","));
    lines.push(["Fee type", "Month", "Student name", "Amount due (INR)", "Amount paid (INR)", "Balance (INR)", "Status", "Payment date", "Method", "Receipt / reference"].map(csvEscape).join(","));

    const months = new Set(state.fees.map((fee) => fee.month));
    months.add(currentMonthISO());
    state.students.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((student) => {
      FEE_TYPES.forEach((feeType) => {
        if (feeType === "registration") {
          const snap = feeSnapshot(student, currentMonthISO(), "registration");
          if (snap.status === "nofee" && !snap.record) return;
          lines.push([
            feeTypeLabel("registration"),
            snap.record ? snap.record.month : "",
            student.name,
            snap.due,
            snap.paid,
            snap.balance,
            statusLabel(snap.status, "registration"),
            snap.paymentDate,
            snap.method,
            snap.note
          ].map(csvEscape).join(","));
          return;
        }
        [...months].sort().forEach((month) => {
          const snap = feeSnapshot(student, month, feeType);
          if (feeType === "monthly") {
            if (snap.status === "nofee" && !snap.record) return;
          } else if (!snap.record) {
            return;
          }
          lines.push([
            feeTypeLabel(feeType),
            month,
            student.name,
            snap.due,
            snap.paid,
            snap.balance,
            statusLabel(snap.status, feeType),
            snap.paymentDate,
            snap.method,
            snap.note
          ].map(csvEscape).join(","));
        });
      });
    });
    downloadFile("king-david-music-class-fees-" + todayISO() + ".csv", lines.join("\n"), "text/csv;charset=utf-8");
    toast("Fees CSV exported.");
  }

  function exportProgressCsv() {
    const lines = [];
    lines.push(["Christ Focus Mission", "King David Music Class lesson and progress log"].map(csvEscape).join(","));
    lines.push(["Exported", new Date().toISOString()].map(csvEscape).join(","));
    lines.push("");
    lines.push(["Date", "Student name", "Instrument / Grade", "What was taught", "Progress / rating", "Notes / homework"].map(csvEscape).join(","));
    state.progress.slice().sort((a, b) => a.date.localeCompare(b.date) || a.studentId.localeCompare(b.studentId)).forEach((entry) => {
      const student = studentById(entry.studentId);
      lines.push([
        entry.date,
        student ? student.name : "Removed student",
        student ? instrumentGrade(student) : "",
        entry.taught,
        ratingLabel(entry.rating),
        entry.notes
      ].map(csvEscape).join(","));
    });
    downloadFile("king-david-music-class-progress-" + todayISO() + ".csv", lines.join("\n"), "text/csv;charset=utf-8");
    toast("Progress CSV exported.");
  }

  function exportJson() {
    const payload = {
      version: STORE_VERSION,
      exportedAt: new Date().toISOString(),
      organisation: "Christ Focus Mission",
      className: "King David Music Class",
      students: state.students,
      sessions: state.sessions,
      fees: state.fees,
      progress: state.progress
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
        if (!store.students.length && !store.sessions.length && !store.fees.length && !store.progress.length) {
          toast("That file does not contain roster, attendance, fee, or progress records.");
          return;
        }
        if (!confirm("Import this backup and replace the records currently stored in this browser?")) return;
        state.students = store.students;
        state.sessions = store.sessions;
        state.fees = store.fees;
        state.progress = store.progress;
        saveStore();
        loadDraftForDate(els.sessionDate.value || todayISO());
        renderRoster();
        renderHistory();
        renderFees();
        renderProgress();
        toast("Backup imported.");
      } catch (err) {
        toast("Could not read that backup file.");
      }
    };
    reader.readAsText(file);
  }

  function bind() {
    els.toast = $("toast");
    els.sidebar = $("sidebar");
    els.sidebarBackdrop = $("sidebar-backdrop");
    els.btnMenu = $("btn-menu");
    els.pageTitle = $("page-title");
    els.rosterSearch = $("roster-search");
    els.rosterFilter = $("roster-filter");
    els.rosterBody = $("roster-body");
    els.rosterEmpty = $("roster-empty");
    els.studentModal = $("student-modal");
    els.studentForm = $("student-form");
    els.studentModalTitle = $("student-modal-title");
    els.studentId = $("student-id");
    els.studentName = $("student-name");
    els.studentInstrumentSelect = $("student-instrument-select");
    els.studentInstrumentCustomWrap = $("student-instrument-custom-wrap");
    els.studentInstrument = $("student-instrument");
    els.studentGrade = $("student-grade");
    els.studentParent = $("student-parent");
    els.studentPhone = $("student-phone");
    els.studentFee = $("student-fee");
    els.studentRegistrationFee = $("student-registration-fee");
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
    els.feesMonth = $("fees-month");
    els.feesType = $("fees-type");
    els.feesStudent = $("fees-student");
    els.feesStats = $("fees-stats");
    els.feesHelp = $("fees-help");
    els.feesList = $("fees-list");
    els.feesEmpty = $("fees-empty");
    els.feesHistoryBody = $("fees-history-body");
    els.feesHistoryEmpty = $("fees-history-empty");
    els.paymentModal = $("payment-modal");
    els.paymentForm = $("payment-form");
    els.paymentModalTitle = $("payment-modal-title");
    els.paymentStudentId = $("payment-student-id");
    els.paymentStudentSelect = $("payment-student-select");
    els.paymentStudentField = $("payment-student-field");
    els.paymentStudentLabel = $("payment-student-label");
    els.paymentFeeType = $("payment-fee-type");
    els.paymentMonth = $("payment-month");
    els.paymentMonthField = $("payment-month-field");
    els.paymentDue = $("payment-due");
    els.paymentAmount = $("payment-amount");
    els.paymentDate = $("payment-date");
    els.paymentMethod = $("payment-method");
    els.paymentNote = $("payment-note");
    els.btnClearPayment = $("btn-clear-payment");
    els.progressMonth = $("progress-month");
    els.progressStudent = $("progress-student");
    els.progressLog = $("progress-log");
    els.progressEmpty = $("progress-empty");
    els.progressModal = $("progress-modal");
    els.progressForm = $("progress-form");
    els.progressModalTitle = $("progress-modal-title");
    els.progressId = $("progress-id");
    els.progressEntryStudent = $("progress-entry-student");
    els.progressDate = $("progress-date");
    els.progressTaught = $("progress-taught");
    els.progressRating = $("progress-rating");
    els.progressNotes = $("progress-notes");
    els.btnDeleteProgress = $("btn-delete-progress");
    els.importJson = $("import-json");

    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => setTab(tab.id.replace("tab-", "")));
    });
    els.btnMenu.addEventListener("click", () => {
      if (els.sidebar.classList.contains("open")) closeSidebar();
      else openSidebar();
    });
    els.sidebarBackdrop.addEventListener("click", closeSidebar);

    $("btn-add-student").addEventListener("click", () => openStudentModal(null));
    $("btn-cancel-student").addEventListener("click", closeStudentModal);
    els.studentInstrumentSelect.addEventListener("change", syncInstrumentCustomField);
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
      const note = event.target.closest("[data-note]");
      const taught = event.target.closest("[data-taught]");
      const homework = event.target.closest("[data-homework]");
      if (note) {
        const id = note.getAttribute("data-note");
        if (!state.draft.records[id]) state.draft.records[id] = { status: "", note: "" };
        state.draft.records[id].note = note.value;
      }
      if (taught) {
        const id = taught.getAttribute("data-taught");
        if (!state.draft.lessons[id]) state.draft.lessons[id] = { taught: "", rating: "", notes: "" };
        state.draft.lessons[id].taught = taught.value;
      }
      if (homework) {
        const id = homework.getAttribute("data-homework");
        if (!state.draft.lessons[id]) state.draft.lessons[id] = { taught: "", rating: "", notes: "" };
        state.draft.lessons[id].notes = homework.value;
      }
    });
    els.attendanceList.addEventListener("change", (event) => {
      const rating = event.target.closest("[data-rating]");
      if (!rating) return;
      const id = rating.getAttribute("data-rating");
      if (!state.draft.lessons[id]) state.draft.lessons[id] = { taught: "", rating: "", notes: "" };
      state.draft.lessons[id].rating = rating.value;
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

    els.feesMonth.addEventListener("change", renderFees);
    els.feesType.addEventListener("change", renderFees);
    els.feesStudent.addEventListener("change", renderFeeHistory);
    $("btn-record-fee").addEventListener("click", () => openPaymentModal("", selectedFeesType() === "all" ? "monthly" : selectedFeesType(), { chooseStudent: true }));
    els.feesList.addEventListener("click", (event) => {
      const setFee = event.target.closest("[data-edit]");
      const markPaid = event.target.closest("[data-mark-paid]");
      const record = event.target.closest("[data-record-payment]");
      const clear = event.target.closest("[data-clear-payment]");
      if (setFee) openStudentModal(studentById(setFee.getAttribute("data-edit")));
      if (markPaid) markFeePaid(markPaid.getAttribute("data-mark-paid"), markPaid.getAttribute("data-fee-type"));
      if (record) openPaymentModal(record.getAttribute("data-record-payment"), record.getAttribute("data-fee-type"));
      if (clear) clearPayment(clear.getAttribute("data-clear-payment"), clear.getAttribute("data-fee-type"));
    });
    els.paymentForm.addEventListener("submit", savePayment);
    els.paymentFeeType.addEventListener("change", syncPaymentFormFromSelection);
    els.paymentMonth.addEventListener("change", syncPaymentFormFromSelection);
    els.paymentStudentSelect.addEventListener("change", syncPaymentFormFromSelection);
    $("btn-cancel-payment").addEventListener("click", closePaymentModal);
    $("btn-clear-payment").addEventListener("click", () => clearPayment(els.paymentStudentId.value, els.paymentFeeType.value));
    els.paymentModal.addEventListener("click", (event) => {
      if (event.target === els.paymentModal) closePaymentModal();
    });

    els.progressMonth.addEventListener("change", renderProgress);
    els.progressStudent.addEventListener("change", renderProgress);
    $("btn-clear-progress-filters").addEventListener("click", () => {
      els.progressMonth.value = "";
      els.progressStudent.value = "";
      renderProgress();
    });
    $("btn-add-progress").addEventListener("click", () => openProgressModal(null));
    els.progressForm.addEventListener("submit", saveProgressEntry);
    $("btn-cancel-progress").addEventListener("click", closeProgressModal);
    $("btn-delete-progress").addEventListener("click", () => deleteProgressEntry(els.progressId.value));
    els.progressModal.addEventListener("click", (event) => {
      if (event.target === els.progressModal) closeProgressModal();
    });
    els.progressLog.addEventListener("click", (event) => {
      const edit = event.target.closest("[data-edit-progress]");
      const del = event.target.closest("[data-delete-progress]");
      if (edit) openProgressModal(state.progress.find((entry) => entry.id === edit.getAttribute("data-edit-progress")));
      if (del) deleteProgressEntry(del.getAttribute("data-delete-progress"));
    });

    $("btn-export-csv").addEventListener("click", exportCsv);
    $("btn-export-fees-csv").addEventListener("click", exportFeesCsv);
    $("btn-export-progress-csv").addEventListener("click", exportProgressCsv);
    $("btn-export-json").addEventListener("click", exportJson);
    $("btn-import-json").addEventListener("click", importJson);

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (els.studentModal.classList.contains("open")) closeStudentModal();
      if (els.paymentModal.classList.contains("open")) closePaymentModal();
      if (els.progressModal.classList.contains("open")) closeProgressModal();
      closeSidebar();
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
    state.fees = store.fees;
    state.progress = store.progress;
    saveStore();
    els.sessionDate.value = todayISO();
    els.feesMonth.value = currentMonthISO();
    els.feesType.value = "monthly";
    loadDraftForDate(els.sessionDate.value);
    renderRoster();
    fillStudentFilter();
    fillFeesStudentFilter();
    fillProgressStudentFilter();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
