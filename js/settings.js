"use strict";

/**
 * 필사 용지 만들기 설정
 * 1~3절에서 값을 수정한 뒤 새로고침한다. 저장한 작업을 열면 그 작업의 선택값이 우선한다.
 * 길이는 별도 표시가 없으면 mm, 색은 #RRGGBB, 불투명도는 0~1이다.
 * 항목 옆 숫자는 권장 범위이자 허용 범위다. 원래 값은 4절 각 검증 규칙의 첫 번째 인수다.
 * 주석의 범위를 벗어나면 4절의 기본값으로 해당 항목만 복원하고 콘솔에 알린다.
 */
const EXAMPLE_SOURCE = `계절이 지나가는 하늘에는
가을로 가득 차 있습니다.

나는 아무 걱정도 없이
가을 속의 별들을 다 헤일 듯합니다.

가슴 속에 하나 둘 새겨지는 별을
이제 다 못 헤는 것은
쉬이 아침이 오는 까닭이요,
내일 밤이 남은 까닭이요,
아직 나의 청춘이 다하지 않은 까닭입니다.

별 하나에 추억과
별 하나에 사랑과
별 하나에 쓸쓸함과
별 하나에 동경과
별 하나에 시와
별 하나에 어머니, 어머니`;

function studentText(value, limit) {
  const chars = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("ko", {granularity:"grapheme"}).segment(value) : value;
  let result = "";
  for (const item of chars) {
    if (limit-- <= 0) break;
    result += item.segment ?? item;
  }
  return result;
}

const SETTINGS = createSettings({
  // 1. 일반 설정 ─ 새 작업의 시작값과 문구
  workspace: {
    saveDelayMs: 500, // 자동 저장 지연 100~2000ms
    warningLength: 3000, // 긴 원문 안내 500~50000자
    studentLimit: 10, // 학생 정보 항목별 1~10자
    importMiB: 5, // 설정 파일 1~20MiB
    zoomMin: 30, zoomMax: 200, zoomStep: 10, // 배율 하한 10~100, 상한 100~400, 간격 1~50 (%)
    recentLimit: 10, // 1~50개. 줄이면 다음 저장 시 오래된 작업부터 목록에서 제외된다.
  },
  defaults: {
    sourceFontSize: "12pt", // 8~24pt
    orientation: "portrait", // portrait 세로, landscape 가로
    gridCols: "20", // "10"부터 "24"까지 짝수 또는 "line" (줄 노트)
    schoolName: "건국초등학교", // 학생 정보는 각 10자까지
    gradeInfo: "",
    studentName: "",
    emptySchoolPlaceholder: "", // 학교 이름이 비었을 때 표시할 문구, 최대 20자
    emptyGradePlaceholder: "_______학년 _______반", // 최대 30자
    articleTitle: "별 헤는 밤",
    sourceText: EXAMPLE_SOURCE, // 파일 상단의 예시 또는 직접 입력한 문자열
  },
  footer: {
    source: "원문 읽기", // 꼬리말 세 문구와 아래 headerLeftText는 각각 최대 40자
    guide: "따라 쓰기",
    empty: "원고지",
  },

  // 2. 디자인 설정 ─ 부호 높이, 원고지 선과 가이드
  // 칸 높이의 %로 입력한다. 양수는 아래, 음수는 위로 이동한다(-15~15, 소수 가능).
  // 각 글꼴에 "기호": 숫자를 추가할 수 있다. 전각은 별도 값이 없으면 반각 값을 따른다.
  // < >의 5는 칸 중앙에서 아래로 5%이다. 기존 보정값을 더하지 않는다.
  symbolOffsetY: {
    serif: { // 명조체
      "(": 0, ")": 0, "-": 4, "=": 4, "+": 4, "<": 5, ">": 5, "~": 4,
      "[": 0, "]": 0, "{": 0, "}": 0, "!": 0, "?": 0, ".": 0, ",": 0,
      "。": 0, "、": 0, "“": 0, "”": 0, "‘": 0, "’": 0,
    },
    sans: { // 고딕체
      "(": 0, ")": 0, "-": 4, "=": 4, "+": 4, "<": 5, ">": 5, "~": 4,
      "[": 0, "]": 0, "{": 0, "}": 0, "!": 0, "?": 0, ".": 0, ",": 0,
      "。": 0, "、": 0, "“": 0, "”": 0, "‘": 0, "’": 0,
    },
  },
  stroke: {
    borderMm: 0.5, // 외곽선 0.1~1
    gridLineMm: 0.25, // 칸 경계 0.05~0.8
    gridColor: "#69afa0",
    gridOpacity: 1,
  },
  guide: {
    dashMm: 0.6, // 점선 한 획 0.1~5
    gapMm: 0.3926, // 획 사이 0.1~5
    guideLineMm: 0.25, // 두께 0.05~0.8
    crossGuide: true,
    crossGuideColor: "#ff0000",
    crossGuideOpacity: 0.35,
    leftTriangleGuide: false,
    leftTriangleGuideColor: "#ff0000",
    leftTriangleGuideOpacity: 0.35,
    topTriangleGuide: false,
    topTriangleGuideColor: "#ff0000",
    topTriangleGuideOpacity: 0.35,
    diamondGuide: false,
    diamondGuideColor: "#ff0000",
    diamondGuideOpacity: 0.35,
    squareGuide: false,
    squareGuideColor: "#ff0000",
    squareGuideOpacity: 0.35,
    squareGuideInset: 0.1, // 각 변의 안쪽 비율 0.025~0.25. 0.1이면 크기 80%
  },

  // 3. 지면 설정 ─ A4 원문, 일반 원고지, 줄 노트
  layout: {
    pageTopPadding: 18, // 위 8~35. 머리말을 숨긴 원고지는 중앙 정렬
    pageSidePadding: 20, // 좌우 각각 12~30. 가로·세로의 실제 지면 폭에서 뺀다.
    pageBottomPadding: 15, // 아래 8~35. 원고지는 꼬리말 공간도 별도로 확인한다.
  },
  sourcePage: {
    lineBreakMode: "character", // character 문자 단위, word 어절 단위
    headerLeftText: "", // 원문 둘째 쪽부터 왼쪽 머리말
    sourceHeaderBottom: 5, // 학생 정보 아래 0~15
    sourceTitleTop: 0, // 제목 위 0~10. 학생 정보 아래 간격과 합산
    sourceTitleBottom: 2, // 제목과 본문 사이 0~15
    sourceBodyBottom: 5, // 테두리와 꼬리말 사이 0~15
    sourceContentBottom: 2, // 테두리 안쪽 아래 0~10
    sourceFooterBottom: 0, // 페이지 아래 기본 여백에 더할 값 0~15
    // 이름에 landscape가 들어가지만 세로·가로 다단에 모두 적용된다.
    landscapeColumnGap: 15, // 단 사이 3~20
    showLandscapeColumnDivider: true,
    landscapeColumnDividerWidthMm: 0.25, // 두께 0.05~1
    landscapeColumnDividerDashMm: 1, // 한 획 0.1~5
    landscapeColumnDividerGapMm: 1, // 획 사이 0.1~5
  },
  manuscript: {
    charScale: 0.8, // 칸 대비 글자 비율 0.4~0.9
    traceOpacity: 0.2, // 농도 게이지 70%에서의 실제 불투명도 0.01~0.99
    gridHeaderBottom: 0, // 학생 정보 아래 0~10
    titleTopGap: 5, // 제목 위 0~15. 학생 정보 아래 간격과 합산
    titleLineGap: 2, // 제목과 위 실선 사이 0~10
    gridLineGap: 2.5, // 격자와 위·아래 실선 사이 0~6. 프리셋 표식에도 적용
    showHorizontalLines: true, // 원고지 위·아래 실선
    horizontalLineExtraWidth: 1, // 실선 전체 추가 폭 0~8
    footerBottom: 13, // 용지 아래 끝에서 꼬리말 아래까지 5~25
    traditionalRowGap: 2.5, // 줄 사이 간격 0~5. 프리셋 칸 크기에도 영향
  },
  linenote: {
    sideInsetMm: 4, // 기본 좌우 여백에 각각 추가 0~10
    notetitletopmargin: 5, // 제목 위 0~15
    notetopmargin: 5, // 첫 줄 위 0~15
  },
  manuscriptPreset: {
    // 프리셋은 일반 여백과 독립적이다. 고정 행·열을 유지하며 격자를 중앙에 배치한다.
    sideMarginMm: 14, // 좌우 최소 여백 10~30
    topReservedMm: 25, // 높이 계산용 위쪽 확보량 20~40
    bottomReservedMm: 14, // 아래쪽 확보량 10~30. 위·아래 합계의 절반씩 양쪽에 남긴다.
    studentInfoTopMm: 8, // 학생 정보 시작점 4~16
    studentInfoLeftMm: 18, // 왼쪽 시작점 10~30
    studentInfoFontSizePx: 14, // 글자 크기 10~18px
    studentInfoGapMm: 8, // 항목 사이 2~12
    studentInfoWidthMm: 125, // 학생 정보 최소 폭 80~145
    numberFontSizePx: 14, // No. 글자 크기 10~18px
    footerFontSizePx: 14, // 줄 수 × 칸 수 글자 크기 10~18px
    numberUnderlineWidthMm: 20, // No. 밑줄 5~40
    numberInsetFromRightMm: 1.5, // 오른쪽 안쪽 여백 0~10
    footerInsetFromLeftMm: 1.5, // 왼쪽 안쪽 여백 0~10
    horizontalLineExtraWidthMm: 1, // 실선 전체 추가 폭 0~8
  },
});

// 4. 시스템 설정 ─ 입력 검증과 기본값. 아래는 메뉴·저장 파일과 함께 관리한다.
function createSettings(input = {}) {
  function rule(fallback, valid) {
    return { fallback, valid };
  }
  const number = (value, min, max) => rule(value, n => Number.isFinite(n) && n >= min && n <= max);
  const text = (value, max = Infinity) => rule(value, s => typeof s === "string" && s.length <= max);
  const bool = value => rule(value, b => typeof b === "boolean");
  const color = value => rule(value, c => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c));
  const choice = (value, choices) => rule(value, x => choices.includes(x));
  const opacity = value => number(value, 0, 1);
  const integer = (value, min, max) => rule(value, n => Number.isInteger(n) && n >= min && n <= max);
  const sizes = Array.from({length: 17}, (_, i) => (i + 8) + "pt");
  const schema = {
    workspace: {
      recentLimit: integer(10,1,50), saveDelayMs: integer(500,100,2000),
      warningLength: integer(3000,500,50000), studentLimit: integer(10,1,10),
      importMiB: integer(5,1,20), zoomMin: integer(30,10,100),
      zoomMax: integer(200,100,400), zoomStep: integer(10,1,50),
    },
    defaults: {
      sourceFontSize: choice("12pt", sizes),
      orientation: choice("portrait", ["portrait", "landscape"]),
      gridCols: choice("20", ["10", "12", "14", "16", "18", "20", "22", "24", "line"]),
      schoolName: text("건국초등학교"), gradeInfo: text(""), studentName: text(""),
      emptySchoolPlaceholder: text("", 20), emptyGradePlaceholder: text("_______학년 _______반", 30),
      articleTitle: text("별 헤는 밤"), sourceText: text(EXAMPLE_SOURCE),
    },
    footer: { source: text("원문 읽기", 40), guide: text("따라 쓰기", 40), empty: text("원고지", 40) },
    stroke: {
      borderMm: number(0.5, 0.1, 1), gridLineMm: number(0.25, 0.05, 0.8),
      gridColor: color("#69afa0"), gridOpacity: opacity(1),
    },
    guide: {
      dashMm: number(0.6, 0.1, 5), gapMm: number(0.3926, 0.1, 5),
      guideLineMm: number(0.25, 0.05, 0.8), squareGuideInset: number(0.1, 0.025, 0.25),
    },
    layout: {
      pageTopPadding: number(18, 8, 35), pageSidePadding: number(20, 12, 30),
      pageBottomPadding: number(15, 8, 35),
    },
    sourcePage: {
      lineBreakMode: choice("character", ["character", "word"]), headerLeftText: text("", 40),
      sourceHeaderBottom: number(5, 0, 15), sourceTitleTop: number(0, 0, 10),
      sourceTitleBottom: number(2, 0, 15), sourceBodyBottom: number(5, 0, 15),
      sourceContentBottom: number(2, 0, 10), sourceFooterBottom: number(0, 0, 15),
      landscapeColumnGap: number(15, 3, 20), showLandscapeColumnDivider: bool(true),
      landscapeColumnDividerWidthMm: number(0.25, 0.05, 1),
      landscapeColumnDividerDashMm: number(1, 0.1, 5), landscapeColumnDividerGapMm: number(1, 0.1, 5),
    },
    manuscript: {
      charScale: number(0.8, 0.4, 0.9), traceOpacity: number(0.2, 0.01, 0.99),
      gridHeaderBottom: number(0, 0, 10), titleTopGap: number(5, 0, 15), titleLineGap: number(2, 0, 10),
      gridLineGap: number(2.5, 0, 6), showHorizontalLines: bool(true),
      horizontalLineExtraWidth: number(1, 0, 8), footerBottom: number(13, 5, 25),
      traditionalRowGap: number(2.5, 0, 5),
    },
    linenote: {
      sideInsetMm: number(4, 0, 10), notetitletopmargin: number(5, 0, 15), notetopmargin: number(5, 0, 15),
    },
    manuscriptPreset: {
      sideMarginMm: number(14, 10, 30), topReservedMm: number(25, 20, 40), bottomReservedMm: number(14, 10, 30),
      studentInfoTopMm: number(8, 4, 16), studentInfoLeftMm: number(18, 10, 30),
      studentInfoFontSizePx: number(14, 10, 18), studentInfoGapMm: number(8, 2, 12),
      studentInfoWidthMm: number(125, 80, 145), numberFontSizePx: number(14, 10, 18),
      footerFontSizePx: number(14, 10, 18), numberUnderlineWidthMm: number(20, 5, 40),
      numberInsetFromRightMm: number(1.5, 0, 10), footerInsetFromLeftMm: number(1.5, 0, 10),
      horizontalLineExtraWidthMm: number(1, 0, 8),
    },
  };
  for (const key of ["crossGuide", "leftTriangleGuide", "topTriangleGuide", "diamondGuide", "squareGuide"]) {
    schema.guide[key] = bool(key === "crossGuide");
    schema.guide[key + "Color"] = color("#ff0000");
    schema.guide[key + "Opacity"] = opacity(0.35);
  }

  // 누락·오타가 있어도 다른 항목은 유지한다.
  const result = {};
  for (const [group, fields] of Object.entries(schema)) {
    result[group] = {};
    for (const key of Object.keys(input?.[group] ?? {})) {
      if (!Object.hasOwn(fields, key)) console.warn(`지원하지 않는 설정 ${group}.${key}을 무시합니다.`);
    }
    for (const [key, {fallback, valid}] of Object.entries(fields)) {
      const value = input?.[group]?.[key];
      if (valid(value)) {
        result[group][key] = value;
      } else {
        if (value !== undefined) console.warn(`설정 ${group}.${key}의 값이 올바르지 않아 기본값을 사용합니다.`);
        result[group][key] = fallback;
      }
    }
  }
  result.symbolOffsetY = {};
  for (const family of ["serif", "sans"]) {
    const offsets = {"(":0, ")":0, "-":4, "=":4, "+":4, "<":5, ">":5, "~":4};
    const entries = input?.symbolOffsetY?.[family];
    if (entries && typeof entries === "object" && !Array.isArray(entries)) {
      for (const [key, value] of Object.entries(entries)) {
        if (!/^[\p{P}\p{S}\p{No}]$/u.test(key) || !Number.isFinite(value) || Math.abs(value) > 15) {
          console.warn(`설정 symbolOffsetY.${family}의 ${key} 값을 무시합니다.`);
          continue;
        }
        offsets[key] = value;
      }
    }
    result.symbolOffsetY[family] = offsets;
  }
  const w = result.workspace;
  if (w.zoomMin >= w.zoomMax) {
    console.warn("확대 범위가 비어 기본 범위를 사용합니다.");
    for (const k of ["zoomMin", "zoomMax"]) w[k] = schema.workspace[k].fallback;
  }
  for (const key of ["schoolName", "gradeInfo", "studentName"]) {
    result.defaults[key] = studentText(result.defaults[key], w.studentLimit);
  }
  // 메뉴와 저장 파일에서 공통으로 사용하는 지원값 목록
  result.sourcePage.readingOptions = {
    sourceFontSize: sizes,
    sourceFontFamily: ["serif", "sans"],
    sourceLineSpacing: ["auto", "140%", "160%", "180%", "200%", "220%", "240%", "260%", "280%", "300%"],
    sourceColumnCount: ["auto", "1", "2", "3"],
  };
  return result;
}
