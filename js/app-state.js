const DEFAULT_APP_STATE = {
  sourceText: SETTINGS.defaults.sourceText,
  hideInputTitle: false,
  articleTitle: SETTINGS.defaults.articleTitle,

  gridCols: SETTINGS.defaults.gridCols,
  charScale: SETTINGS.manuscript.charScale,
  traceOpacity: SETTINGS.manuscript.traceOpacity,
  practiceRows: false,

  hideStudentInfo: false,
  hideSchoolName: false,
  hideGradeInfo: false,
  hideStudentName: false,
  schoolName: SETTINGS.defaults.schoolName,
  gradeInfo: SETTINGS.defaults.gradeInfo,
  studentName: SETTINGS.defaults.studentName,

  excludeFirstPage: false,
  hideManuscriptHeader: false,
  hideCharCount: false,
  hidePageNumbers: false,
  traditionalGrid: false,
  sourceFontSize: SETTINGS.defaults.sourceFontSize,
  sourceFontFamily: "serif",
  sourceLineSpacing: "auto",
  sourceColumnCount: "auto",
  sourceColumnDivider: SETTINGS.sourcePage.showLandscapeColumnDivider,
  presetId: "none",
  presetMode: false,
  presetRestoreState: null,
  traceFontFamily: "serif",
  orientation: SETTINGS.defaults.orientation,

  headerLeftText: SETTINGS.sourcePage.headerLeftText,

  customFooterSourceText: null,
  customFooterGuideText: null,
  customFooterEmptyText: null,

  currentGridColor: SETTINGS.stroke.gridColor,

  crossGuide: SETTINGS.guide.crossGuide,
  crossGuideColor: SETTINGS.guide.crossGuideColor,
  crossGuideOpacity: SETTINGS.guide.crossGuideOpacity,

  leftTriangleGuide: SETTINGS.guide.leftTriangleGuide,
  leftTriangleGuideColor: SETTINGS.guide.leftTriangleGuideColor,
  leftTriangleGuideOpacity: SETTINGS.guide.leftTriangleGuideOpacity,

  topTriangleGuide: SETTINGS.guide.topTriangleGuide,
  topTriangleGuideColor: SETTINGS.guide.topTriangleGuideColor,
  topTriangleGuideOpacity: SETTINGS.guide.topTriangleGuideOpacity,

  diamondGuide: SETTINGS.guide.diamondGuide,
  diamondGuideColor: SETTINGS.guide.diamondGuideColor,
  diamondGuideOpacity: SETTINGS.guide.diamondGuideOpacity,

  squareGuide: SETTINGS.guide.squareGuide,
  squareGuideColor: SETTINGS.guide.squareGuideColor,
  squareGuideOpacity: SETTINGS.guide.squareGuideOpacity,
  squareGuideInset: SETTINGS.guide.squareGuideInset,

  gridOpacity: SETTINGS.stroke.gridOpacity,

  patternGuide: true,
  patternEmpty: true,

  charYOffset: 0,

  previewZoomMode: "width",
  previewZoomValue: 100,
};

// 저장 대상 기본값과 실행 중에만 쓰는 값을 구분한다.
const AppState = {
  ...DEFAULT_APP_STATE,
  lastComputedScale: 1.0,
  lastSavedTime: null,
};
