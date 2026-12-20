// The renderer keeps the last complete set until a new set decodes in full.
export function createReefLoader({ readApproved, decode, apply, status, now=()=>performance.now(),
  timeoutMs=6000, retryMs=900 }) {
  let pending=null, attempts=0, nextAttempt=0, state='idle';

  function publish(next, automatic, error) {
    state=next;status(next,automatic,error);
  }

  async function start(automatic, files) {
    pending?.abort();
    const controller=new AbortController();
    pending=controller;
    if(automatic)attempts++;
    publish('loading',automatic);
    let timer;
    try{
      const expired=new Promise((_,reject)=>{
        timer=setTimeout(()=>{
          reject(new Error('等待逾時'));
          controller.abort();
        },timeoutMs);
      });
      const cancelled=new Promise((_,reject)=>{
        controller.signal.addEventListener('abort',()=>reject(new Error('載入已取消')),{once:true});
      });
      const images=await Promise.race([
        Promise.resolve().then(()=>automatic?readApproved(controller.signal):files)
          .then(input=>decode(input,controller.signal)),expired,cancelled
      ]);
      if(pending!==controller)return;
      apply(images,automatic);
      publish('ready',automatic);
    }catch(error){
      if(pending!==controller)return;
      controller.abort();
      if(automatic&&attempts<2){
        nextAttempt=now()+retryMs;
        publish('retrying',true,error);
      }else publish('failed',automatic,error);
    }finally{
      clearTimeout(timer);
      if(pending===controller)pending=null;
    }
  }

  return {
    tick(){
      if(!pending&&(state==='idle'||state==='retrying')&&now()>=nextAttempt)return start(true);
    },
    retry(){
      if(pending||state!=='failed')return;
      attempts=0;
      return start(true);
    },
    manual(files){return start(false,files);}
  };
}
