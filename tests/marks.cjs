// 실제 앱의 글꼴과 SVG 변환을 이용해 일반 칸과 줄 끝 배치를 검사한다.
async function inspectMarks() {
  const check = (ok, label) => { if (!ok) throw new Error(label); };
  const ends = Array.from(".,!?。，、．！？｡､)]}>）］｝＞」』〉》】〕〗”’");
  const symbols = Array.from("○●◎□■◇◆△▽♡♥☆★※%·℃@①㉠");
  let checks = 0;
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-500px;top:0;width:100px;height:100px";
  document.body.append(host);
  const initial = AppState.traceFontFamily;
  try {
    for (const family of ["serif","sans"]) {
      AppState.traceFontFamily = family;
      document.documentElement.classList.toggle("trace-font-sans", family === "sans");
      await document.fonts.ready;
      function verify(sample, last) {
        const cells = ManuscriptEngine.parseTextToManuscriptCells((last ? "가".repeat(8) : "")+sample,10);
        const cell = cells[last ? 9 : 1];
        drawCellContent(host,cell,"_S_",20);
        const nodes = [...host.querySelectorAll("text")];
        check(nodes.map(e=>e.textContent.trim()).join("")===sample, "문자 누락 "+sample);
        let right = 0;
        for (const node of nodes) {
          const ch = node.textContent.trim();
          const transform = node.transform.baseVal.consolidate().matrix;
          const {a,d,e,f} = transform;
          const fit = traceFit(ch,Number(node.getAttribute("font-size")),100);
          const x = e + fit.offset*a;
          const y = f + (Number(node.getAttribute("y"))-fit.baseline)*d;
          const left = x-fit.width*a/2;
          const h = fit.height*d/2;
          check(a>0 && d>0 && (ch==="가" || Math.abs(a-d)<0.001), "비율 "+sample);
          check(left>=right-0.01 && x+fit.width*a/2<=100.01, "좌우 겹침 "+sample);
          check(y>=h-0.01 && y+h<=100.01 && Math.abs(y-symbolY(ch,getPunctY(ch)))<0.01, "높이 "+sample);
          right = x+fit.width*a/2;
        }
        checks++;
      }
      // 서로 다른 보정값을 실제 SVG에 적용하고, 검사 후 사용자 설정을 복원한다.
      const originalOffsets = SETTINGS.symbolOffsetY;
      const delta = family === "serif" ? 3 : -2;
      try {
        SETTINGS.symbolOffsetY = {serif: {")":3}, sans: {")":-2}};
        for (const sample of [")", "가)"]) {
          verify(sample, sample === "가)");
          const node = host.querySelector("text:last-child");
          const scale = node.transform.baseVal.consolidate().matrix.d;
          const size = Number(node.getAttribute("font-size"));
          const y = (Number(node.getAttribute("y")) - traceFit(")",size,100).baseline)*scale;
          check(Math.abs(y - 50 - delta)<0.01, family + " 개별 보정");
          check(Math.abs(size - 86 * AppState.charScale)<0.01, "괄호 크기");
        }
      } finally { SETTINGS.symbolOffsetY = originalOffsets; }
      for (const mark of [...ends,...symbols,..."()（）~＜＞°™^*「『＜<〈《【〔〖:;+-=×÷〈“‘"]) verify(mark,false);
      for (const pair of ["?!","!!","？？","！？","。。","、、","..",",,","。”","‘!","?”"]) verify(pair,false);
      for (const a of ends) {
        verify("가"+a,true);
        for (const b of ends) verify("가"+a+b,true);
      }
      for (const symbol of symbols) verify(symbol+"?",true);
    }
    return checks;
  } finally {
    host.remove();
    AppState.traceFontFamily=initial;
    document.documentElement.classList.toggle("trace-font-sans",initial==="sans");
  }
}
module.exports = inspectMarks;
