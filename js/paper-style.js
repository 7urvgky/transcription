"use strict";

function setOrientation(mode) {
  AppState.orientation = mode;
  syncReadingOptions();

  const btnPortrait = document.getElementById("btn-portrait");
  const btnLandscape = document.getElementById("btn-landscape");

  if (AppState.orientation === "portrait") {
    btnPortrait.className =
      "py-2.5 px-4 rounded-lg border-2 border-emerald-600 bg-emerald-50 text-emerald-800 font-bold text-sm transition-all flex items-center justify-center space-x-2";
    btnLandscape.className =
      "py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium text-sm transition-all flex items-center justify-center space-x-2";
  } else {
    btnPortrait.className =
      "py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium text-sm transition-all flex items-center justify-center space-x-2";
    btnLandscape.className =
      "py-2.5 px-4 rounded-lg border-2 border-emerald-600 bg-emerald-50 text-emerald-800 font-bold text-sm transition-all flex items-center justify-center space-x-2";
  }
  markStateChanged();
  updatePageStyleSheet();
  renderPages();

  setTimeout(cachePageDimensions, 100);
}

// 용지 인쇄용 미디어 쿼리 주입
function updatePageStyleSheet() {
  let styleEl = document.getElementById("dynamic-page-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "dynamic-page-style";
    document.head.appendChild(styleEl);
  }
  if (AppState.orientation === "portrait") {
    styleEl.innerHTML = `
            @page { size: A4 portrait !important; margin: 0mm !important; }
            :root {
              --screen-page-width: 210mm;
              --screen-page-height: 297mm;
              --print-page-width: 210mm;
              --print-page-height: 297mm;
            }
            .print-page {
              width: var(--screen-page-width) !important;
              height: var(--screen-page-height) !important;
              max-width: var(--screen-page-width) !important;
              max-height: var(--screen-page-height) !important;
              margin: 0 auto 2.5rem auto !important;
            }
            @media print {
              .print-page {
                width: var(--print-page-width) !important;
                height: var(--print-page-height) !important;
                max-width: var(--print-page-width) !important;
                max-height: var(--print-page-height) !important;
                margin: 0 !important;
                transform: none !important;
                top: 0 !important;
                left: 0 !important;
              }
              .page-scale-wrapper {
                height: auto !important;
              }
            }
          `;
  } else {
    styleEl.innerHTML = `
            @page { size: A4 landscape !important; margin: 0 !important; }
            :root {
              --screen-page-width: 297mm;
              --screen-page-height: 210mm;
              --print-page-width: 297mm;
              --print-page-height: 210mm;
            }
            .print-page {
              width: var(--screen-page-width) !important;
              height: var(--screen-page-height) !important;
              max-width: var(--screen-page-width) !important;
              max-height: var(--screen-page-height) !important;
              margin: 0 auto 2.5rem auto !important;
            }
            @media print {
              .print-page {
                width: var(--print-page-width) !important;
                height: var(--print-page-height) !important;
                max-width: var(--print-page-width) !important;
                max-height: var(--print-page-height) !important;
                margin: 0 !important;
                transform: none !important;
                top: 0 !important;
                left: 0 !important;
              }
              .page-scale-wrapper {
                height: auto !important;
              }
            }
          `;
  }
}
