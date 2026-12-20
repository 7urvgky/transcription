"use strict";

function finishEditing() {
  const active = document.activeElement;
  if (active?.isContentEditable) active.blur();
  debouncedRender.flush();
}

function preparePrint() {
  finishEditing();
  renderPendingPages();
}

function printDocument() {
  preparePrint();
  if (hasClippedCaption() && !confirm("긴 제목이나 꼬리말은 인쇄 영역을 벗어난 부분이 생략됩니다. 그대로 인쇄할까요?")) return;
  window.print();
}

window.addEventListener("beforeprint", preparePrint);
