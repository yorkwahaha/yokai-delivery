const test = require("node:test");
const assert = require("node:assert/strict");
const word = {jp:"ねこ",zh:"貓"}, choices = [word,{jp:"いぬ",zh:"狗"},{jp:"うさぎ",zh:"兔"}];
const load = () => require("../js/boss-seal-quiz.js");

for (const box of [0,1,2,3,4]) {
  test(`封印題熟練度 ${box}`, () => {
    const quiz = load().create(word,choices,box,"cat.mp3",true);
    assert.equal(quiz.mode,box < 3 ? "text" : "listening");
  });
}

test("聽辨題進入安全讀題後只播一個題音，播畢開放作答", () => {
  const api=load(), events=[];
  const quiz=api.create(word,choices,3,"cat.mp3",true);
  let finish;
  const audio = {
    speakRecorded(path,done) { events.push([path,quiz.mode,api.canAnswer(quiz)]); finish=done; },
    speak(jp) { events.push([jp,"feedback"]); }
  };
  api.present(quiz,false,audio,()=>events.push(["text intro"]));
  assert.deepEqual(events,[]);
  api.present(quiz,true,audio,()=>events.push(["text intro"]));
  api.present(quiz,true,audio,()=>events.push(["text intro"]));
  assert.deepEqual(events,[["cat.mp3","listening",false]]);
  assert.equal(api.canAnswer(quiz),false);
  finish("heard");
  assert.equal(api.canAnswer(quiz),true);
  api.hide(quiz);
  api.present(quiz,true,audio,()=>events.push(["text intro"]));
  api.feedback(quiz,false,audio);
  api.feedback(quiz,true,audio);
  assert.deepEqual(events,[["cat.mp3","listening",false],["ねこ","feedback"]]);
});

test("離開與播放失敗使用讀圖題，延遲事件不能復活題音", () => {
  for (const fail of ["interrupt","failed","gesture"]) {
    const api=load(), events=[];
    const quiz=api.create(word,choices,3,"cat.mp3",true);
    let finish;
    const audio={speakRecorded(path,done) { events.push(path); finish=done; return ()=>done("interrupted"); },
      speak:()=>events.push("speech")};
    api.present(quiz,true,audio,()=>events.push("intro"));
    if (fail === "interrupt") api.hide(quiz);
    else finish(fail);
    finish("heard");
    assert.equal(quiz.mode,"text");
    assert.equal(api.canAnswer(quiz),true);
    api.present(quiz,true,audio,()=>events.push("intro"));
    api.feedback(quiz,true,audio);
    assert.deepEqual(events,["cat.mp3"]);
  }
});

test("缺錄音或翻譯重複時用讀圖題，未介紹的生詞只教讀一次", () => {
  const api=load();
  for (const [answers,path] of [[choices,null],[[word,{jp:"ネコ",zh:"貓"}],"cat.mp3"]]) {
    const quiz=api.create(word,answers,3,path,true);
    assert.equal(quiz.mode,"text");
  }
  let intros=0;
  const quiz=api.create(word,choices,2,"cat.mp3",true);
  api.present(quiz,false,{},()=>intros++);
  api.present(quiz,true,{},()=>intros++);
  api.present(quiz,true,{},()=>intros++);
  assert.equal(intros,1);
});

test("正式尾王快測只在本機及私人區網進入隔離標準規則", () => {
  const gate = require("../js/dev-mode.js");
  for (const hostname of ["127.0.0.1","192.168.50.107"]) {
    for (const testName of ["run","boss","chase","pillar"]) {
      const loc={hostname,search:"?dev=1&oniTest="+testName};
      assert.equal(gate.nightTownOniTest(loc),testName);
      assert.equal(gate.usesStandardRules(loc),true);
      assert.equal(gate.sessionKey(loc),gate.DEV_KEY);
      assert.equal(gate.nightTownOniDuel(loc),false);
    }
  }
  const publicLoc={hostname:"example.org",search:"?dev=1&oniTest=boss"};
  assert.equal(gate.nightTownOniTest(publicLoc),null);
  assert.equal(gate.sessionKey(publicLoc),gate.OFFICIAL_KEY);
  assert.equal(gate.nightTownOniTest({hostname:"127.0.0.1",search:"?dev=1&oniTest=run&c3a=v2"}),null);
});
