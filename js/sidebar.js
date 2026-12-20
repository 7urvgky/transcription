"use strict";

function setupSidebar(byId) {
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
