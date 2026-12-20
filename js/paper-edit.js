"use strict";

function studentFieldInput(target) {
  for (const field of ["school", "grade", "name"]) {
    if (target.classList.contains(field + "-placeholder")) {
      return document.getElementById("input-" + field);
    }
  }
  return null;
}

function limitStudentField(text) {
  return studentText(text, SETTINGS.workspace.studentLimit);
}

function bindDocumentEvents() {
  // 한글 조합 중에는 편집 중인 DOM을 교체하지 않는다.
  document.addEventListener("compositionend", (e) => {
    if (e.target.matches("#input-school, #input-grade, #input-name") || studentFieldInput(e.target)) {
      e.target.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  // 엔터키 줄바꿈 무효화
  document.addEventListener("keydown", (e) => {
    const target = e.target;
    if (target.hasAttribute("contenteditable")) {
      const isSingleLineField =
        target.classList.contains("school-placeholder") ||
        target.classList.contains("grade-placeholder") ||
        target.classList.contains("name-placeholder") ||
        target.classList.contains("title-placeholder") ||
        target.classList.contains("mini-header-left") ||
        target.classList.contains("mini-header-center") ||
        target.classList.contains("footer-label-source") ||
        target.classList.contains("footer-label-guide") ||
        target.classList.contains("footer-label-empty");

      if (isSingleLineField && e.key === "Enter") {
        e.preventDefault();
        target.blur();
      }
    }
  });

  // 지면 실시간 편집 내용 싱크
  document.addEventListener("input", (e) => {
    const target = e.target;
    if (!target.hasAttribute("contenteditable")) return;

    if (target.innerHTML === "<br>") {
      target.innerHTML = "";
    }

    let txt = target.textContent;
    const input = studentFieldInput(target);
    if (input) {
      if (txt.length > SETTINGS.workspace.studentLimit) {
        if (e.isComposing) return;
        txt = limitStudentField(txt, input);
        target.textContent = txt;
        window.getSelection()?.collapse(target, target.childNodes.length);
      }
    }

    if (target.classList.contains("school-placeholder")) {
      AppState.schoolName = txt === "" ? " " : txt;
      document.getElementById("input-school").value =
        AppState.schoolName === " " ? "" : AppState.schoolName;
      syncMetadata("school-placeholder", AppState.schoolName, target);
    } else if (target.classList.contains("grade-placeholder")) {
      AppState.gradeInfo = txt === "" ? " " : txt;
      document.getElementById("input-grade").value =
        AppState.gradeInfo === " " ? "" : AppState.gradeInfo;
      syncMetadata("grade-placeholder", AppState.gradeInfo, target);
    } else if (target.classList.contains("name-placeholder")) {
      AppState.studentName = txt;
      document.getElementById("input-name").value = AppState.studentName;
      syncMetadata("name-placeholder", AppState.studentName, target);
    } else if (target.classList.contains("title-placeholder")) {
      AppState.articleTitle = txt;
      document.getElementById("input-title").value = AppState.articleTitle;
      syncMetadata("title-placeholder", AppState.articleTitle, target);
      document.title = AppState.articleTitle
        ? AppState.articleTitle
        : "필사 용지 만들기";
      syncMetadata("mini-header-center", AppState.articleTitle, null);
    } else if (target.classList.contains("mini-header-left")) {
      AppState.headerLeftText = txt;
      syncMetadata("mini-header-left", AppState.headerLeftText, target);
    } else if (target.classList.contains("mini-header-center")) {
      AppState.articleTitle = txt;
      document.getElementById("input-title").value = AppState.articleTitle;
      syncMetadata("mini-header-center", AppState.articleTitle, target);
      syncMetadata("title-placeholder", AppState.articleTitle, null);
      document.title = AppState.articleTitle
        ? AppState.articleTitle
        : "필사 용지 만들기";
    } else if (target.classList.contains("footer-label-source")) {
      AppState.customFooterSourceText = txt;
      syncMetadata("footer-label-source", txt, target);
    } else if (target.classList.contains("footer-label-guide")) {
      AppState.customFooterGuideText = txt;
      syncMetadata("footer-label-guide", txt, target);
    } else if (target.classList.contains("footer-label-empty")) {
      AppState.customFooterEmptyText = txt;
      syncMetadata("footer-label-empty", txt, target);
    }

    debouncedSave();
  });

  // 클립보드 붙여넣기 퓨어텍스트 치환 안전 가드
  document.addEventListener("paste", (e) => {
    const target = e.target;
    const isTargetEditable =
      target.hasAttribute("contenteditable") || target.id === "source-text";
    if (!isTargetEditable) return;

    e.preventDefault();
    let text = (e.clipboardData || window.clipboardData).getData("text/plain");
    text = text.replace(/\r\n?/g, "\n");

    if (target.id === "source-text") {
      text = text.replace(/\n{3,}/g, "\n\n");
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const currentVal = target.value;
      // 본문 끝에 붙일 때만 복사 과정에서 딸려 온 마지막 빈 줄을 정리한다.
      if (end === currentVal.length && text.trim()) {
        text = text.replace(/\n\s*$/u, "");
      }
      target.value =
        currentVal.substring(0, start) + text + currentVal.substring(end);
      target.selectionStart = target.selectionEnd = start + text.length;
      target.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      text = text.replace(/\n/g, " ");

      const selection = window.getSelection();
      if (selection.rangeCount) {
        const range = selection.getRangeAt(0);
        const input = studentFieldInput(target);
        if (input) {
          const remaining = SETTINGS.workspace.studentLimit -
            splitCharacters(target.textContent).length + splitCharacters(range.toString()).length;
          text = studentText(text, remaining);
          if (!text) return;
        }
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);

        range.setStartAfter(textNode);
        range.setEndAfter(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
      } else if (document.queryCommandSupported("insertText")) {
        document.execCommand("insertText", false, text);
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  document.addEventListener(
    "blur",
    (e) => {
      const target = e.target;
      if (!target.hasAttribute("contenteditable")) return;

      if (target.textContent.trim() === "") {
        target.innerHTML = "";
      }

      if (
        target.classList.contains("title-placeholder") ||
        target.classList.contains("mini-header-center") ||
        target.classList.contains("mini-header-left") ||
        target.matches(".footer-label-source,.footer-label-guide,.footer-label-empty")
      ) {
        updateHeaderAndTitle();
        debouncedRender();
      }
    },
    true,
  );
}
