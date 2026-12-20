// 임시 저장 시각 UI 업데이트
function updateAutoSaveStatus() {
  const el = document.getElementById("auto-save-status");
  if (!el) return;
  if (!AppState.lastSavedTime) {
    el.textContent = "";
    return;
  }
  const d = new Date(AppState.lastSavedTime);
  if (isNaN(d.getTime())) {
    el.textContent = "";
    return;
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const date = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const seconds = String(d.getSeconds()).padStart(2, "0");

  el.style.whiteSpace = "pre-line";
  el.textContent =
    `${year}. ${month}. ${date}. ${hours}:${minutes}:${seconds} 로컬에 임시 저장 되었습니다.\n` +
    `(인터넷에는 어떠한 입력 데이터도 송신 되지 않습니다.)`;
}

// SVG 격자는 생성 시점의 computed color를 선 속성으로 저장한다.
// 불러오기 직후 다음 프레임에서 뼈대를 비워 새 색으로 다시 생성한다.
function refreshRenderedGridColors() {
  requestAnimationFrame(() => {
    document.querySelectorAll(".page-scale-wrapper").forEach((wrapper) => {
      delete wrapper.dataset.layoutSignature;
      delete wrapper.dataset.pageContentState;
    });
    renderPages();
  });
}

const draftKey = "manuscriptPaperData";
let knownDraft = null;
let storedSnapshot = "";
let storageUnavailable = false;
let draftConflict = false;

function saveNotice(text) {
  document.getElementById("auto-save-status").textContent = text;
}

function readDraft() {
  try {
    knownDraft = localStorage.getItem(draftKey);
  } catch {
    storageUnavailable = true;
  }
  return knownDraft;
}

function discardDraft() {
  debouncedSave.cancel();
  debouncedRender.cancel();
  try {
    if (localStorage.getItem(draftKey) === knownDraft) localStorage.removeItem(draftKey);
    knownDraft = null;
  } catch {
    storageUnavailable = true;
  }
}

function documentSnapshot(state = AppState) {
  return Object.fromEntries(Object.keys(DEFAULT_APP_STATE).map(key => [key, state[key]]));
}

function isDefaultState() {
  return Object.entries(DEFAULT_APP_STATE).every(([key, value]) =>
    typeof value === "number" ? Math.abs(AppState[key] - value) < 1e-6 : AppState[key] === value);
}

function saveToLocalStorage() {
  const snapshot = documentSnapshot();
  const json = JSON.stringify(snapshot);
  if (storageUnavailable) {
    saveNotice("브라우저 저장소를 사용할 수 없습니다. 저장하기로 파일을 보관하세요.");
    return;
  }
  if (storedSnapshot === json) return;
  try {
    // 다른 탭에서 바뀐 임시 저장은 보존하고 현재 탭은 별도 작업으로 남긴다.
    const latest = localStorage.getItem(draftKey);
    if (latest !== knownDraft && !draftConflict) {
      PaperWorkspace.forgetActive();
      draftConflict = true;
    }
    if (draftConflict && latest !== null) {
      const id = PaperWorkspace.remember();
      if (id) storedSnapshot = json;
      saveNotice("다른 탭의 임시 저장을 유지했습니다. " +
        (id ? "이 탭은 최근 작업에 따로 저장했습니다." : "이 탭은 파일로 저장하세요."));
      return;
    }
    draftConflict = false;
    if (isDefaultState()) {
      localStorage.removeItem(draftKey);
      knownDraft = null;
      AppState.lastSavedTime = null;
      storedSnapshot = json;
      updateAutoSaveStatus();
      return;
    }
    let recentId, historyFailed = false;
    try { recentId = PaperWorkspace.remember(); } catch { historyFailed = true; }
    const lastSavedTime = new Date().toISOString();
    const draft = JSON.stringify({ ...snapshot, recentId, lastSavedTime, sourceDividerVersion: 1 });
    localStorage.setItem(draftKey, draft);
    knownDraft = draft;
    AppState.lastSavedTime = lastSavedTime;
    storedSnapshot = json;
    updateAutoSaveStatus();
    if (historyFailed) saveNotice("임시 저장했습니다. 최근 작업 목록은 갱신하지 못했습니다.");
  } catch {
    saveNotice("임시 저장에 실패했습니다. 저장하기로 파일을 보관하세요.");
  }
}

window.addEventListener("pagehide", () => debouncedSave.flush());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) debouncedSave.flush();
});

// 로컬 스토리지 안전 수신 및 수화(Hydration)
function loadFromLocalStorage() {
  const saved = knownDraft;
  if (!saved) return;
  try {
    const data = JSON.parse(saved);
    // 0.122015도 버전 표식 없이 점선 값을 저장했다. 명시한 선택을 우선한다.
    Object.assign(AppState, readPaperSettings(data));
    if (typeof data.lastSavedTime === "string") AppState.lastSavedTime = data.lastSavedTime;
  } catch (err) {
    draftConflict = true;
    saveNotice("임시 저장 내용을 읽지 못했습니다.");
    console.error("로컬 스토리지 파싱 에러:", err);
  }
}

// 설정 JSON 파일 추출
async function exportSettings() {
  const json = JSON.stringify(documentSnapshot(), null, 2);

  if (window.showSaveFilePicker) {
    try {
      const fileHandle = await window.showSaveFilePicker({
        suggestedName: "필사용지설정.json",
        types: [
          {
            description: "JSON 파일",
            accept: { "application/json": [".json"] },
          },
        ],
      });
      const writable = await fileHandle.createWritable();
      await writable.write(json);
      await writable.close();
    } catch (err) {
      if (err.name !== "AbortError") showCustomAlert("저장 실패", "파일을 쓰지 못했습니다. 저장 위치와 권한을 확인해 주세요.");
    }
    return;
  }

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "필사용지설정.json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 설정 데이터 병합 수화
function importSettings(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";

  if (file.size > SETTINGS.workspace.importMiB * 1024 ** 2) {
    showCustomAlert("가져오기 실패", "설정 파일은 " + SETTINGS.workspace.importMiB + "MiB까지 열 수 있습니다.");
    return;
  }
  const reader = new FileReader();
  reader.onload = function (e) {
    let data;
    try {
      data = JSON.parse(e.target.result);
    } catch (error) {
      showCustomAlert("가져오기 실패", "올바른 설정 파일(JSON)이 아닙니다.");
      return;
    }

    try {
      const next = readPaperSettings(data);
      if (next.sourceText.length > SETTINGS.workspace.warningLength &&
          !confirm("긴 원문은 미리보기에 시간이 걸릴 수 있습니다. 계속 불러올까요?")) return;
      PaperWorkspace.startDocument(next);
    } catch (error) {
      showCustomAlert("가져오기 실패", `설정값을 확인해 주세요. (${error.message})`);
      return;
    }

  };
  reader.onerror = () => showCustomAlert("가져오기 실패", "설정 파일을 읽지 못했습니다.");
  reader.readAsText(file);
}

// 파일과 브라우저 보관함에 공통 적용한다.
function applyPaperSettings(next) {
  previewPosition = null;
  Object.assign(AppState, next);
  document.getElementById("pages-container").replaceChildren();
  applyLoadedDataToUI();

  syncPaperColors();
  setOrientation(AppState.orientation);
  saveToLocalStorage();
  refreshRenderedGridColors();
}
