const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const code = readFileSync(join(__dirname, "../js/manuscript-engine.js"), "utf8");
const engine = runInNewContext(code + "\nManuscriptEngine", { AppState: { charScale: 0.8 } });
const parse = (s, width = 20) => engine.parseTextToManuscriptCells(s, width);
const text = c => c.char + (c.squeezedPunct || "");
const body = s => Array.from(parse(s)).filter(c => !c.isParagraphStartSpace && !c.isParagraphFiller).map(text);
const widths = [10, 12, 14, 16, 18, 20, 22, 24, 25];

test("숫자, 영문 단위와 한글 단위의 경계를 지킨다", () => {
  assert.deepEqual(body("123cm"), ["12", "3", "cm"]);
  assert.deepEqual(body("1A3kg"), ["1", "A", "3", "kg"]);
  assert.deepEqual(body("2026년100%"), ["20", "26", "년", "10", "0", "%"]);
  assert.deepEqual(body("3.14m"), ["3", ".", "14", "m"]);
  assert.deepEqual(body("AI Hello"), ["A", "I", " ", "He", "ll", "o"]);
});

test("일반 칸에서 허용된 부호만 합친다", () => {
  for (const pair of ["?!", "!?", "!!", "??", "..", ",,", ".”", ",’", "!”", "‘?", "！？", "。”"]) {
    assert.deepEqual(body(pair), [pair]);
  }
  for (const pair of ["()", "[]", "{}", ":;", ".,", "“”", "（하）", "！「", "】）"]) {
    assert.deepEqual(body(pair), Array.from(pair));
  }
});

test("직선 따옴표의 열기, 닫기, 영문 아포스트로피를 구별한다", () => {
  const roles = s => Array.from(parse(s)).filter(c => c.quote).map(c => c.quote);
  assert.deepEqual(roles('그는 "사과"라고 했다'), ["open", "close"]);
  assert.deepEqual(roles('"오늘은 \'봄\'이다"'), ["open", "open", "close", "close"]);
  assert.deepEqual(roles("'don't'"), ["open", "apostrophe", "close"]);
  assert.deepEqual(body('"좋아!"'), ["“", "좋", "아", "!”"]);
});

test("여는 부호를 뒤 글자와 함께 다음 줄로 이동한다", () => {
  for (const n of widths) {
    for (const open of ['"', "'", "(", "[", "{", "“", "‘", "（", "「", "『", "《", "＂", "【"]) {
      const cells = parse("가".repeat(n - 2) + open + "나", n);
      assert.ok(cells[n - 1].isParagraphFiller);
      assert.equal(cells[n].char, open);
      assert.equal(cells[n + 1].char, "나");
    }
    const cells = parse("가".repeat(n - 3) + "(“나”)", n);
    assert.deepEqual(Array.from(cells.slice(n, n + 3), text), ["(", "“", "나"]);
    const dialogue = parse("가".repeat(n - 1) + ' "나"', n);
    assert.equal(text(dialogue[n - 1]), "가");
    assert.equal(dialogue[n].quote, "open");
  }
});

test("마지막 칸은 부호 두 개까지 허용하고 나머지를 다음 줄로 보낸다", () => {
  for (const n of widths) {
    for (const marks of ["!?”", "！？）", "。」！", ".)?", "!!?", '."!', "，］？"]) {
      const cells = parse("가".repeat(n - 1) + marks, n);
      assert.equal(text(cells[n - 1]), "가" + marks.slice(0, 2));
      assert.equal(text(cells[n]), marks[2]);
      assert.equal(engine.getCellLayout(cells[n - 1]).chars.map(c => c.text).join(""), text(cells[n - 1]));
    }
    const paired = parse("가".repeat(n - 2) + "?!.”", n);
    assert.equal(text(paired[n - 1]), "?!");
    assert.equal(text(paired[n]), ".”");
  }
});

test("연속 공백, 문단 들여쓰기, 빈 줄과 결합 문자를 보존한다", () => {
  assert.deepEqual(body("가   나"), ["가", " ", " ", " ", "나"]);
  assert.deepEqual(body("가. 나, 다"), ["가", ".", "나", ",", "다"]);
  assert.deepEqual(body("가.” 나"), ["가", ".”", " ", "나"]);
  const p = parse("가\r\n\r\n나", 10);
  assert.equal(p.length, 30);
  assert.ok(p[20].isParagraphStartSpace);
  assert.equal(p[21].char, "나");
  assert.deepEqual(body("가👩‍💻"), ["가", "👩‍💻"]);
});

test("짝이 맞는 직선 따옴표만 표시용 곡선으로 변환한다", () => {
  for (const [input, expected] of [
    ['"오늘은 \'봄\'이다."', "“오늘은 ‘봄’이다.”"],
    ["'don't'", "‘don’t’"], ["I'm here", "I’m here"],
    ['그는"안녕"이라고', "그는“안녕”이라고"],
    ['"12"와 "34"', '“12”와 “34”'],
    ['12" 14" 5\'10"', '12" 14" 5\'10"'],
    ['5\' 10" "인용"', '5\' 10" “인용”'],
    ['＂전각＂', '“전각”'], ['“곡선” ‘유지’', '“곡선” ‘유지’'],
    ['"시작만', '"시작만'], ['끝만"', '끝만"'],
    ['"첫 줄\n다음 줄"', '"첫 줄다음 줄"'],
    ['"미완성 "정상"', '"미완성 “정상”'],
  ]) {
    assert.equal(body(input).join(""), expected);
  }
  assert.equal(parse("가나다라마바사아5'10그", 10)[9].squeezedPunct, "'");
  for (const width of widths) {
    const s = '"' + "가".repeat(width * 3) + '!"';
    const cells = parse(s, width);
    assert.equal(cells.map(text).join("").trim(), "“" + "가".repeat(width * 3) + "!”");
  }
});

test("마침표 세 개는 한 칸이고 여섯 개는 두 칸이다", () => {
  assert.deepEqual(body("가...나......다"), ["가", "...", "나", "...", "...", "다"]);
  assert.deepEqual(body("… ……"), ["…", " ", "…", "…"]);
  assert.deepEqual(body("．．．．．．"), ["．．．", "．．．"]);
  assert.deepEqual(body("3.14, .."), ["3", ".", "14", ",", ".."]);
  for (const width of widths) {
    const cells = parse("가".repeat(width - 1) + "...", width);
    assert.equal(text(cells[width - 1]), "가");
    assert.equal(text(cells[width]), "...");
    assert.ok(cells[width].ellipsis);
  }
});

test("두 칸짜리 줄표와 줄임표는 다음 행으로 함께 이동한다", () => {
  for (const width of widths) {
    for (const mark of ["―", "—", "......", "……"]) {
      const cells = parse("가".repeat(width - 2) + mark + "나", width);
      assert.ok(cells[width - 1].isParagraphFiller);
      assert.equal(text(cells[width]) + text(cells[width + 1]), mark);
      assert.equal(text(cells[width + 2]), "나");
      const nested = parse("가".repeat(width - 3) + "(" + mark + ")", width);
      assert.equal(nested[width].bracket, "open");
      assert.equal(nested[width + 3].bracket, "close");
    }
  }
  assert.deepEqual(body("가-나–다"), ["가", "-", "나", "–", "다"]);
});

test("단독 부호와 한 칸에 묶인 부호가 같은 높이 기준을 쓴다", () => {
  const { isGridMark, getPunctY } = runInNewContext(
    code + "\n({ isGridMark, getPunctY })", { AppState: { charScale: 0.8 } },
  );
  for (const [marks, y] of [
    ["“”‘’＂＇", 32], ["<>＜＞", 52.5], ["°™", 25], ["*^", 32],
    ["「『", 38], ["」』", 62], ["｡､", 74], [":;：；·+-=×÷~!?()[]※★", 50], [".,。、", 74], ["_", 82],
  ]) {
    for (const mark of marks) {
      assert.ok(isGridMark(mark), mark);
      assert.equal(getPunctY(mark), y, mark);
    }
  }
  for (const char of ["한", "12", "😀", "👩‍🏫"]) assert.equal(isGridMark(char), false);
  for (const sample of ["“?", "!”", ".’", "가나다라마바사아자.”", "가나다라마바사아:!"]) {
    const cell = parse(sample, 10).find(c => c.squeezedPunct);
    for (const item of engine.getCellLayout(cell).chars) {
      assert.equal(item.y, getPunctY(item.text), sample);
    }
  }
});

test("여러 문자와 기호가 섞여도 줄 경계에서 입력 순서와 내용이 보존된다", () => {
  for (const sample of ["「『한글』」", "AI3.14kg", "2026-12-20", "12:34", "010-1234-5678",
      "https://example.org/a", "……?!", "가漢あ👨‍👧", "OpenAI", "ABCdef"]) {
    for (const n of widths) {
      for (let pad = 0; pad < n; pad++) {
        const value = "한".repeat(pad) + sample;
        const cells = Array.from(parse(value,n)).filter(c => !c.isParagraphStartSpace && !c.isParagraphFiller);
        assert.equal(cells.map(text).join(""), value);
      }
    }
  }
});

test("문단 변경과 삭제 후의 배치는 처음부터 계산한 결과와 같다", () => {
  const first = "앞 문단 123cm\n\n그는 \"봄\"이라고 했다.";
  for (const n of widths) {
    for (const s of [first,first+"\n끝",first+"\n수정",first,"앞 문단 123cm",""]) {
      const cached = parse(s,n);
      const fresh = runInNewContext(code + "\nManuscriptEngine").parseTextToManuscriptCells(s,n);
      assert.equal(JSON.stringify(cached), JSON.stringify(fresh));
    }
  }
});

test("기호로 끝나는 칸도 부호를 두 개까지만 담고 나머지는 다음 줄로 보낸다", () => {
  for (const n of widths) {
    for (const mark of "○●◎□☆※★%·℃@™①㉠") {
      const cells = parse("가".repeat(n-2)+mark+"?!", n);
      assert.equal(text(cells[n-1]), mark+"?");
      assert.equal(text(cells[n]), "!");
    }
    const cells = parse("가".repeat(n-1)+"｡､!", n);
    assert.equal(text(cells[n-1]), "가｡､");
    assert.equal(text(cells[n]), "!");
  }
});
