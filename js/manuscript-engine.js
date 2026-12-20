"use strict";

const ManuscriptEngine = {};

const A4_PAGE_WIDTH_PORTRAIT = 210;
const A4_PAGE_HEIGHT_PORTRAIT = 297;

const A4_PAGE_WIDTH_LANDSCAPE = 297;
const A4_PAGE_HEIGHT_LANDSCAPE = 210;

ManuscriptEngine.getUsableGridWidthMm = function () {
  const width = AppState.orientation === "portrait" ? A4_PAGE_WIDTH_PORTRAIT : A4_PAGE_WIDTH_LANDSCAPE;
  return width - 2 * SETTINGS.layout.pageSidePadding;
};

// =====================================================
// 공통 좌표 상수
// =====================================================

// 원고지 중앙, 문장부호 Y 위치
const CENTER_Y = 50;
const PERIOD_Y = 74; // 마침표/쉼표 높이
const QUOTE_Y = 32; // 따옴표 높이

// =====================================================
//원고지 마지막 칸에 문장 부호 같이 넣기
// =====================================================
const SQUEEZED_CHAR_X = 36; // 본문 글자 X 위치
const SQUEEZED_SINGLE_PUNCT_X = 85; // 문장부호 X 위치

// =====================================================
// 단일 문장부호 위치
// =====================================================
const SINGLE_PERIOD_X = 25;

const SINGLE_OPEN_QUOTE_X = 75;
const SINGLE_CLOSE_QUOTE_X = 25;

const SINGLE_NORMAL_X = 50;

// =====================================================
// 특수 조합 좌표
// =====================================================

// periodQuote
const PERIOD_QUOTE_CHAR_X = 25;
const PERIOD_QUOTE_PUNCT_X = 75;

// quoteFirst
const QUOTE_FIRST_QUOTE_X = 25;
const QUOTE_FIRST_SYMBOL_X = 75;

// symbolFirst
const SYMBOL_FIRST_SYMBOL_X = 30;
const SYMBOL_FIRST_QUOTE_X = 75;

// doublePunct
const DOUBLE_PUNCT_1_X = 30;
const DOUBLE_PUNCT_2_X = 70;

// =====================================================
// 문장부호 Y 좌표 계산
// =====================================================

// 원문은 그대로 두고 부호의 역할을 판정할 때만 전각 표기를 통일한다.
function markKey(char) {
  if (char === "。") return ".";
  if (char === "、") return ",";
  if (/^[！-～]$/u.test(char)) return String.fromCharCode(char.charCodeAt(0) - 0xfee0);
  return char;
}

const openingBrackets = new Set("([{<「『〈《【〔〖");
const closingBrackets = new Set(")]}>」』〉》】〕〗");
const isPeriodOrComma = c => c === "." || c === ",";
const isSymbol = c => c === "!" || c === "?";
const isEndMark = c => isPeriodOrComma(c) || isSymbol(c);
const isDigit = c => /^[0-9]$/.test(c);
const isLatin = c => /^[A-Za-z]$/.test(c);
const isUppercase = c => /^[A-Z]$/.test(c);

// 한 글자짜리 문장부호·기호는 실제 획을 기준으로 정렬한다.
// 이모지와 여러 문자로 합성한 글자는 브라우저의 조판을 유지한다.
function isGridMark(char) {
  return /^[\p{P}\p{S}]$/u.test(char) && !/\p{Emoji_Presentation}/u.test(char);
}

function getPunctY(char) {
  const key = markKey(char);
  if (/^[「『]$/.test(key)) return 33;
  if (/^[」』]$/.test(key)) return 67;
  if (isPeriodOrComma(key)) return PERIOD_Y;
  if (key === "_") return 82;
  if (/^[′″‴`´]$/.test(key)) return QUOTE_Y;
  return /^[“‘”’"']$/.test(key) ? QUOTE_Y : CENTER_Y;
}

// 입력값을 고치지 않고, 줄이나 쪽을 나누기 전에 문단별로 표시용 글을 만든다.
function displayQuotes(paragraph) {
  if (!/["'＂＇]/.test(paragraph)) return paragraph;
  const chars = Array.from(paragraph);
  const pending = new Map();
  for (let i = 0; i < chars.length; i++) {
    const mark = chars[i];
    if (!/["'＂＇]/.test(mark)) continue;
    const single = markKey(mark) === "'";
    const prev = chars[i - 1], next = chars[i + 1];
    if (single && isLatin(prev) && isLatin(next)) {
      chars[i] = "’";
      continue;
    }
    const start = pending.get(mark);
    const afterBoundary = !prev || /\s/.test(prev) || openingBrackets.has(markKey(prev));
    const hasContent = next && !/\s/.test(next) && next !== mark;
    // 따옴표로 감싼 숫자와 피트·인치 표시를 구분한다.
    if (/[0-9０-９]/.test(prev) && (start === undefined ||
        (single && /[0-9０-９]/.test(next)))) continue;
    if (start !== undefined && !afterBoundary && i > start + 1) {
      chars[start] = single ? "‘" : "“";
      chars[i] = single ? "’" : "”";
      pending.delete(mark);
    } else if (hasContent && (afterBoundary || !isEndMark(markKey(next)))) {
      pending.set(mark, i);
    }
  }
  return chars.join("");
}

// 칸을 합치기 전에 문단 단위로 판단해야 줄 경계에서도 따옴표 방향이 유지된다.
function manuscriptMarks(chars) {
  const keys = chars.map(markKey);
  const openQuotes = new Set();
  return keys.map((key, i) => {
    const prev = keys[i - 1], next = keys[i + 1];
    let quote = "";
    if (key === "’" && isLatin(prev) && isLatin(next)) quote = "apostrophe";
    else if (key === "“" || key === "‘") quote = "open";
    else if (key === "”" || key === "’") quote = "close";
    else if (key === '"' || key === "'") {
      if (key === "'" && isLatin(prev) && isLatin(next)) {
        quote = "apostrophe";
      } else if (/[0-9０-９]/.test(prev)) {
        // 표시용 변환 뒤 숫자 옆에 남은 직선 부호는 단위로 보고 앞 숫자에 붙인다.
        quote = "close";
      } else if (openQuotes.has(key)) {
        quote = "close";
        openQuotes.delete(key);
      } else if (!prev || /\s/.test(prev) || openingBrackets.has(prev) ||
                 (next && !/\s/.test(next) && !closingBrackets.has(next) && !isEndMark(next))) {
        quote = "open";
        openQuotes.add(key);
      } else {
        quote = "close";
      }
    }
    const opens = quote === "open" || openingBrackets.has(key);
    const closes = quote === "close" || closingBrackets.has(key) || isEndMark(key);
    return { key, quote, opens, closes };
  });
}

function manuscriptPair(first, second) {
  if (!second) return null;
  const a = first.key, b = second.key;
  if (isPeriodOrComma(a) && second.quote === "close") return "isPeriodQuoteCombo";
  if (isSymbol(a) && second.quote === "close") return "isSymbolFirstCombo";
  if (first.quote === "open" && isSymbol(b)) return "isQuoteFirstCombo";
  if ((isSymbol(a) && isSymbol(b)) || (isPeriodOrComma(a) && a === b)) return "isDoublePunct";
  return null;
}

// 결합 문자와 이모지 한 묶음을 한 글자로 처리한다.
const graphemeSegmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("ko", { granularity: "grapheme" }) : null;

function splitCharacters(text) {
  if (!graphemeSegmenter || !/[\u0300-\u036f\u1100-\u11ff\u200d\u3099\u309a\ufe00-\ufe0f\ud800-\udfff]/.test(text)) {
    return Array.from(text);
  }
  return Array.from(graphemeSegmenter.segment(text), item => item.segment);
}

// 마침표 세 개는 원고지에서만 한 칸짜리 줄임표로 묶는다.
function manuscriptUnits(paragraph) {
  const chars = splitCharacters(displayQuotes(paragraph));
  const units = [];
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if ((char === "." || char === "．") && chars[i + 1] === char && chars[i + 2] === char) {
      units.push(char.repeat(3));
      i += 2;
    } else {
      units.push(char);
    }
  }
  return units;
}

const isEllipsis = c => c === "..." || c === "．．．" || c === "…";
const isLongDash = c => c === "―" || c === "—";

function unitWidth(char, next) {
  return isLongDash(char) || (isEllipsis(char) && isEllipsis(next)) ? 2 : 1;
}

ManuscriptEngine.cachedParsedCells = null;
ManuscriptEngine.lastParsedText = "";
ManuscriptEngine.lastParsedCols = null;

ManuscriptEngine.parseTextToManuscriptCells = function (text, cols) {
  if (
    ManuscriptEngine.cachedParsedCells &&
    ManuscriptEngine.lastParsedText === text &&
    ManuscriptEngine.lastParsedCols === cols
  ) {
    return ManuscriptEngine.cachedParsedCells;
  }
  // =====================================================
  // 원고지 문자 종류
  // =====================================================
  const cells = [];
  const paragraphs = text.split(/\r\n?|\n/);

  const fill = count => {
    for (let i = 0; i < count; i++) {
      cells.push({ char: "", isSpace: true, isParagraphFiller: true });
    }
  };

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      fill(cols);
      continue;
    }
    cells.push({ char: " ", isSpace: true, isParagraphStartSpace: true });
    const chars = manuscriptUnits(paragraph);
    const marks = manuscriptMarks(chars);
    for (let i = 0; i < chars.length; i++) {
      const char = chars[i], next = chars[i + 1];
      const mark = marks[i];
      const col = cells.length % cols;
      const prev = cells[cells.length - 1];

      // 줄 끝은 일반 조합과 별개로 처리한다. 이미 들어 있는 부호도 상한에 포함한다.
      if (col === 0 && mark.closes && !prev.isSpace && !prev.ellipsis) {
        const attached = prev.squeezedPunct || "";
        const lastKey = markKey(prev.char);
        const punctuation = (attached && !prev.isSqueezed) || isEndMark(lastKey) ||
          closingBrackets.has(lastKey) || openingBrackets.has(lastKey) ||
          prev.quote || /^[~:;]$/.test(lastKey);
        if ((punctuation ? 1 : 0) + attached.length < 2) {
          prev.squeezedPunct = attached + char;
          prev.isSqueezed = true;
          continue;
        }
      }

      if (char === " ") {
        if (col === 0) continue;
        if (isPeriodOrComma(markKey(prev.char)) && !prev.isPeriodQuoteCombo) continue;
        cells.push({ char, isSpace: true });
        continue;
      }

      // 연속된 여는 부호와 다음 글자가 들어갈 자리가 없으면 함께 다음 줄로 보낸다.
      if (mark.opens && !marks[i - 1]?.opens && col > 0) {
        let j = i + 1;
        while (marks[j]?.opens) j++;
        const needed = j - i + unitWidth(chars[j], chars[j + 1]);
        if (needed > cols - col && needed <= cols) fill(cols - col);
      }

      // 긴 줄표와 여섯 점 줄임표를 줄이나 쪽 경계에서 나누지 않는다.
      const width = unitWidth(char, next);
      if (width === 2 && cells.length % cols === cols - 1) fill(1);
      if (isLongDash(char)) {
        cells.push({ char, longDash: true }, { char: "", isSpace: true, dashTail: true });
        continue;
      }
      if (isEllipsis(char)) {
        cells.push({ char, ellipsis: true });
        if (width === 2) cells.push({ char: chars[++i], ellipsis: true });
        continue;
      }

      const combo = manuscriptPair(mark, marks[i + 1]);
      if (combo) {
        cells.push({ char, squeezedPunct: next, [combo]: true });
        i++;
      } else if (isDigit(char) || isLatin(char)) {
        // 숫자와 단위는 분리한다. 영문 대문자끼리는 한 칸씩 쓴다.
        const pair = isDigit(char) ? isDigit(next)
          : isLatin(next) && !(isUppercase(char) && isUppercase(next));
        cells.push({ char: pair ? char + next : char, isAlphanumeric: true });
        if (pair) i++;
      } else {
        const cell = { char };
        if (mark.quote) cell.quote = mark.quote;
        if (openingBrackets.has(mark.key)) cell.bracket = "open";
        if (closingBrackets.has(mark.key)) cell.bracket = "close";
        cells.push(cell);
      }
    }
    fill((cols - cells.length % cols) % cols);
  }

  ManuscriptEngine.lastParsedText = text;
  ManuscriptEngine.lastParsedCols = cols;
  ManuscriptEngine.cachedParsedCells = cells;

  return cells;
};

// 실제 인쇄 글꼴과 A4 폭으로 머리말, 실선, 꼬리말 높이를 측정한다.
// 보이는 쪽과 숨긴 쪽의 줄 수가 같도록 두 종류의 꼬리말을 항상 측정한다.
ManuscriptEngine.calculateGridAvailableHeightMm = function (lineNote = false) {
  const portrait = AppState.orientation === "portrait";
  const height = portrait ? A4_PAGE_HEIGHT_PORTRAIT : A4_PAGE_HEIGHT_LANDSCAPE;
  const width = portrait ? A4_PAGE_WIDTH_PORTRAIT : A4_PAGE_WIDTH_LANDSCAPE;
  const { pageTopPadding: top, pageBottomPadding: bottom, pageSidePadding: side } = SETTINGS.layout;
  const { gridLineGap, footerBottom } = SETTINGS.manuscript;
  const centered = useCenteredManuscript();
  const page = document.createElement("div");
  page.className = "a4-page print-page " + AppState.orientation + "-page";
  page.style.cssText = `position:absolute;left:-100000px;top:0;visibility:hidden;
    pointer-events:none;width:${width}mm;height:${height}mm;margin:0;padding:0`;
  const inner = document.createElement("div");
  inner.className = "print-page-inner";
  inner.style.padding = `${top}mm ${side}mm ${bottom}mm`;
  page.appendChild(inner);
  document.body.appendChild(page);
  try {
    const header = buildHeaderHTML(getBlankPlaceholders());
    if (lineNote) {
      if (!centered) inner.append(createPageHeading("line", header, AppState.articleTitle));
    } else {
      inner.append(...createGridPageHeader(header, AppState.articleTitle));
      inner.append(createHorizontalLine(gridLineGap));
    }
    // display:none 실선의 좌표는 0이므로 별도의 높이 없는 기준점을 사용한다.
    const end = document.createElement("div");
    if (lineNote && !centered) end.style.marginTop = SETTINGS.linenote.notetopmargin + "mm";
    inner.append(end);
    const makeFooter = lineNote ? createLineNoteFooter : createGridFooter;
    const footers = ["guide", "empty"].map(currentMode => {
      const footer = makeFooter({pageIdx: 0, totalGridPages: 1, currentMode});
      inner.append(footer);
      return footer;
    });
    const mm = 25.4 / 96;
    const used = (end.getBoundingClientRect().top - inner.getBoundingClientRect().top) * mm;
    const footerHeight = Math.max(...footers.map(el => el.getBoundingClientRect().height)) * mm;
    // 실선과 꼬리말이 반올림 오차로 닿지 않도록 한다. 줄 노트의 마지막 선은 행 바깥으로 나온다.
    const footerSpace = footerBottom + footerHeight + (lineNote ? 0.8 : 0.2);
    if (centered) {
      const rules = lineNote ? 0 : Math.max(0, used - top);
      const margins = Math.max(top + bottom + footerHeight, 2 * footerSpace);
      return Math.max(0, height - margins - rules);
    }
    return Math.max(0, height - used - Math.max(bottom + footerHeight, footerSpace));
  } finally {
    page.remove();
  }
};

ManuscriptEngine.calculateOptimalRows = function (cols) {
  if (cols === "line") {
    const portrait = AppState.orientation === "portrait";
    const centered = useCenteredManuscript();
    // 제목만 표시할 때 생기는 공간은 연습 줄로 쓰고, 긴 제목은 실제 높이만큼 확보한다.
    const limit = centered ? (portrait ? 24 : 16)
      : (portrait ? 21 : 13) + (studentInfoHidden() ? 2 : 0);
    const available = ManuscriptEngine.calculateGridAvailableHeightMm(true);
    return Math.max(1, Math.min(limit, Math.floor(available / 10)));
  }

  const colsNum = parseInt(cols, 10);

  if (!Number.isFinite(colsNum) || colsNum <= 0) {
    return 1;
  }

  const usableWidthMm = ManuscriptEngine.getUsableGridWidthMm();

  const cellWidthMm = usableWidthMm / colsNum;

  const usableHeightMm = ManuscriptEngine.calculateGridAvailableHeightMm();

  const rows = Math.floor(usableHeightMm / cellWidthMm);

  return Math.max(1, rows);
};

ManuscriptEngine.getCellType = function (cellData) {
  if (!cellData) {
    return "normal";
  }

  if (cellData.isSqueezed) {
    return "squeezed";
  }

  if (cellData.isPeriodQuoteCombo) {
    return "periodQuote";
  }

  if (cellData.isSymbolFirstCombo) {
    return "symbolFirst";
  }

  if (cellData.isQuoteFirstCombo) {
    return "quoteFirst";
  }

  if (cellData.isDoublePunct) {
    return "doublePunct";
  }

  return "normal";
};

ManuscriptEngine.getCellLayout = function (cellData) {
  const cellType = ManuscriptEngine.getCellType(cellData);

  if (cellType === "periodQuote") {
    return {
      type: "periodQuote",

      chars: [
        {
          text: cellData.char,
          x: PERIOD_QUOTE_CHAR_X,
          y: PERIOD_Y,
          fontSize: 100 * AppState.charScale,
        },

        {
          text: cellData.squeezedPunct,
          x: PERIOD_QUOTE_PUNCT_X,
          y: QUOTE_Y,
          fontSize: 100 * AppState.charScale,
        },
      ],
    };
  }
  if (cellType === "quoteFirst") {
    return {
      type: "quoteFirst",

      chars: [
        {
          text: cellData.char,
          x: QUOTE_FIRST_QUOTE_X,
          y: QUOTE_Y,
          fontSize: 100 * AppState.charScale,
        },

        {
          text: cellData.squeezedPunct,
          x: QUOTE_FIRST_SYMBOL_X,
          y: CENTER_Y,
          fontSize: 100 * AppState.charScale,
        },
      ],
    };
  }
  if (cellType === "symbolFirst") {
    return {
      type: "symbolFirst",

      chars: [
        {
          text: cellData.char,
          x: SYMBOL_FIRST_SYMBOL_X,
          y: CENTER_Y,
          fontSize: 100 * AppState.charScale,
        },

        {
          text: cellData.squeezedPunct,
          x: SYMBOL_FIRST_QUOTE_X,
          y: QUOTE_Y,
          fontSize: 100 * AppState.charScale,
        },
      ],
    };
  }
  if (cellType === "doublePunct") {
    const p1 = cellData.char, p2 = cellData.squeezedPunct;
    const y1 = getPunctY(p1), y2 = getPunctY(p2);

    return {
      type: "doublePunct",

      chars: [
        {
          text: p1,
          x: DOUBLE_PUNCT_1_X,
          y: y1,
          fontSize: 100 * AppState.charScale,
        },

        {
          text: p2,
          x: DOUBLE_PUNCT_2_X,
          y: y2,
          fontSize: 100 * AppState.charScale,
        },
      ],
    };
  }
  if (cellType === "squeezed") {
    // 글자 높이는 유지하되 부호 수에 따라 가로 공간을 나눠 겹침을 막는다.
    const puncts = Array.from(cellData.squeezedPunct);
    const two = puncts.length === 2;
    const chars = [{
      text: cellData.char,
      x: two ? 29 : SQUEEZED_CHAR_X,
      y: getPunctY(cellData.char),
      scaleX: (two ? 0.70 : 0.85) * (cellData.isAlphanumeric && cellData.char.length > 1 ? 0.8 : 1),
      fontSize: 100 * AppState.charScale,
    }];
    puncts.forEach((text, index) => {
      const key = markKey(text);
      const wide = text !== key || closingBrackets.has(key);
      chars.push({
        text,
        x: two ? 67 + index * 21 : SQUEEZED_SINGLE_PUNCT_X,
        y: getPunctY(text),
        scaleX: two ? (wide ? 0.48 : 0.58) : (wide ? 0.68 : 0.82),
        fontSize: 100 * AppState.charScale,
      });
    });
    return { type: two ? "squeezedMulti" : "squeezedSingle", chars };
  }

  return null;
};
