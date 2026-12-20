"use strict";

function setupNavigator({byId, element, action}) {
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
    finishEditing();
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
        const copy = thumbnailPaper(pages[target.dataset.index]);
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
