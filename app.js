const SCHOOL = { officeCode: "C10", schoolCode: "7150107", name: "부산중앙고등학교" };

const API_URL = "https://open.neis.go.kr/hub/mealServiceDietInfo";
const MEALS = [{ code: "1", name: "조식" }, { code: "2", name: "중식" }, { code: "3", name: "석식" }];
const ALLERGENS = ["", "난류", "우유", "메밀", "땅콩", "대두", "밀", "고등어", "게", "새우", "돼지고기", "복숭아", "토마토", "아황산류", "호두", "닭고기", "쇠고기", "오징어", "조개류", "잣"];
const mealsElement = document.querySelector("#meals");
const statusElement = document.querySelector("#status");
const refreshButton = document.querySelector("#refresh");
let displayedDate = "";
let loading = false;
let reloadPending = false;
let selectedDate = koreanToday();
let followToday = true;
const dateInput = document.querySelector("#meal-date");
const weekDays = document.querySelector("#week-days");
const KEY_STORAGE = "daily-table.neis-api-key";
const keyInput = document.querySelector("#api-key");
const settingsStatus = document.querySelector("#settings-status");
const ALLERGY_STORAGE = "daily-table.my-allergies";
const allergyStatus = document.querySelector("#allergy-status");
let myAllergies = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(ALLERGY_STORAGE) || "[]");
  if (Array.isArray(saved)) {
    myAllergies = new Set(saved.filter((code) => Number.isInteger(code) && code >= 1 && code <= 19));
  }
} catch {
  allergyStatus.textContent = "저장된 선택을 읽지 못했습니다. 다시 선택해 주세요.";
}

function updateAllergyHighlights() {
  mealsElement.querySelectorAll(".menu li").forEach((item) => {
    const codes = (item.dataset.allergens || "").split(",").map(Number);
    const matches = codes.filter((code) => myAllergies.has(code));
    item.classList.toggle("allergy-warning", matches.length > 0);
    const warning = item.querySelector(".allergy-alert");
    if (warning) {
      warning.hidden = matches.length === 0;
      warning.setAttribute("aria-label", `내 알레르기 포함: ${matches.map((code) => `${code} ${ALLERGENS[code]}`).join(", ")}`);
    }
  });
  document.querySelector("#allergy-count").textContent = myAllergies.size ? `· ${myAllergies.size}개 선택` : "";
}

ALLERGENS.forEach((name, code) => {
  if (!code) return;
  const label = document.createElement("label");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.value = String(code);
  checkbox.checked = myAllergies.has(code);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) myAllergies.add(code);
    else myAllergies.delete(code);
    updateAllergyHighlights();
    try {
      localStorage.setItem(ALLERGY_STORAGE, JSON.stringify([...myAllergies]));
      allergyStatus.textContent = "선택을 이 브라우저에 저장했습니다.";
    } catch {
      allergyStatus.textContent = "선택은 적용했지만 저장하지 못했습니다. 이 화면에서만 유지됩니다.";
    }
  });
  label.append(checkbox, `${code} ${name}`);
  document.querySelector("#allergy-options").append(label);
});

function readApiKey() {
  try {
    return (localStorage.getItem(KEY_STORAGE) || "").trim();
  } catch {
    settingsStatus.textContent = "브라우저 저장소를 사용할 수 없어 키 없이 조회합니다.";
    return "";
  }
}

settingsStatus.textContent = readApiKey()
  ? "저장된 인증키가 있습니다. 변경하려면 새 키를 입력하세요."
  : settingsStatus.textContent || "저장된 인증키가 없습니다. 키 없이 조회합니다.";

document.querySelector("#settings-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const key = keyInput.value.trim();
    if (key) localStorage.setItem(KEY_STORAGE, key);
    else localStorage.removeItem(KEY_STORAGE);
    keyInput.value = "";
    settingsStatus.textContent = key ? "이 브라우저에 인증키를 저장했습니다." : "인증키를 삭제했습니다. 키 없이 조회합니다.";
    loadMeals();
  } catch {
    keyInput.value = "";
    settingsStatus.textContent = "인증키를 저장하지 못했습니다. 브라우저 저장소 설정을 확인하세요.";
  }
});

document.querySelector("#delete-key").addEventListener("click", () => {
  keyInput.value = "";
  try {
    localStorage.removeItem(KEY_STORAGE);
    settingsStatus.textContent = "인증키를 삭제했습니다. 키 없이 조회합니다.";
    loadMeals();
  } catch {
    settingsStatus.textContent = "인증키를 삭제하지 못했습니다. 브라우저 저장소 설정을 확인하세요.";
  }
});

document.querySelector("#school-name").textContent = SCHOOL.name;
document.title = `${SCHOOL.name} · 오늘의 급식`;

// 기기의 시간대와 관계없이 한국 날짜로 조회합니다.
function koreanToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const value = (type) => parts.find((part) => part.type === type).value;
  return `${value("year")}${value("month")}${value("day")}`;
}

function toISODate(date) {
  return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
}

function shiftDate(date, days) {
  const value = new Date(`${toISODate(date)}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return `${String(value.getUTCFullYear()).padStart(4, "0")}${String(value.getUTCMonth() + 1).padStart(2, "0")}${String(value.getUTCDate()).padStart(2, "0")}`;
}

function renderDateNavigation() {
  const isoDate = toISODate(selectedDate);
  dateInput.value = isoDate;
  const todayElement = document.querySelector("#today");
  todayElement.dateTime = isoDate;
  todayElement.textContent = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", weekday: "long"
  }).format(new Date(`${isoDate}T12:00:00+09:00`));
  document.querySelector("#previous-day").disabled = selectedDate <= "19000101";
  document.querySelector("#next-day").disabled = selectedDate >= "99991231";
  const weekday = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  const monday = shiftDate(selectedDate, -((weekday + 6) % 7));
  const labels = ["월", "화", "수", "목", "금", "토", "일"];
  weekDays.replaceChildren();
  labels.forEach((label, index) => {
    const date = shiftDate(monday, index);
    const button = document.createElement("button");
    button.type = "button";
    button.className = `week-day${index >= 5 ? " weekend" : ""}`;
    const dayLabel = document.createElement("span");
    dayLabel.textContent = label;
    const dayNumber = document.createElement("span");
    dayNumber.textContent = String(Number(date.slice(-2)));
    button.append(dayLabel, dayNumber);
    button.setAttribute("aria-label", `${toISODate(date)} ${label}요일 급식`);
    button.setAttribute("aria-pressed", String(date === selectedDate));
    button.disabled = date.length !== 8 || date < "19000101" || date > "99991231";
    button.addEventListener("click", () => selectDate(date));
    weekDays.append(button);
  });
}

function selectDate(date) {
  if (!/^\d{8}$/.test(date) || date < "19000101" || date > "99991231") return;
  const parsed = new Date(`${toISODate(date)}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || shiftDate(date, 0) !== date) return;
  selectedDate = date;
  followToday = date === koreanToday();
  renderDateNavigation();
  // 이전 요청이 남아 있어도 새 날짜에 이전 식단이 표시되지 않게 합니다.
  renderMeals([], "불러오는 중입니다.");
  statusElement.className = "status";
  statusElement.textContent = "급식을 불러오는 중입니다.";
  loadMeals();
}

document.querySelector("#previous-day").addEventListener("click", () => selectDate(shiftDate(selectedDate, -1)));
document.querySelector("#next-day").addEventListener("click", () => selectDate(shiftDate(selectedDate, 1)));
document.querySelector("#go-today").addEventListener("click", () => selectDate(koreanToday()));
dateInput.addEventListener("change", () => {
  if (dateInput.value && dateInput.validity.valid) selectDate(dateInput.value.replace(/-/g, ""));
  else dateInput.value = toISODate(selectedDate);
});
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']")) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    selectDate(shiftDate(selectedDate, event.key === "ArrowLeft" ? -1 : 1));
  }
});

function parseDish(dish) {
  // 메뉴 끝의 (1.5.6.), (2), 1.5.6. 형태만 분리합니다.
  const match = dish.match(/\s*(?:\((\d+(?:\.\d+)*\.?)\)|((?:\d+\.)+\d*))\s*$/);
  if (!match) return { name: dish, allergens: [] };
  const codes = [...new Set((match[1] || match[2]).split(".").filter(Boolean).map(Number))];
  // 알 수 없는 번호는 원문에 남깁니다.
  if (codes.some((code) => !ALLERGENS[code])) return { name: dish, allergens: [] };
  const name = dish.slice(0, match.index).trim();
  if (!name) return { name: dish, allergens: [] };
  return { name, allergens: codes };
}

function renderMeals(rows = [], message = "등록된 급식이 없습니다.") {
  mealsElement.replaceChildren();
  for (const meal of MEALS) {
    const records = rows.filter((row) => String(row.MMEAL_SC_CODE) === meal.code);
    const card = document.createElement("article");
    card.className = "meal-card";
    const heading = document.createElement("h2");
    const number = document.createElement("span");
    number.className = "meal-number";
    number.textContent = `0${meal.code}`;
    heading.append(number, meal.name);
    card.append(heading);
    const dishes = records.flatMap((row) => String(row.DDISH_NM || "")
      .replace(/&lt;\s*br\s*\/?\s*&gt;/gi, "\n")
      .split(/<br\s*\/?\s*>|\r?\n/i)).map((dish) => dish.trim()).filter(Boolean);
    if (dishes.length) {
      const list = document.createElement("ul");
      list.className = "menu";
      for (const dish of dishes) {
        const item = document.createElement("li");
        const parsed = parseDish(dish);
        item.dataset.allergens = parsed.allergens.join(",");
        const warning = document.createElement("span");
        warning.className = "allergy-alert";
        warning.textContent = "⚠";
        warning.hidden = true;
        warning.setAttribute("role", "img");
        item.append(warning);
        const name = document.createElement("span");
        name.className = "dish-name";
        name.textContent = parsed.name;
        item.append(name);
        if (parsed.allergens.length) {
          const tags = document.createElement("span");
          tags.className = "allergen-tags";
          tags.setAttribute("aria-label", "알레르기 유발 식품");
          for (const code of parsed.allergens) {
            const tag = document.createElement("span");
            tag.className = "allergen-tag";
            tag.textContent = `${code} ${ALLERGENS[code]}`;
            tags.append(tag);
          }
          item.append(tags);
        }
        list.append(item);
      }
      card.append(list);
    } else {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = message;
      card.append(empty);
    }
    const calories = document.createElement("p");
    calories.className = "calories";
    calories.textContent = `열량 · ${records.map((row) => row.CAL_INFO).filter(Boolean).join(" / ") || "정보 없음"}`;
    card.append(calories);
    const nutrition = document.createElement("details");
    nutrition.className = "nutrition-info";
    const nutritionToggle = document.createElement("summary");
    nutritionToggle.textContent = "영양 정보 보기";
    nutrition.append(nutritionToggle);
    const nutrients = records.flatMap((row) => String(row.NTR_INFO || "")
      .replace(/&lt;\s*br\s*\/?\s*&gt;/gi, "\n")
      .split(/<br\s*\/?\s*>|\r?\n/i)).map((line) => line.trim()).filter(Boolean);
    if (nutrients.length) {
      const list = document.createElement("ul");
      list.className = "nutrition-list";
      for (const nutrient of nutrients) {
        const line = document.createElement("li");
        line.textContent = nutrient;
        list.append(line);
      }
      nutrition.append(list);
    } else {
      const unavailable = document.createElement("p");
      unavailable.className = "nutrition-empty";
      unavailable.textContent = "등록된 영양 정보가 없습니다.";
      nutrition.append(unavailable);
    }
    card.append(nutrition);
    mealsElement.append(card);
  }
  updateAllergyHighlights();
}

async function loadMeals() {
  if (loading) {
    reloadPending = true;
    return;
  }
  loading = true;
  refreshButton.disabled = true;
  mealsElement.setAttribute("aria-busy", "true");
  statusElement.className = "status";
  statusElement.textContent = "급식을 불러오는 중입니다.";
  if (followToday) selectedDate = koreanToday();
  displayedDate = selectedDate;
  const requestedDate = displayedDate;
  renderDateNavigation();
  renderMeals([], "불러오는 중입니다.");
  const params = new URLSearchParams({
    Type: "json", pIndex: "1", pSize: "5",
    ATPT_OFCDC_SC_CODE: SCHOOL.officeCode, SD_SCHUL_CODE: SCHOOL.schoolCode,
    MLSV_YMD: displayedDate
  });
  const controller = new AbortController();
  const apiKey = readApiKey();
  if (apiKey) params.set("KEY", apiKey);
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${API_URL}?${params}`, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (requestedDate !== selectedDate) return;
    const blocks = data.mealServiceDietInfo;
    const result = data.RESULT || blocks?.find((block) => block.head)?.head?.find((item) => item.RESULT)?.RESULT;
    if (result?.CODE === "INFO-200") {
      const message = requestedDate === koreanToday() ? "오늘은 급식이 없어요" : "선택한 날짜에는 급식이 없어요";
      renderMeals([], message);
      statusElement.textContent = message;
      return;
    }
    if (result && result.CODE !== "INFO-000") throw new Error(result.CODE);
    const rows = blocks?.find((block) => Array.isArray(block.row))?.row;
    if (!Array.isArray(rows)) throw new Error("예상하지 못한 응답 형식");
    if (rows.length === 0) {
      const message = requestedDate === koreanToday() ? "오늘은 급식이 없어요" : "선택한 날짜에는 급식이 없어요";
      renderMeals([], message);
      statusElement.textContent = message;
      return;
    }
    renderMeals(rows);
    const updated = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" }).format(new Date());
    statusElement.textContent = `나이스 최신 등록 정보 · ${updated} 확인`;
  } catch (error) {
    if (requestedDate !== selectedDate) return;
    statusElement.className = "status error";
    if (typeof SAMPLE_MEALS !== "undefined" && Array.isArray(SAMPLE_MEALS) && SAMPLE_MEALS.length) {
      renderMeals(SAMPLE_MEALS);
      mealsElement.querySelectorAll(".meal-number").forEach((label) => {
        label.textContent += " · 예시 데이터";
      });
      statusElement.textContent = error.name === "AbortError"
        ? "예시 데이터 · API 응답이 늦어 예시 식단을 표시합니다. 선택한 날짜의 실제 급식이 아닙니다."
        : "예시 데이터 · 급식을 불러오지 못해 예시 식단을 표시합니다. 선택한 날짜의 실제 급식이 아닙니다.";
    } else {
      renderMeals([], "급식 정보를 불러오지 못했습니다.");
      statusElement.textContent = "급식 조회와 예시 데이터 로딩에 실패했습니다. sample-data.js 파일이 같은 폴더에 있는지 확인하고 새로고침해 주세요.";
    }
  } finally {
    clearTimeout(timeout);
    loading = false;
    refreshButton.disabled = false;
    mealsElement.setAttribute("aria-busy", "false");
    if (reloadPending) {
      reloadPending = false;
      loadMeals();
    }
  }
}

refreshButton.addEventListener("click", loadMeals);
// 열린 화면은 5분마다 갱신하며, 다시 돌아왔을 때도 최신 정보를 조회합니다.
setInterval(() => { if (!document.hidden) loadMeals(); }, 5 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) loadMeals(); });
loadMeals();

// 급식 조회를 먼저 시작하고, 애니메이션은 별도로 불러옵니다.
function loadAnimationScript(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

async function initializeAnimations() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    await loadAnimationScript("https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js");
    await loadAnimationScript("https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js");
    if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.from(".hero-copy", { y: 20, opacity: 0, duration: 1.5, ease: "power2.out" });
  gsap.to(".table-object", { y: -65, rotation: 4, ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: 1.5 } });
  gsap.utils.toArray(".reveal").forEach((element) => {
    gsap.from(element, { y: 30, opacity: 0, duration: 1.2, ease: "power2.out",
      scrollTrigger: { trigger: element, start: "top 90%", once: true } });
  });
  gsap.to(".interlude-art", { scale: 1.1, yPercent: -6, ease: "none",
    scrollTrigger: { trigger: ".interlude", start: "top bottom", end: "bottom top", scrub: 2 } });
  } catch {
    // 외부 스크립트 로딩 실패 시에도 본문을 그대로 표시합니다.
    document.querySelectorAll(".hero-copy, .reveal").forEach((element) => {
      element.style.opacity = "1";
      element.style.visibility = "visible";
      element.style.transform = "none";
    });
  }
}
initializeAnimations();
