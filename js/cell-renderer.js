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
    traceProbe.font = `500 100px "Noto ${family} JP", "Noto ${family} KR"`;
    traceProbe.textAlign = "center";
    const m = traceProbe.measureText(text);
    const left = m.actualBoundingBoxLeft ?? m.width / 2;
    const right = m.actualBoundingBoxRight ?? m.width / 2;
    if (traceMetrics.size >= 1024) traceMetrics.clear();
    traceMetrics.set(key, { width: left + right, center: (right - left) / 2,
      middle: traceInkMiddle(text, m) });
  }
  const metric = traceMetrics.get(key);
  // 고리 모양 마침표는 실제 획이 칸에 들어가면 원래 크기를 유지한다.
  const scale = Math.min(text === "。" ? 1 : preferred, limit / Math.max(1, metric.width * size / 100));
  return { scale, baseline: metric.middle * size / 100, offset: metric.center * size / 100 * scale };
}

function appendLayoutTexts(svgHtml, layout) {
  layout.chars.forEach((item, index) => {
    const previous = layout.chars[index - 1];
    const next = layout.chars[index + 1];
    const limit = Math.min(2 * item.x, 2 * (100 - item.x),
      previous ? item.x - previous.x : 100, next ? next.x - item.x : 100) - 3;
    const width = index === 0 && layout.type.startsWith("squeezed")
      ? (layout.chars.length === 3 ? 53 : 66) : limit;
    const { scale, offset, baseline } = traceFit(item.text, item.fontSize, width, item.scaleX);
    // 줄 끝에서 폭이 부족해도 원의 중심과 가로세로 비율을 유지한다.
    const scaleY = item.text === "。" ? scale : 1;
    svgHtml += `<text x="0" y="${item.y / scaleY + baseline}" text-anchor="middle"
      font-size="${item.fontSize}" class="fill-current text-slate-800"
      transform="translate(${item.x - offset}, 0) scale(${scale}, ${scaleY})">${escapeHTML(item.text)}</text>`;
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
    cell.innerHTML = `<svg viewBox="0 0 200 100" aria-hidden="true"
      class="absolute pointer-events-none text-slate-800"
      style="width:200%;height:100%;left:0;top:0;z-index:10">
      <g class="trace-text-node"><path d="M8 50H192" stroke="currentColor"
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
      const y = cellData.char === "…" ? CENTER_Y : PERIOD_Y;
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
      const char = escapeHTML(cellData.char);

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

      const size = (cellData.bracket ? 86 : 100) * AppState.charScale;
      const { scale, offset, baseline } = traceFit(cellData.char, size, 2 * Math.min(x, 100 - x) - 8);
      svgHtml += `
    <text x="0" transform="translate(${x - offset}, 0) scale(${scale}, 1)"
          y="${y + baseline}"
          text-anchor="middle"
          font-size="${size}"
          class="fill-current text-slate-800">
      ${char}
    </text>
  `;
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
