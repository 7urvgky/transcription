const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const script = file => readFileSync(join(__dirname, "../js", file), "utf8");
const warnings = [];
const {createSettings, defaults} = runInNewContext(
  script("settings.js") + "\n({createSettings,defaults:createSettings()})",
  { console: {warn: message => warnings.push(message)} },
);

test("누락된 그룹과 잘못된 값만 복원하고 유효한 변경은 유지한다", () => {
  const settings = createSettings({
    layout: {pageSidePadding:25,pageTopPadding:NaN,pageBottomPadding:-3},
    manuscript: {showHorizontalLines:false,footerBottom:Infinity,traceOpacity:0},
    guide: {squareGuideInset:0.26, crossGuideOpacity:0, guideLineMm:"0.25"},
    defaults: {gridCols:"0",orientation:"horizontal",schoolName:"학교"},
    sourcePage: {lineBreakMode:"word",landscapeColumnGap:0},
    stroke: {gridColor:"red",gridOpacity:0.5},
    workspace: {recentLimit:2.5},
    manuscriptPreset: null,
  });
  assert.equal(settings.layout.pageSidePadding,25);
  assert.equal(settings.manuscript.showHorizontalLines,false);
  assert.equal(settings.guide.crossGuideOpacity,0);
  assert.equal(settings.defaults.schoolName,"학교");
  assert.equal(settings.sourcePage.lineBreakMode,"word");
  assert.equal(settings.stroke.gridOpacity,0.5);
  assert.equal(settings.manuscriptPreset.sideMarginMm,14);
  for (const name of ["layout.pageTopPadding","layout.pageBottomPadding","manuscript.footerBottom",
    "manuscript.traceOpacity","guide.squareGuideInset","guide.guideLineMm","defaults.gridCols",
    "defaults.orientation","sourcePage.landscapeColumnGap","stroke.gridColor","workspace.recentLimit"]) {
    const [group,key] = name.split(".");
    assert.equal(settings[group][key],defaults[group][key]);
    assert.ok(warnings.some(message=>message.includes(name)));
  }
});

test("시스템 선택지와 저장 설정을 분리하고 모든 일반 설정의 타입 오류를 복원한다", () => {
  const options = createSettings({sourcePage:{readingOptions:{sourceColumnCount:["0"]}}});
  assert.deepEqual(options.sourcePage.readingOptions,defaults.sourcePage.readingOptions);
  for (const [group, fields] of Object.entries(defaults)) {
    for (const [key, value] of Object.entries(fields)) {
      const result = createSettings({[group]:{[key]:null}});
      assert.deepEqual(result[group][key],value,group+"."+key);
    }
  }
});

test("A4 좌우 여백으로 원고지와 줄 노트의 폭을 계산한다", () => {
  const code = ["settings.js","app-state.js","manuscript-engine.js","line-note-page.js"].map(script).join("\n");
  const {state,settings,engine,note} = runInNewContext(code+
    "\n({state:AppState,settings:SETTINGS,engine:ManuscriptEngine,note:lineNoteMetrics})");
  for (const [mode,width] of [["portrait",210],["landscape",297]]) {
    state.orientation = mode;
    for (const margin of [12,15,20,25,30]) {
      settings.layout.pageSidePadding = margin;
      assert.equal(engine.getUsableGridWidthMm(),width-2*margin);
      assert.equal(note().widthMm,width-2*margin-8);
    }
  }
});

test("학생 정보의 글자 수와 확대 범위를 조합해 검사한다", () => {
  const result = createSettings({
    workspace: {studentLimit: 2, zoomMin:100, zoomMax:100},
    defaults: {studentName:"가👨‍👧나",sourceFontSize:"14pt"}
  });
  assert.equal(result.defaults.studentName, "가👨‍👧");
  assert.equal(result.defaults.sourceFontSize,"14pt");
  assert.equal(result.workspace.zoomMin,30);
  assert.equal(result.workspace.zoomMax,200);
});

test("기호 높이는 글꼴별로 분리하고 잘못된 항목만 기본값으로 되돌린다", () => {
  const {symbolOffsetY} = createSettings({symbolOffsetY:{
    serif: {"(":1.5, "-":99, "가":5, "★":-2}, sans: {"(":-1, ">":0},
  }});
  assert.equal(symbolOffsetY.serif["("],1.5);
  assert.equal(symbolOffsetY.sans["("],-1);
  assert.equal(symbolOffsetY.serif["-"],0);
  assert.equal(symbolOffsetY.serif["가"],undefined);
  assert.equal(symbolOffsetY.serif["★"],-2);
  assert.equal(symbolOffsetY.sans["★"],undefined);
  assert.equal(symbolOffsetY.sans[">"],0);
  assert.equal(symbolOffsetY.serif[">"],0);
});

test("명조체와 고딕체의 괄호와 연산 기호는 기본적으로 중앙에 놓인다", () => {
  const configured = runInNewContext(script("settings.js") + "\nSETTINGS");
  for (const settings of [configured, defaults]) {
    for (const family of ["serif", "sans"]) {
      for (const ch of "()-=+<>~") assert.equal(settings.symbolOffsetY[family][ch], 0);
    }
  }
});
