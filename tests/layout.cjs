// 실행 방법은 README의 지면 검사 절을 참고한다. 임시 브라우저에서만 설정을 바꾼다.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path");
const { createHash } = require("node:crypto");

async function openApp(browser, root) {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: {width: 1440, height: 1400} });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(1) || "index.html";
    if (url.host !== "127.0.0.1" || !/^[\w./-]+$/.test(name) || name.includes("..")) return route.abort();
    return route.fulfill({path: path.join(root, name)});
  });
  await page.goto("http://127.0.0.1/");
  await page.waitForSelector(".print-page", {timeout: 10000});
  await page.waitForSelector("#font-loading", {state:"detached", timeout:10000});
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(errors, []);
  return {page, errors};
}

async function reference(page) {
  await page.addStyleTag({content:"#preview-tools,#paper-notice{display:none!important}"});
  await page.evaluate(()=>{AppState.previewZoomMode="manual";AppState.previewZoomValue=100;});
  // 부호 수정 검토 시에만 마지막 칸에 추가된 부호를 가리고 첫 글자와 지면을 비교한다.
  if (process.env.COMPARE_BODY === "1") {
    await page.addStyleTag({content:'.grid-cell-guide[data-char-state*="_S_"] svg text ~ text {visibility:hidden}'});
  }
  const result = {};
  const presets = await page.evaluate(() => Object.keys(MANUSCRIPT_PRESETS).filter(id => id !== "none"));
  for (const mode of ["portrait", "landscape"]) {
    for (const kind of ["grid", "traditional", "line"]) {
      await page.evaluate(([mode,kind]) => {
        Object.assign(AppState, {traditionalGrid:kind==="traditional", gridCols:kind==="line"?"line":"20"});
        setOrientation(mode);
      },[mode,kind]);
      await capture(mode + "-" + kind);
    }
  }
  for (const id of presets) {
    await page.evaluate(id=>applyManuscriptPreset(id),id);
    await capture(id);
  }
  async function capture(key) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (let i=0;i<3;i++) await new Promise(requestAnimationFrame);
    });
    const pages = page.locator("#pages-container .print-page");
    for(let i=0;i<await pages.count();i++) {
      await pages.nth(i).evaluate(el => {
        // 매 쪽을 같은 화면 좌표에 두어 스크롤에 의한 소수 픽셀 차이를 배제한다.
        const wrapper = el.parentElement;
        wrapper.style.position = "fixed";
        wrapper.style.inset = "0 0 auto";
        wrapper.style.zIndex = "100";
      });
      const png = await pages.nth(i).screenshot({animations:"disabled"});
      await pages.nth(i).evaluate(el => {
        const s = el.parentElement.style;
        s.position = s.inset = s.zIndex = "";
      });
      result[key+"-"+i] = createHash("sha256").update(png).digest("hex");
    }
  }
  return result;
}

async function run() {
  const browser = await chromium.launch({args:["--disable-gpu","--disable-lcd-text"],channel:process.env.BROWSER_CHANNEL || "chrome"});
  try {
    const {page, errors} = await openApp(browser,path.resolve(__dirname,".."));
    if (process.env.BASELINE) {
      const original = await openApp(browser,path.resolve(process.env.BASELINE));
      for (const {page: target} of [original, {page}]) {
        await target.evaluate(async()=>{for(let i=0;i<3;i++) await new Promise(requestAnimationFrame);});
      }
      // 화면 맞춤 배율에서는 안티앨리어싱 차이가 생길 수 있어 요소의 좌표와 서식을 비교한다.
      const editor = target => target.evaluate(() =>
        [...document.querySelectorAll("header, aside, aside *, #preview-tools, #preview-tools *, #pages-container .print-page")]
          .filter(el => el.getClientRects().length)
          .map(el => {
            const {x,y,width,height} = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return [el.tagName,el.id,x,y,width,height,style.font,style.color,style.backgroundColor,style.opacity];
          }));
      assert.deepEqual(await editor(page), await editor(original.page), "기본 편집 화면 배치와 서식");
      console.log("기본 편집 화면 배치와 서식 일치");
      const before = await reference(original.page);
      const after = await reference(page);
      const different = [...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>before[k]!==after[k]);
      assert.deepEqual(different, []);
      assert.deepEqual(original.errors, []);
      console.log(process.env.COMPARE_BODY === "1" ? "결합 부호 제외 지면 일치" : "기본 지면 이미지 일치", Object.keys(before).length);
      await original.page.close();
      await page.evaluate(()=>{debouncedSave.flush();localStorage.clear();});
      await page.reload();
      await page.waitForSelector(".print-page");
      await page.waitForSelector("#font-loading", {state:"detached"});
    }
    await checkLayouts(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1});


// CSS 픽셀 오차만 허용한다. 각 조합은 앱의 실제 페이지 생성 함수를 거친다.
async function checkLayouts(page) {
  for (const media of ["screen", "print"]) {
    await page.emulateMedia({media});
    const count = await page.evaluate(() => {
      const defaults = structuredClone(SETTINGS);
      const initialState = structuredClone(AppState);
      const variants = [
        {},
        {manuscript: {footerBottom:18}},
        {layout: {pageBottomPadding:10}},
        {layout: {pageTopPadding:12}},
        {layout: {pageSidePadding:25}},
        {layout: {pageSidePadding:15}},
        {manuscript: {showHorizontalLines:false}},
        {layout: {pageSidePadding:12,pageTopPadding:8,pageBottomPadding:8},
          manuscript:{footerBottom:25,showHorizontalLines:false}},
        {layout: {pageSidePadding:30,pageTopPadding:35,pageBottomPadding:35},
          manuscript:{traditionalRowGap:5,gridLineGap:6}, linenote:{sideInsetMm:10}},
      ];
      const widths = ["10","12","14","16","18","20","22","24","line"];
      const rect = el => el.getBoundingClientRect();
      const mm = 96/25.4;
      let checks = 0;
      function check(ok, what) {
        if (!ok) throw Error([what,checks,AppState.orientation,AppState.gridCols,AppState.presetId].join(" / "));
      }
      const host = document.createElement("div");
      host.style.cssText = "position:absolute;top:0;left:-200vw;visibility:hidden";
      document.body.append(host);
      function build(mode, rows) {
        const spec = {type:AppState.gridCols==="line"?"line":"grid",currentMode:mode,pageIdx:0,totalGridPages:1};
        const cls = "a4-page print-page " + AppState.orientation + "-page";
        const header = buildHeaderHTML(getBlankPlaceholders());
        const wrapper = spec.type==="line"
          ? buildLineNoteSkeletonPage(spec,cls,header,rows)
          : buildSkeletonPage(spec,cls,header,rows,rows*Number(AppState.gridCols));
        host.replaceChildren(wrapper);
        return wrapper.querySelector(".print-page-inner");
      }
      for (const patch of variants) {
        Object.assign(SETTINGS,structuredClone(defaults));
        for(const [group,values] of Object.entries(patch)) Object.assign(SETTINGS[group],values);
        for(const orientation of ["portrait","landscape"]) {
          Object.assign(AppState,{orientation,presetMode:false,presetId:"none",hideStudentInfo:false,
            hideInputTitle:false,hideManuscriptHeader:false,hidePageNumbers:false});
          updatePageStyleSheet();
          const pageWidth = orientation==="portrait"?210:297;
          for(const hideManuscriptHeader of [false,true]) {
            for(const traditionalGrid of [false,true]) {
              for(const gridCols of widths) {
                Object.assign(AppState,{gridCols,traditionalGrid,hideManuscriptHeader,hidePageNumbers:false});
                const rows = getActiveGridRows(gridCols);
                const line = gridCols==="line";
                const inner = build("guide",rows);
                const paper = rect(inner), footer = rect(inner.lastElementChild);
                const grid = line ? inner.querySelector(".manuscript-grid-border") :
                  inner.querySelector(".grid-cell-guide").closest(".traditional-grid-container, .relative.mx-auto");
                const box = rect(grid);
                const side = SETTINGS.layout.pageSidePadding + (line ? SETTINGS.linenote.sideInsetMm : 0);
                check(rows>0 && Number.isInteger(rows),"행 수");
                check(Math.abs(box.width/mm - (pageWidth-2*side))<0.1,"지면 폭");
                check(Math.abs((box.left-paper.left)/mm - side)<0.1,"왼쪽 여백");
                const bottom = line ? rect(grid.lastElementChild).bottom : rect(inner.children[1]).bottom;
                check(bottom<=footer.top+0.1,"꼬리말 겹침");
                if(hideManuscriptHeader) check(Math.abs(box.top+box.bottom-paper.top-paper.bottom)<0.2,"세로 중앙");
                AppState.hidePageNumbers = true;
                check(getActiveGridRows(gridCols)===rows,"꼬리말 숨김");
                checks++;
              }
            }
          }
          Object.assign(AppState,{hidePageNumbers:false,hideManuscriptHeader:false});
          for(const columns of ["1","2","3"]) {
            AppState.sourceColumnCount = columns;
            const text = "여백과 줄바꿈 검사용 문장입니다. ".repeat(140);
            const pages = SourcePageEngine.paginateSourceText([text]);
            check(pages.flatMap(p=>p.segments.map(s=>s.text)).join("")===text,"원문 누락");
            checks++;
          }
        }
      }

      for (const preset of Object.values(MANUSCRIPT_PRESETS).filter(p=>p.id!=="none")) {
        Object.assign(AppState,{presetId:preset.id,presetMode:true,orientation:preset.orientation,
          gridCols:String(preset.cols),hidePageNumbers:false,hideManuscriptHeader:false});
        updatePageStyleSheet();
        for (const custom of [0,1,2]) {
          Object.assign(SETTINGS,structuredClone(defaults));
          if(custom===1) Object.assign(SETTINGS.manuscriptPreset,{sideMarginMm:23,topReservedMm:33,bottomReservedMm:23});
          if(custom===2) {
            Object.assign(SETTINGS.manuscriptPreset,{sideMarginMm:10,topReservedMm:20,bottomReservedMm:10,
              studentInfoTopMm:16,studentInfoFontSizePx:18});
            Object.assign(SETTINGS.manuscript,{gridLineGap:6,traditionalRowGap:5});
          }
          for(const traditionalGrid of [false,true]) {
            AppState.traditionalGrid = traditionalGrid;
            const inner=build("guide",getActiveGridRows(AppState.gridCols));
            const grid=inner.querySelector(".traditional-grid-container");
            const box=rect(grid), paper=rect(inner);
            check(grid.querySelectorAll(".grid-cell-guide").length===preset.rows*preset.cols,"프리셋 칸 수");
            check((box.left-paper.left)/mm>=SETTINGS.manuscriptPreset.sideMarginMm-0.1,"프리셋 여백");
            check(Math.abs(box.top+box.bottom-paper.top-paper.bottom)<0.2,"프리셋 중앙");
            const student = rect(inner.querySelector(".school-placeholder").parentElement);
            check(box.top - SETTINGS.manuscript.gridLineGap*mm > student.bottom, "프리셋 학생 정보 겹침");
            check(box.top>paper.top && box.bottom<paper.bottom,"프리셋 넘침");
            checks++;
          }
        }
      }
      for (const base of [0.1,0.2,0.65]) {
        const slider = document.getElementById("trace-opacity");
        DEFAULT_APP_STATE.traceOpacity = base;
        slider.value = 25;
        slider.dispatchEvent(new Event("input"));
        slider.dispatchEvent(new MouseEvent("dblclick"));
        check(slider.value==="70" && AppState.traceOpacity===base, "농도 초기화");
        checks++;
      }
      DEFAULT_APP_STATE.traceOpacity = defaults.manuscript.traceOpacity;
      host.remove();
      Object.assign(SETTINGS, defaults);
      Object.assign(AppState, initialState);
      return checks;
    });
    console.log(media, count);
  }
}
