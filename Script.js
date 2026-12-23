// إعداد الاتصال بوظيفة Supabase المنشورة.
const FUNCTION_URL = "https://lfmcskzffsowoezkxhel.supabase.co/functions/v1/quran-api";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sKPcnQXn3k9C7H-2wWbArg_eu4PtG6e";
const SESSION_STORAGE_KEY = "quran_tracker_session";

const STUDENTS = [
  "البراء عيد",
  "أحمد محمد",
  "محمد مصطفى",
  "محمد أحمد",
  "أدهم صبري",
  "عمر أشرف",
  "عبدالله محمود"
];

const DAYS = [
  { key: "sunday", name: "الأحد" },
  { key: "monday", name: "الاثنين" },
  { key: "tuesday", name: "الثلاثاء" },
  { key: "wednesday", name: "الأربعاء" },
  { key: "thursday", name: "الخميس" }
];

let currentUser = null;
let sessionToken = sessionStorage.getItem(SESSION_STORAGE_KEY);
let selectedWeekId = getWeekId();
let selectedDay = getCurrentDay();
const ARCHIVE_START_WEEK = "2026-12-20";
let weekSelector = null;
let data = createEmptyData();
let isSyncing = false;
let isSaving = false;
let messageTimeout = null;

const elements = {
  welcomeText: document.getElementById("welcomeText"),
  openLogin: document.getElementById("openLogin"),
  logoutBtn: document.getElementById("logoutBtn"),
  syncStatus: document.getElementById("syncStatus"),
  weekLabel: document.getElementById("weekLabel"),
  dayTabs: document.getElementById("dayTabs"),
  summaryTitle: document.getElementById("summaryTitle"),
  totalStudents: document.getElementById("totalStudents"),
  readCount: document.getElementById("readCount"),
  notReadCount: document.getElementById("notReadCount"),
  todayRate: document.getElementById("todayRate"),
  visibleCount: document.getElementById("visibleCount"),
  studentsTable: document.getElementById("studentsTable"),
  editPanel: document.getElementById("editPanel"),
  studentSelectContainer: document.getElementById("studentSelectContainer"),
  studentSelect: document.getElementById("studentSelect"),
  partSelect: document.getElementById("partSelect"),
  editInfo: document.getElementById("editInfo"),
  saveReading: document.getElementById("saveReading"),
  deleteReading: document.getElementById("deleteReading"),
  message: document.getElementById("message"),
  loginModal: document.getElementById("loginModal"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  codeInput: document.getElementById("codeInput"),
  loginError: document.getElementById("loginError"),
  loginBtn: document.getElementById("loginBtn"),
  closeLogin: document.getElementById("closeLogin")
};

function getCurrentDay() {
  const dayNumber = new Date().getDay();
  return dayNumber >= 0 && dayNumber <= 4
    ? DAYS[dayNumber].key
    : "sunday";
}

function getWeekId() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - date.getDay());

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function createEmptyData() {
  return {
    readings: {
      sunday: {},
      monday: {},
      tuesday: {},
      wednesday: {},
      thursday: {}
    }
  };
}

function isDatabaseConfigured() {
  return FUNCTION_URL.startsWith("https://") &&
    SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_") &&
    !SUPABASE_PUBLISHABLE_KEY.includes("ضع_المفتاح");
}

function setSyncStatus(message, state = "") {
  elements.syncStatus.textContent = message;
  elements.syncStatus.classList.remove("is-online", "is-error");

  if (state) {
    elements.syncStatus.classList.add(state);
  }
}

async function callApi(action, payload = {}) {
  const response = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_PUBLISHABLE_KEY
    },
    body: JSON.stringify({
      action,
      ...payload
    })
  });

  let result = {};

  try {
    result = await response.json();
  } catch {
    throw new Error(
      `استجابة غير مفهومة من الخادم (HTTP ${response.status})`
    );
  }

  if (!response.ok) {
    throw new Error(
      result.message ||
      result.error ||
      `خطأ HTTP ${response.status}`
    );
  }

  return result;
}

async function syncData(showError = false) {
  if (!isDatabaseConfigured()) {
    setSyncStatus(
      "أدخل المفتاح العام لـ Supabase أولًا",
      "is-error"
    );
    return false;
  }

  if (isSyncing || isSaving) return false;

  isSyncing = true;
  setSyncStatus("جارٍ تحديث السجل...");

  try {
    const result = await callApi("list", {
      week_id: selectedWeekId
    });

    const nextData = createEmptyData();

    (result.rows || []).forEach(row => {
      if (
        nextData.readings[row.day_key] &&
        STUDENTS.includes(row.student_name)
      ) {
        nextData.readings[row.day_key][row.student_name] =
          String(row.part);
      }
    });

    data = nextData;

    updateWeekLabel();
    renderAll();

    setSyncStatus(
      (result.rows || []).length
        ? "متصل · تم تحديث السجل"
        : "متصل · لا توجد قراءات في هذا الأسبوع",
      "is-online"
    );

    return true;

  } catch (error) {
    setSyncStatus(
      "تعذر الاتصال بقاعدة البيانات",
      "is-error"
    );

    if (showError) {
      showMessage(
        `لم يتم تحميل السجل: ${error.message}`,
        "error"
      );
    }

    return false;

  } finally {
    isSyncing = false;
  }
}

function updateWeekLabel() {
  const [year, month, day] = selectedWeekId
    .split("-")
    .map(Number);

  const startDate = new Date(year, month - 1, day);

  const formatted = new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(startDate);

  elements.weekLabel.textContent =
    `أسبوع يبدأ ${formatted}`;
}

function createWeekSelector() {
  weekSelector = document.createElement("select");

  weekSelector.id = "weekArchiveSelect";

  weekSelector.setAttribute(
    "aria-label",
    "اختر أسبوعًا لعرض سجله"
  );

  weekSelector.style.cssText = `
    display: block;
    width: 100%;
    max-width: 320px;
    margin-top: 12px;
    padding: 11px 14px;
    border: 1px solid #cce8d3;
    border-radius: 10px;
    background: white;
    color: #14532d;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    direction: rtl;
  `;

  const currentDate = new Date();
  currentDate.setHours(0, 0, 0, 0);

  currentDate.setDate(
    currentDate.getDate() - currentDate.getDay()
  );

  const [startYear, startMonth, startDay] =
    ARCHIVE_START_WEEK.split("-").map(Number);

  const startDate = new Date(
    startYear,
    startMonth - 1,
    startDay
  );

  let weekNumber = 0;

  for (
    let weekDate = new Date(currentDate);
    weekDate >= startDate;
    weekDate.setDate(weekDate.getDate() - 7)
  ) {
    const weekId = [
      weekDate.getFullYear(),
      String(weekDate.getMonth() + 1).padStart(2, "0"),
      String(weekDate.getDate()).padStart(2, "0")
    ].join("-");

    const option = document.createElement("option");

    option.value = weekId;

    const formatted = new Intl.DateTimeFormat("ar-EG", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(weekDate);

    option.textContent =
      weekNumber === 0
        ? `الأسبوع الحالي — ${formatted}`
        : `الأسبوع السابق — ${formatted}`;

    weekSelector.appendChild(option);

    weekNumber++;
  }

  weekSelector.value = selectedWeekId;

  weekSelector.addEventListener("change", async () => {
    selectedWeekId = weekSelector.value;

    selectedDay =
      selectedWeekId === getWeekId()
        ? getCurrentDay()
        : "sunday";

    updateWeekLabel();
    renderAll();

    await syncData(true);
  });

  elements.weekLabel.insertAdjacentElement(
    "afterend",
    weekSelector
  );
}

function getSelectedStudent() {
  return currentUser === "ADMIN"
    ? elements.studentSelect.value
    : currentUser;
}

function getWeeklyCount(student) {
  return DAYS.filter(day =>
    Boolean(data.readings[day.key][student])
  ).length;
}

function renderDayTabs() {
  elements.dayTabs.replaceChildren();

  DAYS.forEach(day => {
    const button = document.createElement("button");
    const count = Object.keys(
      data.readings[day.key]
    ).length;

    const name = document.createElement("span");
    const detail = document.createElement("small");

    button.type = "button";
    button.className = "day-tab";

    button.classList.toggle(
      "active",
      selectedDay === day.key
    );

    button.setAttribute(
      "aria-pressed",
      String(selectedDay === day.key)
    );

    name.textContent = day.name;
    detail.textContent = `${count} قرأوا`;

    button.append(name, detail);

    button.addEventListener("click", () => {
      selectedDay = day.key;
      updatePartSelect();
      renderAll();
    });

    elements.dayTabs.appendChild(button);
  });
}

function createCell(text, className = "") {
  const cell = document.createElement("td");

  cell.textContent = text;

  if (className) {
    cell.className = className;
  }

  return cell;
}

function renderTable() {
  elements.studentsTable.replaceChildren();

  const todayReadings = data.readings[selectedDay];
  let readCount = 0;

  STUDENTS.forEach(student => {
    const part = todayReadings[student];
    const weeklyCount = getWeeklyCount(student);

    const weeklyRate = Math.round(
      (weeklyCount / DAYS.length) * 100
    );

    const row = document.createElement("tr");

    if (part) readCount++;

    row.appendChild(createCell(student));

    const statusCell = document.createElement("td");
    const status = document.createElement("span");

    status.className =
      `status-chip ${part ? "is-read" : "is-not-read"}`;

    status.textContent = part
      ? "✓ قرأ"
      : "لم يقرأ";

    statusCell.appendChild(status);
    row.appendChild(statusCell);

    row.appendChild(
      createCell(part ? `الجزء ${part}` : "—")
    );

    const weeklyCell = document.createElement("td");
    weeklyCell.className = "weekly-cell";

    const weeklyText = document.createElement("span");
    weeklyText.className = "weekly-count";

    weeklyText.textContent =
      `${weeklyCount} من ${DAYS.length} أيام`;

    const track = document.createElement("progress");

    track.className = "weekly-progress";
    track.max = 100;
    track.value = weeklyRate;

    track.setAttribute(
      "aria-label",
      `إنجاز ${weeklyRate}%`
    );

    weeklyCell.append(weeklyText, track);
    row.appendChild(weeklyCell);

    row.appendChild(
      createCell(`${weeklyRate}%`, "rate-cell")
    );

    elements.studentsTable.appendChild(row);
  });

  const notReadCount = STUDENTS.length - readCount;

  const rate = Math.round(
    (readCount / STUDENTS.length) * 100
  );

  const dayName = DAYS.find(
    day => day.key === selectedDay
  ).name;

  elements.totalStudents.textContent = STUDENTS.length;
  elements.readCount.textContent = readCount;
  elements.notReadCount.textContent = notReadCount;
  elements.todayRate.textContent = `${rate}%`;

  elements.visibleCount.textContent =
    `${readCount} من ${STUDENTS.length} قرأوا`;

  elements.summaryTitle.textContent =
    `ملخص يوم ${dayName}`;
}

function renderStudentSelect() {
  const previousValue = elements.studentSelect.value;

  elements.studentSelect.replaceChildren();

  STUDENTS.forEach(student => {
    const option = document.createElement("option");

    option.value = student;
    option.textContent = student;

    elements.studentSelect.appendChild(option);
  });

  if (
    currentUser === "ADMIN" &&
    STUDENTS.includes(previousValue)
  ) {
    elements.studentSelect.value = previousValue;

  } else if (currentUser !== "ADMIN" && currentUser) {
    elements.studentSelect.value = currentUser;
  }
}

function updatePartSelect() {
  const student = getSelectedStudent();

  if (!student) return;

  elements.partSelect.value =
    data.readings[selectedDay][student] || "";
}

function renderEditPanel() {
  if (selectedWeekId !== getWeekId()) {
    elements.editPanel.hidden = true;
    return;
  }

  if (!currentUser) {
    elements.editPanel.hidden = true;
    return;
  }

  elements.editPanel.hidden = false;

  if (currentUser === "ADMIN") {
    elements.studentSelectContainer.hidden = false;

    elements.editInfo.textContent =
      "أنت داخل بصلاحيات المشرف، ويمكنك اختيار أي طالب لتعديل سجل قراءته.";

  } else {
    elements.studentSelectContainer.hidden = true;

    elements.editInfo.textContent =
      `أنت تسجل القراءة باسم: ${currentUser}.`;
  }

  renderStudentSelect();
  updatePartSelect();
}

function renderLoginState() {
  elements.welcomeText.textContent = !currentUser
    ? "أنت الآن في وضع المشاهدة العامة"
    : currentUser === "ADMIN"
      ? "تم الدخول بصلاحيات المشرف"
      : `تم الدخول باسم: ${currentUser}`;

  elements.welcomeText.previousElementSibling
    .classList.toggle(
      "is-logged-in",
      Boolean(currentUser)
    );

  elements.openLogin.hidden = Boolean(currentUser);
  elements.logoutBtn.hidden = !currentUser;
}

function renderAll() {
  renderDayTabs();
  renderTable();
  renderEditPanel();
  renderLoginState();
}

function showMessage(message, type = "success") {
  window.clearTimeout(messageTimeout);

  elements.message.textContent = message;
  elements.message.className = `message ${type}`;

  messageTimeout = window.setTimeout(() => {
    elements.message.textContent = "";
    elements.message.className = "message";
  }, 4500);
}

function setSavingState(isBusy) {
  elements.saveReading.disabled = isBusy;
  elements.deleteReading.disabled = isBusy;

  elements.saveReading.textContent = isBusy
    ? "جارٍ الحفظ..."
    : "حفظ القراءة";
}

async function saveReading() {
  if (!currentUser || !sessionToken) {
    showMessage(
      "يجب تسجيل الدخول أولًا.",
      "error"
    );
    return;
  }

  const student = getSelectedStudent();
  const part = elements.partSelect.value;

  if (!student) {
    showMessage("يرجى اختيار الطالب.", "error");
    return;
  }

  if (!part) {
    showMessage(
      "يرجى اختيار الجزء المقروء.",
      "error"
    );
    return;
  }

  isSaving = true;
  setSavingState(true);
  setSyncStatus("جارٍ حفظ القراءة...");

  try {
    await callApi("save", {
      token: sessionToken,
      week_id: getWeekId(),
      day_key: selectedDay,
      student_name: student,
      part: Number(part)
    });

    showMessage(
      `تم حفظ قراءة ${student} على السجل المشترك.`
    );

  } catch (error) {
    showMessage(
      `لم يتم حفظ القراءة: ${error.message}`,
      "error"
    );

  } finally {
    isSaving = false;
    setSavingState(false);
    await syncData();
  }
}

async function deleteReading() {
  if (!currentUser || !sessionToken) {
    showMessage(
      "يجب تسجيل الدخول أولًا.",
      "error"
    );
    return;
  }

  const student = getSelectedStudent();

  if (
    !student ||
    !data.readings[selectedDay][student]
  ) {
    showMessage(
      "لا توجد قراءة مسجلة لهذا الطالب في هذا اليوم.",
      "error"
    );
    return;
  }

  const dayName = DAYS.find(
    day => day.key === selectedDay
  ).name;

  if (
    !window.confirm(
      `هل تريد حذف قراءة ${student} ليوم ${dayName}؟`
    )
  ) {
    return;
  }

  isSaving = true;
  setSavingState(true);
  setSyncStatus("جارٍ حذف القراءة...");

  try {
    await callApi("delete", {
      token: sessionToken,
      week_id: getWeekId(),
      day_key: selectedDay,
      student_name: student
    });

    showMessage(
      "تم حذف القراءة من السجل المشترك."
    );

  } catch (error) {
    showMessage(
      `لم يتم حذف القراءة: ${error.message}`,
      "error"
    );

  } finally {
    isSaving = false;
    setSavingState(false);
    await syncData();
  }
}

function openLoginModal() {
  elements.loginModal.classList.add("show");

  elements.loginModal.setAttribute(
    "aria-hidden",
    "false"
  );

  elements.loginError.textContent = "";
  elements.codeInput.value = "";
  elements.codeInput.focus();
}

function closeLoginModal() {
  elements.loginModal.classList.remove("show");

  elements.loginModal.setAttribute(
    "aria-hidden",
    "true"
  );

  elements.loginError.textContent = "";
}

async function login() {
  const code = elements.codeInput.value.trim();

  if (!code) {
    elements.loginError.textContent =
      "اكتب رمز الدخول أولًا.";
    return;
  }

  if (!isDatabaseConfigured()) {
    elements.loginError.textContent =
      "إعداد المفتاح العام لـ Supabase غير مكتمل.";
    return;
  }

  elements.loginBtn.disabled = true;

  elements.loginError.textContent =
    "جارٍ التحقق من الرمز...";

  try {
    const result = await callApi("login", { code });

    sessionToken = result.token;
    currentUser = result.user;

    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      sessionToken
    );

    closeLoginModal();
    renderAll();

    showMessage(
      currentUser === "ADMIN"
        ? "تم الدخول بصلاحيات المشرف."
        : `مرحبًا ${currentUser}.`
    );

    await syncData();

  } catch (error) {
    elements.loginError.textContent =
      error.message === "INVALID_CODE"
        ? "الرمز غير صحيح."
        : error.message;

  } finally {
    elements.loginBtn.disabled = false;
  }
}

async function restoreSession() {
  if (!sessionToken || !isDatabaseConfigured()) {
    return;
  }

  try {
    const result = await callApi("session", {
      token: sessionToken
    });

    currentUser = result.user;

  } catch {
    sessionToken = null;
    currentUser = null;

    sessionStorage.removeItem(
      SESSION_STORAGE_KEY
    );
  }

  renderAll();
}

function attachEvents() {
  elements.openLogin.addEventListener(
    "click",
    openLoginModal
  );

  elements.closeLogin.addEventListener(
    "click",
    closeLoginModal
  );

  elements.modalBackdrop.addEventListener(
    "click",
    closeLoginModal
  );

  elements.loginBtn.addEventListener(
    "click",
    login
  );

  elements.codeInput.addEventListener(
    "keydown",
    event => {
      if (event.key === "Enter") login();
      if (event.key === "Escape") closeLoginModal();
    }
  );

  elements.logoutBtn.addEventListener(
    "click",
    () => {
      currentUser = null;
      sessionToken = null;

      sessionStorage.removeItem(
        SESSION_STORAGE_KEY
      );

      renderAll();
      showMessage("تم تسجيل الخروج.");
    }
  );

  elements.saveReading.addEventListener(
    "click",
    saveReading
  );

  elements.deleteReading.addEventListener(
    "click",
    deleteReading
  );

  elements.studentSelect.addEventListener(
    "change",
    updatePartSelect
  );
}

function initializeApp() {
  elements.totalStudents.textContent = STUDENTS.length;

  createWeekSelector();
  updateWeekLabel();

  attachEvents();
  renderAll();

  if (!isDatabaseConfigured()) {
    setSyncStatus(
      "أدخل المفتاح العام لـ Supabase أولًا",
      "is-error"
    );

    if (elements.tableNote) {
      elements.tableNote.textContent =
        "أضف المفتاح العام من إعدادات Supabase إلى Script.js لتفعيل السجل المشترك.";
    }

    return;
  }

  restoreSession().then(() => syncData(true));

  window.setInterval(() => {
    if (
      getCurrentDay() !== selectedDay &&
      DAYS.some(day => day.key === selectedDay)
    ) {
      // لا نغيّر اليوم المختار تلقائيًا أثناء استخدام الصفحة.
    }

    syncData();

  }, 10000);
}

initializeApp();