const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ROOT=path.resolve(__dirname,'..');
test('All eight stages resolve current delivery art without retired word-image fallback',()=>{
  const sandbox={URLSearchParams,location:{hostname:'game.example.com',search:''}};
  sandbox.window=sandbox;vm.createContext(sandbox);
  for(const script of ['delivery-lexicon','delivery-media','words','dev-mode','delivery-icon-art']){
    vm.runInContext(fs.readFileSync(path.join(ROOT,'js',script+'.js'),'utf8'),sandbox);
  }
  let count=0;
  for(const stage of [...sandbox.DELIVERY_MEDIA.stageIds,'yomi']){
    for(const word of sandbox.CONTENT.getStageWords(stage)){
      const asset=sandbox.DELIVERY_ICON_ART.pathFor(word);
      assert.match(asset,/^assets\/img\/vocabulary-icons\/[a-z-]+\/\d{2}\.webp$/);
      assert.ok(fs.existsSync(path.join(ROOT,asset)),word.jp);
      count++;
    }
  }
  assert.equal(count,280);
  for(const jp of ['ほん','さかな','たこ','おにぎり','さくら','はな','かさ','おちゃ','ふね','りんご']){
    assert.equal(sandbox.DELIVERY_ICON_ART.pathFor({jp}),null,jp);
  }
});
