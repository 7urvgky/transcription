"use strict";

const ManuscriptEngine = {};

const A4_PAGE_WIDTH_PORTRAIT = 210;
const A4_PAGE_HEIGHT_PORTRAIT = 297;

const A4_PAGE_WIDTH_LANDSCAPE = 297;
const A4_PAGE_HEIGHT_LANDSCAPE = 210;

ManuscriptEngine.getUsableGridWidthMm = function (colsNum) {
  colsNum = parseInt(colsNum);
  if (AppState.orientation !== "portrait") {
    return 257;
  }
  return 170; // 원고지 가로 길이(mm) - 여백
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

/**
 * ============================================================
 * 원고지가 사용할 수 있는 실제 세로 공간 계산
 *
 * 고정된 218mm / 238mm 등의 값을 사용하지 않는다.
 *
 * 실제 A4 페이지 높이에서
 *
 *   1. pageTopPadding
 *   2. pageBottomPadding
 *   3. 현재 표시되는 원고지 헤더 영역
 *   4. 원고지 아래 실선 및 간격
 *   5. 꼬리말/페이지 번호 영역
 *
 * 을 제외한 나머지를 원고지 영역으로 사용한다.
 *
 * 이렇게 하면 pageTopPadding / pageBottomPadding을
 * 변경했을 때 원고지 행 수도 자동으로 변경된다.
 * ============================================================
 */
ManuscriptEngine.calculateGridAvailableHeightMm = function (lineNote = false) {
  /*
   * ----------------------------------------------------------
   * 1. 현재 페이지의 실제 A4 높이
   * ----------------------------------------------------------
   */
  const pageHeightMm =
    AppState.orientation === "portrait"
      ? A4_PAGE_HEIGHT_PORTRAIT
      : A4_PAGE_HEIGHT_LANDSCAPE;

  /*
   * ----------------------------------------------------------
   * 2. 페이지 상하 여백
   *
   * createPageShell()에서 실제로 사용하는 값과 동일하다.
   * ----------------------------------------------------------
   */
  const pageTopPaddingMm = Number(SETTINGS.layout.pageTopPadding) || 0;

  const pageBottomPaddingMm = Number(SETTINGS.layout.pageBottomPadding) || 0;

  /*
   * ----------------------------------------------------------
   * 3. 페이지 내부에서 사용할 수 있는 전체 높이
   *
   * A4 높이 - 위 여백 - 아래 여백
   * ----------------------------------------------------------
   */
  const innerHeightMm = pageHeightMm - pageTopPaddingMm - pageBottomPaddingMm;

  /*
   * ----------------------------------------------------------
   * 4. 실제 헤더 영역 측정
   *
   * 현재 createGridPageHeader()가 실제 페이지에서 만드는
   * 헤더 구조를 그대로 임시 DOM에 만들어서 측정한다.
   *
   * 따라서
   *
   *   - 원고지 헤더 표시
   *   - 원고지 헤더 숨김
   *   - 제목
   *   - 헤더와 제목 사이의 간격
   *   - 제목 아래 선
   *   - 각종 설정값
   *
   * 이 실제 화면 구조에 따라 자동으로 계산된다.
   * ----------------------------------------------------------
   */

  const placeholders = getBlankPlaceholders();

  const headerHTML = buildHeaderHTML(placeholders);

  const titleText = AppState.articleTitle;

  /*
   * 임시 A4 페이지
   *
   * 화면에 보이지 않게 만들지만
   * display:none은 사용하지 않는다.
   *
   * display:none을 사용하면 브라우저가 실제 크기를
   * 계산하지 않기 때문이다.
   */
  const measurePage = document.createElement("div");

  measurePage.className =
    AppState.orientation === "portrait"
      ? "a4-page print-page portrait-page"
      : "a4-page print-page landscape-page";

  measurePage.style.position = "absolute";
  measurePage.style.left = "-100000px";
  measurePage.style.top = "0";
  measurePage.style.visibility = "hidden";
  measurePage.style.pointerEvents = "none";
  measurePage.style.width = `${
    AppState.orientation === "portrait"
      ? A4_PAGE_WIDTH_PORTRAIT
      : A4_PAGE_WIDTH_LANDSCAPE
  }mm`;

  measurePage.style.height = `${pageHeightMm}mm`;

  measurePage.style.maxWidth = "none";
  measurePage.style.maxHeight = "none";
  measurePage.style.margin = "0";
  measurePage.style.padding = "0";
  measurePage.style.boxSizing = "border-box";

  /*
   * 실제 createPageShell()과 동일한 내부 구조
   */
  const measureInner = document.createElement("div");

  measureInner.className = "print-page-inner";

  measureInner.style.width = "100%";
  measureInner.style.height = "100%";
  measureInner.style.boxSizing = "border-box";
  measureInner.style.display = "flex";
  measureInner.style.flexDirection = "column";
  measureInner.style.justifyContent = "flex-start";

  measureInner.style.padding = `${pageTopPaddingMm}mm
     ${SETTINGS.layout.pageSidePadding}mm
     ${pageBottomPaddingMm}mm
     ${SETTINGS.layout.pageSidePadding}mm`;

  measurePage.appendChild(measureInner);

  document.body.appendChild(measurePage);

  /*
   * ----------------------------------------------------------
   * 5. 실제 원고지 헤더를 임시 페이지에 넣는다.
   *
   * 실제 buildGridPage()에서 사용하는 함수와 동일하다.
   * ----------------------------------------------------------
   */
  const headerElements = lineNote
    ? [createPageHeading("line", headerHTML, titleText)]
    : createGridPageHeader(headerHTML, titleText);

  headerElements.forEach((el) => {
    measureInner.appendChild(el);
  });

  /*
   * ----------------------------------------------------------
   * 6. 실제 원고지 아래 실선도 넣는다.
   *
   * buildGridPage()에서 원고지 바로 아래에 들어가는 실선과 동일하다.
   * ----------------------------------------------------------
   */
  const measureBottomLine = lineNote
    ? document.createElement("div")
    : createHorizontalLine(SETTINGS.manuscript.gridLineGap);
  if (lineNote) measureBottomLine.style.marginTop = SETTINGS.linenote.notetopmargin + "mm";

  measureInner.appendChild(measureBottomLine);

  // 특히 Safari에서 display/제목 변경 직후 측정값이 이전 프레임으로
  // 남지 않도록 실제 레이아웃을 확정한다.
  void measureInner.offsetHeight;
  /*
   * ----------------------------------------------------------
   * 7. 헤더 + 아래 실선이 실제로 차지하는 높이를 측정한다.
   *
   * measureInner의 top부터 마지막 요소의 bottom까지를
   * 측정한다.
   *
   * 여기에는 padding-top 이후의 실제 flow 영역과
   * 각 요소의 margin이 포함된다.
   * ----------------------------------------------------------
   */
  const innerRect = measureInner.getBoundingClientRect();

  const bottomLineRect = measureBottomLine.getBoundingClientRect();

  const flowBottomMm = (bottomLineRect.bottom - innerRect.top) * (25.4 / 96);

  /*
   * padding-top은 이미 flowBottomMm 안에 포함되어 있다.
   *
   * 따라서 실제로 헤더와 하단선이 차지하는 높이만
   * 얻으려면 pageTopPadding을 빼 준다.
   */
  const headerAndBottomLineHeightMm = Math.max(
    0,
    flowBottomMm - pageTopPaddingMm,
  );

  /*
   * ----------------------------------------------------------
   * 8. 꼬리말/페이지 번호 영역 확보
   *
   * 현재 createGridFooter()는 absolute이므로
   * 일반적인 flex flow에는 포함되지 않는다.
   *
   * 하지만 꼬리말을 표시할 때 원고지가 그 영역까지
   * 내려가면 안 된다.
   *
   * 따라서 꼬리말 높이 + footerBottomMm을
   * 원고지 사용 영역에서 예약한다.
   *
   * 꼬리말을 숨겨도 같은 높이를 예약해 원고지 줄 수를 유지한다.
   * ----------------------------------------------------------
   */
  let footerReservedHeightMm = 0;

  if (typeof createGridFooter === "function") {
    const dummySpec = {
      pageIdx: 0,
      totalGridPages: 1,
      currentMode: "empty",
    };

    const measureFooter = lineNote ? createLineNoteFooter(dummySpec) : createGridFooter(dummySpec);

    measureInner.appendChild(measureFooter);

    const footerHeightPx = measureFooter.getBoundingClientRect().height;

    const footerHeightMm = footerHeightPx * (25.4 / 96);

    footerReservedHeightMm = footerHeightMm;
  }

  /*
   * ----------------------------------------------------------
   * 9. 임시 DOM 제거
   * ----------------------------------------------------------
   */
  document.body.removeChild(measurePage);

  /*
   * ----------------------------------------------------------
   * 10. 최종 원고지 사용 가능 높이
   *
   * A4 전체 높이
   * - 위쪽 padding
   * - 아래쪽 padding
   * - 헤더/상단 영역
   * - 원고지 아래 실선 및 간격
   * - 꼬리말 영역
   * ----------------------------------------------------------
   */
  const availableHeightMm =
    innerHeightMm - headerAndBottomLineHeightMm - footerReservedHeightMm;

  /*
   * 절대로 음수가 되지 않도록 한다.
   */
  return Math.max(0, availableHeightMm);
};

ManuscriptEngine.calculateOptimalRows = function (cols) {
  if (cols === "line") {
    const portrait = AppState.orientation === "portrait";
    if (useCenteredManuscript()) return portrait ? 24 : 16;
    // 제목만 표시할 때 생기는 공간은 연습 줄로 쓰고, 긴 제목은 실제 높이만큼 확보한다.
    const limit = (portrait ? 21 : 13) + (studentInfoHidden() ? 2 : 0);
    const available = ManuscriptEngine.calculateGridAvailableHeightMm(true);
    return Math.max(1, Math.min(limit, Math.floor(available / 10)));
  }

  const colsNum = parseInt(cols, 10);

  if (!Number.isFinite(colsNum) || colsNum <= 0) {
    return 1;
  }

  const usableWidthMm = ManuscriptEngine.getUsableGridWidthMm(colsNum);

  const cellWidthMm = usableWidthMm / colsNum;

  const usableHeightMm = ManuscriptEngine.calculateGridAvailableHeightMm();

  const rows = Math.floor(usableHeightMm / cellWidthMm);

  return Math.max(1, rows);
};

ManuscriptEngine.calculateLineNoteAvailableHeightMm = function () {
  const pageHeightMm =
    AppState.orientation === "portrait"
      ? A4_PAGE_HEIGHT_PORTRAIT
      : A4_PAGE_HEIGHT_LANDSCAPE;

  const pageTopPaddingMm = Number(SETTINGS.layout.pageTopPadding) || 0;

  const pageBottomPaddingMm = Number(SETTINGS.layout.pageBottomPadding) || 0;

  const innerHeightMm = pageHeightMm - pageTopPaddingMm - pageBottomPaddingMm;

  /*
   * --------------------------------------------------------
   * 최종 사용 가능 높이
   * --------------------------------------------------------
   */

  return Math.max(0, innerHeightMm - headerHeightMm);
};

ManuscriptEngine.estimateLinesForSegments = function (segments, fontSizePt) {
  const charWidthMm = fontSizePt * 0.3527;
  const maxLineWidthMm = AppState.orientation === "portrait" ? 155 : 112;

  let totalLines = 0;

  function estimateCharWidthMm(char) {
    if (char === " ") {
      return charWidthMm * 0.35;
    }

    if (/[0-9a-zA-Z]/.test(char)) {
      return charWidthMm * 0.58;
    }

    if (/[.,!?'“”‘’()[\]{}<>~;:：；！？…·―—–]/.test(char)) {
      return charWidthMm * 0.5;
    }

    return charWidthMm;
  }

  const paragraphsToCalculate = [];
  let currentParaWords = [];
  let currentParaHasIndent = false;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];

    if (seg.isBlankLine) {
      if (currentParaWords.length > 0) {
        paragraphsToCalculate.push({
          text: currentParaWords.join(" "),
          words: currentParaWords,
          hasIndent: currentParaHasIndent,
        });
        currentParaWords = [];
      }
      paragraphsToCalculate.push({ isBlankLine: true });
    } else {
      const prevSeg = i > 0 ? segments[i - 1] : null;
      const isNewParagraph =
        !prevSeg || prevSeg.isBlankLine || prevSeg.pIdx !== seg.pIdx;

      if (isNewParagraph) {
        if (currentParaWords.length > 0) {
          paragraphsToCalculate.push({
            text: currentParaWords.join(" "),
            words: currentParaWords,
            hasIndent: currentParaHasIndent,
          });
          currentParaWords = [];
        }
        currentParaHasIndent = !seg.isContinued;
      }

      const wordsInSeg = seg.text.split(" ");
      wordsInSeg.forEach((w, wIdx) => {
        if (w !== "") {
          currentParaWords.push(w);
        } else if (wIdx > 0 && wIdx < wordsInSeg.length - 1) {
          currentParaWords.push("");
        }
      });
    }
  }

  if (currentParaWords.length > 0) {
    paragraphsToCalculate.push({
      text: currentParaWords.join(" "),
      words: currentParaWords,
      hasIndent: currentParaHasIndent,
    });
  }

  paragraphsToCalculate.forEach((p) => {
    if (p.isBlankLine) {
      totalLines += 1.0;
      return;
    }

    const indentWidth = p.hasIndent ? charWidthMm * 1.5 : 0;
    let currentLineWidth = indentWidth;
    let linesInPara = 1;

    p.words.forEach((word) => {
      if (word === "") {
        currentLineWidth += estimateCharWidthMm(" ");
        return;
      }

      let wordWidth = 0;
      for (let char of word) {
        wordWidth += estimateCharWidthMm(char);
      }

      const spaceWidth =
        currentLineWidth > indentWidth ? estimateCharWidthMm(" ") : 0;

      if (currentLineWidth + spaceWidth + wordWidth > maxLineWidthMm) {
        linesInPara += 1;
        currentLineWidth = wordWidth;
      } else {
        currentLineWidth += spaceWidth + wordWidth;
      }
    });

    totalLines += linesInPara;
  });

  return totalLines;
};

ManuscriptEngine.getMaxLines = function (fontSizePt, pageIdx) {
  if (AppState.orientation === "portrait") {
    const baseLines = pageIdx === 0 ? 27 : 30;
    return Math.floor(baseLines * (10 / fontSizePt));
  } else {
    const baseLinesPerCol = pageIdx === 0 ? 16 : 18;
    const linesPerCol = Math.floor(baseLinesPerCol * (10 / fontSizePt));
    return linesPerCol * 2;
  }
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
