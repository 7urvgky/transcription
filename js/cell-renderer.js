"use strict";

// 좌우 여백이 다른 전각 부호도 실제 획의 중심을 기준으로 칸 안에 맞춘다.
const traceMetrics = new Map();
const traceProbe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

// WebKit은 기준선 위에만 있는 획의 descent를 음수 대신 0으로 보고할 수 있다.
// 이 경우에만 같은 글꼴로 그려 실제 획의 세로 중심을 측정한다.
function traceInkMiddle(text, metrics) {
  const middle = ((metrics.actualBoundingBoxAscent ?? 80) -
    (metrics.actualBoundingBoxDescent ?? 10)) / 2;
  if (metrics.actualBoundingBoxDescent !== 0 && metrics.actualBoundingBoxAscent !== 0) {
    return middle;
  }
  const side = 150, baseline = 110;
  traceProbe.clearRect(0, 0, side, side);
  traceProbe.fillText(text, side / 2, baseline);
  const pixels = traceProbe.getImageData(0, 0, side, side).data;
  let first = 3, last = pixels.length - 1;
  while (first <= last && pixels[first] < 64) first += 4;
  while (last >= first && pixels[last] < 64) last -= 4;
  if (first > last) return middle;
  const rowBytes = side * 4;
  return baseline - (Math.floor(first / rowBytes) + Math.floor(last / rowBytes) + 1) / 2;
}

function traceFit(text, size, limit, preferred = 1) {
  const family = AppState.traceFontFamily === "sans" ? "Sans" : "Serif";
  const key = family + text;
  if (!traceMetrics.has(key)) {
    const weight = isCellSymbol(text) ? 400 : 500;
    traceProbe.font = `${weight} 100px "Noto ${family} JP", "Noto ${family} KR"`;
    traceProbe.textAlign = "center";
    const m = traceProbe.measureText(text);
    const left = m.actualBoundingBoxLeft ?? m.width / 2;
    const right = m.actualBoundingBoxRight ?? m.width / 2;
    if (traceMetrics.size >= 1024) traceMetrics.clear();
    traceMetrics.set(key, { width: left + right, center: (right - left) / 2,
      height: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
      middle: traceInkMiddle(text, m) });
  }
  const metric = traceMetrics.get(key);
  const width = metric.width * size / 100;
  const scale = Math.min(preferred, limit / Math.max(1, width));
  return { scale, width, height: metric.height * size / 100,
    baseline: metric.middle * size / 100, offset: metric.center * size / 100 };
}

// 부호는 실제 획의 중심을 기준으로 두 축을 같은 비율로 축소한다.
function traceGlyph(item, fit, x, scale, keepHeight = false) {
  const sy = keepHeight ? 1 : scale;
  return `<text x="0" y="${item.y / sy + fit.baseline}" text-anchor="middle"
    font-size="${item.fontSize}" class="fill-current text-slate-800"
    transform="translate(${x - fit.offset * scale}, 0) scale(${scale}, ${sy})">${escapeHTML(item.text)}</text>`;
}

function symbolY(text, base) {
  if (!isCellSymbol(text)) return base;
  const offsets = SETTINGS.symbolOffsetY[AppState.traceFontFamily];
  const delta = offsets[text] ?? offsets[markKey(text)] ?? 0;
  return Math.max(7, Math.min(93, base + delta));
}

function markItem(item) {
  const bracket = openingBrackets.has(markKey(item.text)) || closingBrackets.has(markKey(item.text));
  return {...item, y: symbolY(item.text, item.y), fontSize: bracket ? 86 * AppState.charScale : item.fontSize};
}

function fitMark(item, width) {
  const fit = traceFit(item.text, item.fontSize, width);
  const height = 2 * Math.min(item.y, 100 - item.y) - 6;
  fit.scale = Math.min(fit.scale, height / Math.max(1, fit.height));
  return fit;
}

function appendLayoutTexts(svgHtml, layout) {
  const items = layout.chars.map(markItem);
  const [first, ...marks] = items;
  if (layout.type.startsWith("squeezed") && !isCellSymbol(first.text)) {
    const base = traceFit(first.text, first.fontSize, marks.length === 2 ? 53 : 66, first.scaleX);
    svgHtml += traceGlyph(first, base, first.x, base.scale, true);
    // 부호 사이와 테두리에 여유를 두고 좁은 부호의 남는 공간을 옆 부호에 배분한다.
    const left = Math.max(first.x + base.width * base.scale / 2 + 2, marks.length === 2 ? 56 : 69);
    const gap = 2;
    const room = 97 - left - gap * (marks.length - 1);
    const fits = marks.map(item => fitMark(item, room));
    const widths = fits.map(f => f.width * Math.min(1, f.scale));
    const total = widths.reduce((a,b) => a+b, 0);
    const ratio = Math.min(1, room / Math.max(1, total));
    const extra = (room - total * ratio) / marks.length;
    let start = left;
    marks.forEach((item, i) => {
      const slot = widths[i] * ratio + extra;
      const scale = fits[i].scale * ratio;
      svgHtml += traceGlyph(item, fits[i], start + slot / 2, scale);
      start += slot + gap;
    });
    return svgHtml;
  }
  items.forEach((item, index) => {
    const distance = Math.abs(item.x - items[1 - index].x);
    const fit = fitMark(item, Math.min(2 * item.x, 2 * (100 - item.x), distance) - 4);
    svgHtml += traceGlyph(item, fit, item.x, fit.scale);
  });
  return svgHtml;
}

function drawCellContent(cell, cellData, nextState, cellWidthMm) {
  // ============================================================
  // 특수 문장부호 여부 판정
  // ============================================================

  const isSpecialPunct = nextState.includes("_S_");

  const layout = ManuscriptEngine.getCellLayout(cellData);
  if (cellData.longDash) {
    const y = symbolY(cellData.char, CENTER_Y);
    cell.innerHTML = `<svg viewBox="0 0 200 100" aria-hidden="true"
      class="absolute pointer-events-none text-slate-800"
      style="width:200%;height:100%;left:0;top:0;z-index:10">
      <g class="trace-text-node"><path d="M8 ${y}H192" stroke="currentColor"
        stroke-width="${5 * AppState.charScale}" /></g></svg>`;
    return;
  }

  // ============================================================
  // SVG 렌더링
  // ============================================================

  if (isSpecialPunct) {
    let svgHtml = `
      <svg viewBox="0 0 100 100"
           class="w-full h-full select-none absolute inset-0 pointer-events-none"
           style="z-index: 10;">
      <g class="trace-text-node">
    `;

    // ============================================================
    // layout 기반 렌더링
    // ============================================================

    if (cellData.ellipsis) {
      const y = symbolY(cellData.char[0], cellData.char === "…" ? CENTER_Y : PERIOD_Y);
      for (const x of [24, 50, 76]) {
        svgHtml += `<circle class="fill-current text-slate-800" cx="${x}" cy="${y}" r="${6 * AppState.charScale}"/>`;
      }
    } else if (layout) {
      svgHtml = appendLayoutTexts(svgHtml, layout);
    }

    // ============================================================
    // 단일 문장부호 렌더링
    // ============================================================
    else {
      let x = SINGLE_NORMAL_X;
      const y = getPunctY(cellData.char);

      if (cellData.bracket) {
        x = cellData.bracket === "open" ? 70 : 30;
      }

      // 마침표, 쉼표
      if (isPeriodOrComma(markKey(cellData.char))) {
        x = SINGLE_PERIOD_X;
      }

      // 여는 따옴표
      else if (cellData.quote === "open") {
        x = SINGLE_OPEN_QUOTE_X;
      }

      // 닫는 따옴표
      else if (cellData.quote === "close") {
        x = SINGLE_CLOSE_QUOTE_X;
      }

      if (cellData.char === "°" || cellData.char === "™") x = 73;
      const item = markItem({text: cellData.char, fontSize: 100 * AppState.charScale, y});
      const fit = fitMark(item, 2 * Math.min(x, 100 - x) - 8);
      svgHtml += traceGlyph(item, fit, x, fit.scale);
    }

    // ============================================================
    // SVG 종료
    // ============================================================

    svgHtml += `</g></svg>`;

    cell.innerHTML = svgHtml;
  }

  // ============================================================
  // 일반 문자 렌더링
  // ============================================================
  else {


    const charSpan = document.createElement("span");

    charSpan.className =
      "text-slate-800 trace-text-node select-none absolute inset-0 flex items-center justify-center w-full h-full pointer-events-none cell-char-span";

    charSpan.style.lineHeight = "1";

    const charText = document.createElement("span");

    charText.textContent = cellData.char;

    charText.style.fontSize = `${cellWidthMm * AppState.charScale}mm`;

    /* 실제 문자만 위로 이동 */
    const scale = cellData.isAlphanumeric
      ? traceFit(cellData.char, 100 * AppState.charScale, 88).scale : 1;
    charText.style.transform = `translateY(-4%) scaleX(${scale})`;

    charSpan.appendChild(charText);

    cell.replaceChildren(charSpan);
  }
}
