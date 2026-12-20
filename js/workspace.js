"use strict";

// 최근 작업과 설정 메뉴의 펼침 상태를 관리한다.
const PaperWorkspace = (() => {
  const byId = id => document.getElementById(id);
  const keys = {
    recent: "transcription.recentDocuments",
    folded: "transcription.foldedPanels",
  };
  let activeId = null;
  let lastSnapshot = "";
  let lastText = "";
  let ready = false;
  let toastTimer;
  const uid = () => crypto.randomUUID?.() || Date.now() + "-" + Math.random();

  function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function action(text, fn, className) {
    const button = element("button", text, className);
    button.type = "button";
    button.addEventListener("click", () => {
      try { fn(); } catch (error) { message(error.message); }
    });
    return button;
  }

  function message(text) {
    if (byId("library").open) {
      byId("library-status").textContent = text;
      return;
    }
    const toast = byId("paper-notice");
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3200);
  }

  function read(key) {
    const data = JSON.parse(localStorage.getItem(keys[key]) || "[]");
    if (!Array.isArray(data)) throw new Error("저장 목록을 읽지 못했습니다.");
    return data;
  }

  function write(key, rows) {
    try {
      localStorage.setItem(keys[key], JSON.stringify(rows));
    } catch {
      throw new Error("브라우저 저장 공간이 부족합니다. 기존 작업을 파일로 저장해 주세요.");
    }
  }

  function snapshot() {
    const data = {};
    for (const key of Object.keys(DEFAULT_APP_STATE)) data[key] = AppState[key];
    return data;
  }

  // 같은 작업의 연속 편집은 한 항목으로 묶는다.
  function remember() {
    if (!ready) return;
    const data = snapshot();
    const json = JSON.stringify(data);
    if (json === lastSnapshot) return activeId;
    if (!isDefaultState() && (data.sourceText.trim() || data.articleTitle.trim())) {
      const id = activeId || uid();
      const rows = read("recent").filter(row => row.id !== id);
      rows.unshift({ id, data, time: Date.now() });
      write("recent", rows.slice(0, SETTINGS.workspace.recentLimit));
      activeId = id;
    }
    lastSnapshot = json;
    lastText = data.sourceText;
    return activeId;
  }

  function forgetActive() {
    activeId = null;
    lastSnapshot = "";
    lastText = "";
  }

  function startDocument(data, id = null) {
    remember();
    forgetActive();
    activeId = id;
    applyPaperSettings(data);
    window.scrollTo(0, 0);
  }

  function useItem(row) {
    startDocument(readPaperSettings(row.data), row.id);
    byId("library").close();
    message("작업을 불러왔습니다.");
  }

  function drawLibrary() {
    const rows = read("recent");
    const list = byId("library-list");
    list.replaceChildren();
    byId("clear-history").disabled = !rows.length;
    if (!rows.length) {
      list.append(element("li", "최근 작업이 없습니다.", "library-empty"));
    }
    for (const row of rows) {
      const item = element("li");
      const info = element("div");
      const d = row.data;
      const title = d.articleTitle.trim() || d.sourceText.trim().slice(0, 30) || "제목 없음";
      const name = element("strong", title);
      name.title = title;
      info.append(name);
      const date = new Date(row.time).toLocaleString("ko-KR", {dateStyle:"short",timeStyle:"short"});
      info.append(element("small", date + " · " + splitCharacters(d.sourceText).length + "자" +
        (row.id === activeId ? " · 편집 중" : "")));
      info.append(element("small", d.sourceText.trim().slice(0, 65)));
      const apply = action("열기", () => useItem(row), "library-apply");
      const remove = action("삭제", () => {
        if (!confirm("‘" + title + "’ 항목을 목록에서 삭제할까요?")) return;
        write("recent", read("recent").filter(other => other.id !== row.id));
        if (row.id === activeId) activeId = null;
        drawLibrary();
        message("목록에서 삭제했습니다.");
      }, "library-delete");
      item.append(info, apply, remove);
      list.append(item);
    }
  }

  function openLibrary() {
    preparePrint();
    debouncedSave.flush();
    byId("library-info").textContent =
      "이 브라우저에 원문과 학생 정보를 포함한 최근 " + SETTINGS.workspace.recentLimit +
        "개 작업이 자동 저장됩니다.";
    byId("library-status").textContent = "";
    byId("library").showModal();
    try { drawLibrary(); } catch (error) { message(error.message); }
  }

  function setupLibrary() {
    byId("recent-work").onclick = openLibrary;
    byId("close-library").onclick = () => byId("library").close();
    byId("clear-history").onclick = () => {
      if (!confirm("최근 작업 목록을 모두 지울까요? 현재 편집 내용은 유지됩니다.")) return;
      localStorage.removeItem(keys.recent);
      activeId = null;
      lastSnapshot = JSON.stringify(snapshot());
      drawLibrary();
      message("최근 작업 목록을 비웠습니다.");
    };
    byId("snapshot-paper").onclick = () => {
      try {
        if (!AppState.sourceText.trim() && !AppState.articleTitle.trim()) return message("제목이나 원문을 입력하세요.");
        const rows = read("recent");
        rows.unshift({ id: uid(), data: snapshot(), time: Date.now() });
        write("recent", rows.slice(0, SETTINGS.workspace.recentLimit));
        drawLibrary();
        message("현재 작업의 사본을 저장했습니다.");
      } catch (error) { message(error.message); }
    };
    byId("new-paper").onclick = () => {
      try {
        startDocument({ ...DEFAULT_APP_STATE, articleTitle: "", sourceText: "" });
        byId("library").close();
        byId("section-3").hidden = false;
        byId("toggle-3").setAttribute("aria-expanded", "true");
        byId("source-text").focus();
      } catch (error) { message(error.message); }
    };
    const source = byId("source-text");
    source.addEventListener("paste", () => {
      if (source.value && source.selectionStart === 0 && source.selectionEnd === source.value.length) {
        try { remember(); forgetActive(); } catch (error) { message(error.message); }
      }
    }, true);
    source.addEventListener("input", () => {
      if (!source.value && lastText) forgetActive();
    });
  }

  function setupNavigator() {
    const dialog = byId("page-browser");
    const list = byId("page-thumbs");
    let observer;
    byId("close-browser").onclick = () => dialog.close();
    dialog.addEventListener("click", e => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      observer?.disconnect();
      list.replaceChildren();
    });
    window.addEventListener("beforeprint", () => {
      if (dialog.open) dialog.close();
    });
    byId("browse-pages").onclick = () => {
      preparePrint();
      const pages = Array.from(byId("pages-container").children);
      if (!pages.length) return;
      const current = Number(byId("total-pages-badge").textContent.match(/\d+/)?.[0]) || 1;
      const paper = pages[0].firstElementChild;
      const width = paper.offsetWidth;
      const height = paper.offsetHeight;
      const scale = 154 / Math.max(width, height);
      byId("browser-count").textContent = pages.length + "쪽";
      list.style.setProperty("--paper-w", width * scale + "px");
      list.style.setProperty("--paper-h", height * scale + "px");
      // 화면에 가까운 쪽만 복제하고 멀어진 쪽은 해제한다.
      observer = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          const frame = target.firstElementChild;
          if (!isIntersecting) {
            frame.replaceChildren();
            continue;
          }
          const copy = pages[target.dataset.index].firstElementChild.cloneNode(true);
          copy.classList.remove("print-page");
          copy.inert = true;
          copy.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
          Object.assign(copy.style, {
            width: width + "px", height: height + "px", transformOrigin: "top left",
            transform: "scale(" + scale + ")", margin: "0", boxShadow: "none",
          });
          frame.replaceChildren(copy);
        }
      }, { root: list, rootMargin: "200px" });
      pages.forEach((page, index) => {
        const kind = page.dataset.pageType === "source" ? "원문 읽기"
          : page.dataset.pageMode === "guide" ? "따라 쓰기"
          : page.dataset.pageType === "line" ? "빈 줄 노트" : "빈 원고지";
        const button = action("", () => {
          dialog.close();
          page.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
          updatePageBadge(index + 1, pages.length);
        }, "page-thumb");
        const frame = element("div", undefined, "thumb-frame");
        frame.setAttribute("aria-hidden", "true");
        button.dataset.index = index;
        if (index + 1 === current) button.setAttribute("aria-current", "page");
        button.append(frame, element("span", (index + 1) + "쪽 · " + kind));
        list.append(button);
        observer.observe(button);
      });
      dialog.showModal();
      const active = list.children[current - 1] || list.firstElementChild;
      active.focus({ preventScroll: true });
      active.scrollIntoView({ block: "center", behavior: "instant" });
    };
  }

  function setupSidebar() {
    const layout = byId("main-layout-container");
    const toggle = byId("sidebar-toggle");
    const handle = byId("sidebar-resize");
    const sidebar = byId("sidebar");
    const desktop = matchMedia("(min-width: 1024px)");
    const key = "transcription.sidebar";
    let width = 380;
    let collapsed = false;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Number.isFinite(saved?.width)) width = saved.width;
      collapsed = saved?.collapsed === true;
    } catch {}
    const save = () => {
      try { localStorage.setItem(key, JSON.stringify({ width, collapsed })); } catch {}
    };
    const maximum = () => Math.min(560, Math.floor(innerWidth / 2));
    function apply() {
      const actual = Math.max(340, Math.min(maximum(), width));
      layout.style.setProperty("--sidebar-width", actual + "px");
      sidebar.hidden = collapsed;
      handle.hidden = collapsed;
      handle.setAttribute("aria-valuemax", Math.max(340, maximum()));
      handle.setAttribute("aria-valuenow", actual);
      toggle.setAttribute("aria-expanded", String(!collapsed));
      toggle.title = collapsed ? "설정 메뉴 펼치기" : "설정 메뉴 접기";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.querySelector("span").textContent = toggle.title;
    }
    function resize(value) {
      width = Math.max(340, Math.min(maximum(), Math.round(value)));
      apply();
      adjustPreviewScale();
    }
    toggle.onclick = () => {
      const mobileMenuVisible = !desktop.matches && !collapsed &&
        sidebar.getBoundingClientRect().bottom > innerHeight / 2;
      if (desktop.matches || !mobileMenuVisible && !collapsed) rememberPreviewPosition();
      collapsed = !collapsed;
      apply();
      save();
      adjustPreviewScale();
      if (mobileMenuVisible || (!desktop.matches && !collapsed)) {
        window.scrollTo({ top: layout.offsetTop, behavior: "instant" });
      }
    };
    let grabOffset = 0;
    handle.onpointerdown = event => {
      if (event.button !== 0 || !event.isPrimary) return;
      // Safari에서 경계선 드래그가 텍스트 선택으로도 시작되지 않도록 한다.
      event.preventDefault();
      grabOffset = event.clientX - sidebar.getBoundingClientRect().right;
      handle.setPointerCapture(event.pointerId);
      layout.classList.add("resizing-menu");
    };
    handle.onpointermove = event => {
      if (handle.hasPointerCapture(event.pointerId)) resize(event.clientX - grabOffset);
    };
    handle.onlostpointercapture = () => {
      layout.classList.remove("resizing-menu");
      save();
    };
    handle.ondblclick = () => { resize(380); save(); };
    handle.onkeydown = event => {
      const step = event.shiftKey ? 40 : 10;
      const options = { ArrowLeft: sidebar.offsetWidth - step, ArrowRight: sidebar.offsetWidth + step,
        Home: 340, End: maximum(), Enter: 380 };
      if (!Object.hasOwn(options, event.key)) return;
      event.preventDefault();
      resize(options[event.key]);
      save();
    };
    window.addEventListener("resize", apply);
    apply();
  }

  function setupPanels() {
    for (const mode of ["portrait", "landscape"]) {
      byId("btn-" + mode).querySelector("svg").replaceWith(presetPaperIcon(mode));
    }
    const panel = byId("settings-panel");
    const sections = Array.from(panel.children).slice(0, 7);
    let folded = [];
    try { folded = read("folded"); } catch {}
    const save = () => {
      const closed = sections.map((_, i) => i + 1).filter(i => byId("section-" + i).hidden);
      for (const id of ["paper-extras", "guide-extras"]) {
        if (byId(id).open) closed.push(id);
      }
      try { write("folded", closed); } catch (error) { message(error.message); }
    };
    sections.forEach((section, index) => {
      const num = index + 1;
      const [head, controls] = section.children;
      const body = element("div");
      controls.before(body);
      body.append(controls);
      const title = head.firstElementChild || head;
      const button = element("button", title.textContent.trim(), "section-toggle");
      button.type = "button";
      button.id = "toggle-" + num;
      body.id = "section-" + num;
      button.setAttribute("aria-controls", body.id);
      if (title === head) {
        button.classList.add("section-heading");
        head.replaceWith(button);
      } else {
        if (head.tagName === "LABEL") {
          const group = element("div", undefined, head.className);
          group.append(...head.childNodes);
          head.replaceWith(group);
        }
        title.replaceWith(button);
      }
      const setOpen = open => {
        body.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
      };
      setOpen(!folded.includes(num));
      button.onclick = () => { setOpen(body.hidden); save(); };
    });
    for (const id of ["paper-extras", "guide-extras"]) {
      const details = byId(id);
      details.open = folded.includes(id);
      details.addEventListener("toggle", save);
    }
  }

  function init() {
    setupPanels();
    setupSidebar();
    setupNavigator();
    setupLibrary();
    lastText = AppState.sourceText;
    try {
      const draft = JSON.parse(localStorage.getItem("manuscriptPaperData") || "null");
      if (draft && "recentId" in draft) {
        lastSnapshot = JSON.stringify(snapshot());
        const restored = read("recent").find(row => row.id === draft.recentId);
        if (restored && JSON.stringify(restored.data) === lastSnapshot) activeId = restored.id;
      }
    } catch (error) { message(error.message); }
    ready = true;
  }

  return { init, remember, startDocument, forgetActive };
})();
