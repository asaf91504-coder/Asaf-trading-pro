export function shouldSendOnEnter(event,touchKeyboard=false){
 return event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&!touchKeyboard;
}
export function isChatNearBottom(log){
 return log.scrollHeight-log.scrollTop-log.clientHeight<=80;
}

export function mountChatViewport(log,input){
 const chat=log.closest('#chat'),form=input.form;
 const viewport=window.visualViewport;
 const mobile=matchMedia('(max-width:900px), (pointer:coarse) and (max-width:1100px)');
 const notice=document.createElement('button');
 notice.id='newChatAnswer';
 notice.type='button';
 notice.hidden=true;
 const done=document.createElement('button');
 done.id='closeChatKeyboard';
 done.type='button';
 done.textContent=document.documentElement.lang==='he'?'סיום הקלדה':'Done';
 done.onclick=()=>input.blur();
 done.addEventListener('pointerdown',e=>e.preventDefault());
 let unread=null,frame=0,anchor=null;
 const hide=()=>{notice.hidden=true;unread=null};
 notice.addEventListener('pointerdown',e=>e.preventDefault());
 notice.onclick=()=>{hide();log.scrollTop=log.scrollHeight};
 log.addEventListener('scroll',()=>{if(isChatNearBottom(log))hide()},{passive:true});
 new MutationObserver(()=>{if(!log.contains(unread))hide()}).observe(log,{childList:true});
 // Remember the first visible message across reflow, including orientation changes.
 function remember(){
  if(!mobile.matches||!log.clientHeight||isChatNearBottom(log)){anchor=null;return}
  const top=log.getBoundingClientRect().top;
  const item=Array.from(log.children).find(node=>node.getBoundingClientRect().bottom>top);
  anchor=item?{item,offset:item.getBoundingClientRect().top-top}:null;
 }
 log.addEventListener('scroll',remember,{passive:true});
 function update(){
  frame=0;
  const active=mobile.matches&&document.activeElement===input&&!chat.classList.contains('hidden');
  const follow=isChatNearBottom(log);
  if(active&&!done.isConnected)chat.prepend(done);
  chat.classList.toggle('typing-mobile',active);
  if(active){
   chat.style.setProperty('--visible-chat-height',(viewport?.height??innerHeight)+'px');
   chat.style.setProperty('--visible-chat-top',(viewport?.offsetTop??0)+'px');
  }
  if(!mobile.matches||!log.clientHeight)return;
  if(anchor&&log.contains(anchor.item)){
   log.scrollTop+=anchor.item.getBoundingClientRect().top-log.getBoundingClientRect().top-anchor.offset;
  }else if(follow&&notice.hidden)log.scrollTop=log.scrollHeight;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(update)}
 input.addEventListener('focus',schedule);
 input.addEventListener('blur',schedule);
 // Keep a touch on Send from dismissing the keyboard and moving its target.
 form.querySelector('button').addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&document.activeElement===input)e.preventDefault();
 });
 window.addEventListener('resize',schedule);
 viewport?.addEventListener('resize',schedule);
 viewport?.addEventListener('scroll',schedule);
 return {hide,notify(item){
  unread=item;
  log.after(notice);
  notice.textContent=document.documentElement.lang==='he'?'תשובה חדשה ↓':'New answer ↓';
  notice.hidden=false;
 }};
}
