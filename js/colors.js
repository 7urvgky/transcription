"use strict";

function hexToRgba(hex, alpha = 0.35) {
  if (!hex) return `rgba(0, 0, 0, ${alpha})`;
  hex = hex.replace("#", "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (hex.length !== 6) return `rgba(0, 0, 0, ${alpha})`;
  let r = parseInt(hex.substring(0, 2), 16);
  let g = parseInt(hex.substring(2, 4), 16);
  let b = parseInt(hex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function setGridColor(val, isCustom = false, shouldSave = true) {
  AppState.currentGridColor = val;
  document.documentElement.style.setProperty("--grid-color", val);
  document.documentElement.style.setProperty(
    "--manuscript-grid-color",
    hexToRgba(val, AppState.gridOpacity),
  );

  const buttons = document.querySelectorAll(".grid-color-check");
  buttons.forEach((el) => el.classList.add("hidden"));

  if (!isCustom) {
    const matchedBtn =
      document.querySelector(
        `button[onclick^="setGridColor('${val}'"] .grid-color-check`,
      ) ||
      document.querySelector(`button[onclick*="'${val}'"] .grid-color-check`);
    if (matchedBtn) matchedBtn.classList.remove("hidden");
    document.getElementById("grid-color-picker").value = val;
  } else {
    document.getElementById("grid-color-picker").value = val;
  }

  // '다른 색' 원형 디자인 동적 커스텀 매핑
  const customBtnSpan = document.querySelector(
    'button[onclick*="grid-color-picker.click()"] span',
  );
  if (customBtnSpan) {
    if (isCustom) {
      customBtnSpan.style.backgroundColor = val;
      customBtnSpan.style.backgroundImage = "none";
    } else {
      customBtnSpan.style.backgroundColor = "";
      customBtnSpan.style.backgroundImage =
        "linear-gradient(to top right, #6366f1, #a855f7, #ec4899)";
    }
  }

  if (shouldSave) {
    markStateChanged();
    renderPages();
  }
}

function setShapeGuideColor(key, cssName, value, save) {
  AppState[key + "Color"] = value;
  document.querySelectorAll("." + cssName + "-guide-color-check").forEach(check => {
    const handler = check.closest("button")?.getAttribute("onclick") || "";
    check.classList.toggle("hidden", !handler.includes(value));
  });
  const picker = document.getElementById(cssName + "-guide-color-picker");
  if (picker) picker.value = value;
  if (save) {
    markStateChanged();
    renderPages();
  }
}

function setShapeGuideOpacity(key, value) {
  AppState[key + "Opacity"] = Number(value) / 100;
  document.getElementById(key + "OpacityVal").innerText = value + "%";
  markStateChanged();
  renderPages();
}

function setleftTriangleGuideColor(value, save = true) {
  setShapeGuideColor("leftTriangleGuide", "lefttriangle", value, save);
}
function updateleftTriangleGuideOpacity(value) {
  setShapeGuideOpacity("leftTriangleGuide", value);
}

function setTopTriangleGuideColor(value, save = true) {
  setShapeGuideColor("topTriangleGuide", "top-triangle", value, save);
}
function updateTopTriangleGuideOpacity(value) {
  setShapeGuideOpacity("topTriangleGuide", value);
}

function setSquareGuideColor(value, save = true) {
  setShapeGuideColor("squareGuide", "square", value, save);
}
function updateSquareGuideOpacity(value) {
  setShapeGuideOpacity("squareGuide", value);
}

function setDiamondGuideColor(value, save = true) {
  setShapeGuideColor("diamondGuide", "diamond", value, save);
}
function updateDiamondGuideOpacity(value) {
  setShapeGuideOpacity("diamondGuide", value);
}

function updateSquareGuideSize(val) {
  const sizeRatio = Number(val) / 100;

  AppState.squareGuideInset = (1 - sizeRatio) / 2;

  const el = document.getElementById("squareGuideSizeVal");

  if (el) {
    el.innerText = val + "%";
  }

  markStateChanged();
  renderPages();
}

function setGuideColor(val, isCustom = false, shouldSave = true) {
  AppState.crossGuideColor = val;

  updateGridGuides(false);

  const checks = document.querySelectorAll(".guide-color-check");
  checks.forEach((el) => el.classList.add("hidden"));

  if (!isCustom) {
    const matchedBtn =
      document.querySelector(
        `button[onclick^="setGuideColor('${val}'"] .guide-color-check`,
      ) ||
      document.querySelector(`button[onclick*="'${val}'"] .guide-color-check`);
    if (matchedBtn) matchedBtn.classList.remove("hidden");
    document.getElementById("guide-color-picker").value = val;
  } else {
    document.getElementById("guide-color-picker").value = val;
  }

  // '다른 색' 원형 디자인 동적 커스텀 매핑
  const customBtnSpan = document.querySelector(
    'button[onclick*="guide-color-picker.click()"] span',
  );
  if (customBtnSpan) {
    if (isCustom) {
      customBtnSpan.style.backgroundColor = val;
      customBtnSpan.style.backgroundImage = "none";
    } else {
      customBtnSpan.style.backgroundColor = "";
      customBtnSpan.style.backgroundImage =
        "linear-gradient(to top right, #6366f1, #a855f7, #ec4899)";
    }
  }

  if (shouldSave) {
    markStateChanged();
    renderPages();
  }
}

function updateGridGuides(redraw = true) {
  document.documentElement.style.setProperty(
    "--guide-color",
    hexToRgba(AppState.crossGuideColor, AppState.crossGuideOpacity),
  );
  if (redraw) renderPages();
}

function updateGridOpacity(val, redraw = true) {
  AppState.gridOpacity = Number(val) / 100;
  document.getElementById("gridOpacityVal").innerText = val + "%";

  const slider = document.getElementById("gridOpacitySlider");
  if (slider && slider.value != val) {
    slider.value = val;
  }

  document.documentElement.style.setProperty(
    "--manuscript-grid-color",
    hexToRgba(AppState.currentGridColor, AppState.gridOpacity),
  );
  if (redraw) renderPages();
}

function updateGuideOpacity(val, redraw = true) {
  AppState.crossGuideOpacity = Number(val) / 100;
  document.getElementById("guideOpacityVal").innerText = val + "%";

  const slider = document.getElementById("guideOpacitySlider");
  if (slider && slider.value != val) {
    slider.value = val;
  }

  updateGridGuides(false);
  if (redraw) renderPages();
}

function updateCharYOffset(val) {
  AppState.charYOffset = Number(val);
  const displayVal = (val > 0 ? "+" : "") + val + "%";
  document.getElementById("charYOffsetVal").innerText = displayVal;

  const slider = document.getElementById("charYOffsetSlider");
  if (slider && slider.value != val) {
    slider.value = val;
  }

  document.documentElement.style.setProperty("--char-y-offset", val + "%");
  markStateChanged();
}

function syncPaperColors() {
  const palette = ["#000000", "#69afa0", "#ff0000", "#2563eb", "#991b1b"];
  setGridColor(
    AppState.currentGridColor,
    !palette.includes(AppState.currentGridColor),
    false,
  );
  setGuideColor(
    AppState.crossGuideColor,
    !palette.includes(AppState.crossGuideColor),
    false,
  );

  setleftTriangleGuideColor(AppState.leftTriangleGuideColor, false);
  setTopTriangleGuideColor(AppState.topTriangleGuideColor, false);
  setDiamondGuideColor(AppState.diamondGuideColor, false);
  setSquareGuideColor(AppState.squareGuideColor, false);
  updateGridOpacity(AppState.gridOpacity * 100, false);
  updateGuideOpacity(AppState.crossGuideOpacity * 100, false);
  updateCharYOffset(AppState.charYOffset);
}
