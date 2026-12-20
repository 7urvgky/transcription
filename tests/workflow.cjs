// 임시 프로필과 임의 포트에서만 실행한다. 실제 저장소와 네트워크에는 접근하지 않는다.
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const {createServer} = require("node:http");
const {readFile} = require("node:fs/promises");
const path = require("node:path");

const types = {".js":"text/javascript", ".html":"text/html; charset=utf-8", ".css":"text/css",
  ".woff2":"font/woff2", ".png":"image/png", ".svg":"image/svg+xml", ".webmanifest":"application/manifest+json"};
const server = createServer(async (req,res) => {
  const file = new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
  const type = types[path.extname(file)];
  if (!type || !/^[\w./-]+$/.test(file) || file.includes("..")) return res.writeHead(404).end();
  try {
    const data = await readFile(path.join(__dirname,"..",file));
    res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store"}).end(data);
  } catch { res.writeHead(404).end(); }
});

async function run() {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || "chrome"});
  try {
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const url = "http://127.0.0.1:" + server.address().port;
    const errors = [];
    const context = await browser.newContext();
    async function open(blocked=false) {
      const page = await context.newPage();
      page.on("pageerror",e=>errors.push(e.message));
      page.on("dialog", d=>d.accept());
      if (blocked) await page.addInitScript(()=>Object.defineProperty(window,"localStorage",{
        get() { throw new DOMException("blocked","SecurityError"); }
      }));
      await page.goto(url);
      await ready(page);
      return page;
    }
    async function ready(page) {
      await page.waitForSelector("#font-loading",{state:"detached",timeout:10000});
      await page.waitForSelector(".print-page",{timeout:5000});
      assert.deepEqual(errors,[]);
    }
    // 빈 캐시에서 임시 저장이 첫 지면으로 열릴 때의 좌표를 새 입력과 비교한다.
    for (const family of ["serif", "sans"]) {
      const tab = await browser.newPage({serviceWorkers:"block"});
      tab.on("dialog", d=>d.accept());
      await tab.addInitScript(font=>{
        localStorage.manuscriptPaperData = JSON.stringify({
          sourceText:"가()-=+<>~",traceFontFamily:font,excludeFirstPage:true,patternEmpty:false
        });
      }, family);
      await tab.goto(url);
      await ready(tab);
      const positions = () => tab.evaluate(()=>Array.from(
        document.querySelectorAll(".grid-cell-guide svg text"),
        el=>[el.textContent,el.getAttribute("y"),el.getAttribute("transform")]));
      const draft = await positions();
      assert.equal(draft.length,8);
      await tab.fill("#source-text","한글");
      await tab.evaluate(()=>{debouncedRender.flush();resetTextMeasurements();});
      await tab.fill("#source-text","가()-=+<>~");
      await tab.evaluate(()=>debouncedRender.flush());
      assert.deepEqual(await positions(),draft,family+" 복원 후 기호 좌표");
      await tab.close();
    }
    console.log("두 글꼴의 임시 저장과 새 입력 기호 좌표 일치");
    const p = await open();
    console.log("기호 배치 검사", await p.evaluate(require("./marks.cjs")));
    const evaluate = fn=>p.evaluate(fn);
    await p.click("#btn-landscape");
    await evaluate(()=>document.querySelector("#source-column-divider").click());
    await p.fill("#source-text","새로고침 직전 입력");
    await p.reload();
    await ready(p);
    assert.deepEqual(await evaluate(()=>[AppState.sourceText,AppState.sourceColumnDivider]),
      ["새로고침 직전 입력",false]);
    await p.fill("#input-name","가나다라마바사아자👨‍👧하");
    assert.equal(await evaluate(()=>AppState.studentName),"가나다라마바사아자👨‍👧");
    await evaluate(()=>debouncedSave.flush());
    const other = await open();
    await p.fill("#source-text","첫 탭");
    await evaluate(()=>debouncedSave.flush());
    await other.fill("#source-text","둘째 탭");
    await other.evaluate(()=>debouncedSave.flush());
    assert.equal(await evaluate(()=>JSON.parse(localStorage.manuscriptPaperData).sourceText),"첫 탭");
    assert.ok(await evaluate(()=>JSON.parse(localStorage["transcription.recentDocuments"]).some(row=>row.data.sourceText==="둘째 탭")));
    await other.close();
    await evaluate(()=>{
      const key = "transcription.recentDocuments";
      localStorage[key] = JSON.stringify([null,{},...JSON.parse(localStorage[key])]);
      document.getElementById("recent-work").click();
    });
    assert.ok(await p.locator(".library-apply").count()>=2);
    await p.click("#close-library");
    const blocked = await open(true);
    await blocked.fill("#source-text","저장 차단");
    await blocked.evaluate(()=>{debouncedRender.flush();debouncedSave.flush();});
    assert.match(await blocked.locator("#auto-save-status").innerText(),/저장소/);
    await blocked.close();
    assert.equal(await evaluate(()=>{
      const stamp=AppState.lastSavedTime, set=Storage.prototype.setItem;
      try {
        Storage.prototype.setItem=()=>{throw new Error("quota")};
        AppState.articleTitle="실패";
        saveToLocalStorage();
        return stamp===AppState.lastSavedTime && document.querySelector("#auto-save-status").textContent.includes("실패");
      } finally { Storage.prototype.setItem=set; }
    }),true);
    console.log("임시 저장, 다단, 학생 정보, 두 탭, 손상된 목록, 저장 차단 및 실패 통과");
    await evaluate(async()=>{
      window.showSaveFilePicker=async()=>{throw new Error("write failure")};
      await exportSettings();
    });
    assert.equal(await p.locator("#modal-title").textContent(),"저장 실패");
    await p.click("#modal-btn-confirm");
    const fileInput=p.locator('input[type="file"]').first();
    const loadFile = buffer => fileInput.setInputFiles({name:"test.json",mimeType:"application/json",buffer});
    await loadFile(Buffer.alloc(5*1024*1024+1));
    assert.match(await p.locator("#modal-message").textContent(),/5MiB/);
    await p.click("#modal-btn-confirm");
    await loadFile(Buffer.from(JSON.stringify({sourceText:"파일 복원",sourceColumnDivider:false})));
    await p.waitForFunction(()=>AppState.sourceText==="파일 복원");
    assert.equal(await evaluate(()=>AppState.sourceColumnDivider),false);
    console.log("파일 저장 실패, 크기 제한 및 JSON 복원 통과");
    assert.equal(await evaluate(()=>hasClippedCaption()), false);
    await p.fill("#input-title","제목 ".repeat(120));
    await evaluate(()=>debouncedRender.flush());
    await p.locator(".footer-label-guide").first().fill("꼬리말 ".repeat(120));
    await evaluate(()=>preparePrint());
    assert.ok(await evaluate(()=>{
      const footer = document.querySelector(".footer-label-guide").parentElement;
      const last = [...footer.closest(".print-page").querySelectorAll(".grid-cell-guide")].at(-1);
      return hasClippedCaption() && last.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top;
    }));
    await p.locator(".footer-label-guide").first().fill("");
    await evaluate(()=>setOrientation("portrait"));
    assert.deepEqual(await evaluate(()=>[AppState.customFooterGuideText,document.querySelector(".footer-label-guide").textContent.trim()]),["",""]);
    assert.ok(await evaluate(()=>{
      AppState.articleTitle="문단";
      AppState.sourceColumnCount="3";
      AppState.sourceFontSize="24pt";
      const prefix="한국어 문단  ".repeat(130)+"\n\n";
      for (const value of [prefix+"끝", prefix+"새 내용", prefix,prefix.slice(0,120)]) {
        const paragraphs=value.split("\n");
        const pages=SourcePageEngine.paginateSourceText(paragraphs);
        const notes=SourcePageEngine.splitTextForLineNote(value,25);
        resetTextMeasurements();
        if (JSON.stringify(pages)!==JSON.stringify(SourcePageEngine.paginateSourceText(paragraphs)) ||
          JSON.stringify(notes)!==JSON.stringify(SourcePageEngine.splitTextForLineNote(value,25))) return false;
      }
      return true;
    }));
    assert.ok(await evaluate(()=>{
      Object.assign(AppState,{gridCols:"10",excludeFirstPage:true,sourceText:"한 줄\n".repeat(115)});
      renderPages();
      const count=pendingPages.size;
      AppState.studentName="새 이름";
      window.dispatchEvent(new Event("beforeprint"));
      return count>0 && pendingPages.size===0 && [...document.querySelectorAll(".print-page")].every(
        page=>page.querySelector(".grid-cell-guide") && page.querySelector(".name-placeholder").textContent==="새 이름");
    }));
    console.log("긴 제목과 꼬리말, 빈 꼬리말, 부분 재계산, 인쇄 전 모든 쪽 생성 통과");
    await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:20000});
    await context.setOffline(true);
    await p.reload();
    await ready(p);
    assert.ok(await evaluate(()=>document.fonts.check('500 16px "Noto Serif KR"',"한글")));
    assert.deepEqual(errors,[]);
    console.log("오프라인 재실행 통과");
  } finally { server.close(); await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
