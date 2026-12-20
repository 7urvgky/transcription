"use strict";

// 2. 페이지 스펙 모델링 생성부
function buildPageSpecs(optRows) {
  const pageSpecs = [];

  // A4 원문 읽기 지면
  if (!AppState.excludeFirstPage) {
    const paragraphs = AppState.sourceText.split(/\r\n?|\n/);
    const sourcePages = SourcePageEngine.paginateSourceText(paragraphs);
    sourcePages.forEach((pageData, sIdx) => {
      pageSpecs.push({
        type: "source",
        sIdx: sIdx,
        totalSourcePages: sourcePages.length,
        pageData: pageData,
      });
    });
  }

  if (!AppState.patternGuide && !AppState.patternEmpty && pageSpecs.length) return pageSpecs;

  // 원고지 및 줄노트 지면 계산
  const isLineNote = AppState.gridCols === "line";
  const cols = isLineNote ? 1 : Number(AppState.gridCols);
  const data = isLineNote
    ? SourcePageEngine.splitTextForLineNote(AppState.sourceText, lineNoteMetrics().limit)
    : ManuscriptEngine.parseTextToManuscriptCells(AppState.sourceText, cols);

  const renderingModes = [];
  if (AppState.patternGuide) renderingModes.push("guide");
  if (AppState.patternEmpty) renderingModes.push("empty");
  if (!renderingModes.length && !pageSpecs.length) renderingModes.push("empty");

  renderingModes.forEach((currentMode) => {
    // 본보기와 연습 줄을 한 쌍으로 배치한다. 홀수 행의 마지막 줄은 사용하지 않는다.
    const paired = currentMode === "guide" && AppState.practiceRows && optRows >= 2;
    const perPage = cols * (paired ? Math.floor(optRows / 2) : optRows);
    const totalGridPages = Math.ceil(data.length / perPage) || 1;
    for (let pageIdx = 0; pageIdx < totalGridPages; pageIdx++) {
      const rows = [];
      if (currentMode === "guide") {
        const start = pageIdx * perPage;
        const end = Math.min(start + perPage, data.length);
        for (let i = start; i < end; i += cols) {
          rows.push(...data.slice(i, i + cols));
          if (paired) rows.length += cols;
        }
      }
      pageSpecs.push({
        type: isLineNote ? "line" : "grid",
        pageIdx,
        totalGridPages,
        rows,
        currentMode: currentMode,
      });
    }
  });

  return pageSpecs;
}

// 1. renderPages() 전체 조판 엔진 책임 분배 실행계획부
