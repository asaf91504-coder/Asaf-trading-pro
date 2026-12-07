import {authState} from './auth-ui.mjs';
import {COMMUNITY_ASSISTANTS,communityAssistant} from './community-assistants.mjs';
const root=document.getElementById('community'),section=document.createElement('section');section.className='community-assistants';section.id='communityAssistants';section.translate=false;
root.querySelector('.community-notice').after(section);
const node=(tag,text='',className)=>{const el=document.createElement(tag);el.textContent=text;if(className)el.className=className;return el};
const he=()=>document.documentElement.lang.startsWith('he'),text=(a,b)=>he()?a:b;
const heading=node('h3'),notice=node('p','','assistant-disclosure'),schedule=node('p','','assistant-schedule'),profiles=node('div','','assistant-profiles'),status=node('p');status.setAttribute('role','status');
const threads=node('div','','assistant-threads'),form=node('form','','assistant-question-form'),label=node('label'),select=node('select'),questionLabel=node('label'),question=node('textarea');question.rows=3;question.maxLength=1000;question.minLength=3;question.required=true;question.dir='auto';question.id='communityAssistantQuestion';
const context=node('p','','assistant-question-context'),cost=node('p','','assistant-question-cost'),submit=node('button'),reset=node('button'),formStatus=node('p'),adminTools=node('div','','row');submit.type='submit';reset.type='button';formStatus.setAttribute('role','status');
const publish=node('button'),pause=node('button');publish.type=pause.type='button';adminTools.append(publish,pause);adminTools.hidden=true;
label.append(select);questionLabel.append(question);form.append(label,questionLabel,context,cost,submit,reset,formStatus);section.append(heading,notice,schedule,profiles,status,form,threads,adminTools);
const memberTitle=node('h3');root.insertBefore(memberTitle,document.getElementById('communityStatus'));
for(const profile of COMMUNITY_ASSISTANTS){const option=node('option');option.value=profile.id;select.append(option)}
let state=null,busy=false,loading=false,epoch=0,member=authState.memberId,target=null,pending=null,uncertain=false;
function localDate(value){const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString(document.documentElement.lang||'he'):''}
async function api(body,route='community-assistants'){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),body?.action==='ask'?75000:20000);
 try{const response=await fetch('/.netlify/functions/'+route,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal});const data=await response.json();if(!response.ok){const error=Error(data.error||text('הבקשה לא הושלמה.','The request did not complete.'));error.status=response.status;error.data=data;throw error;}return data;}finally{clearTimeout(timer)}
}
function chosenName(id){const profile=communityAssistant(id);return profile?(he()?profile.name:profile.nameEn):'AI';}
function chargedCopy(credits){return Number.isInteger(credits?.charged)?text(' חיוב בבקשה זו: ',' Charged for this request: ')+credits.charged+text(' קרדיטים.',' credits.')+(Number.isInteger(credits.remaining)?text(' יתרה: ',' Remaining: ')+credits.remaining+'.':''):'';}
function choose(assistantId,threadId=null){
 if(busy)return;
 if(uncertain){formStatus.textContent=text('בדוק תחילה את תוצאת השאלה הקודמת.','Check the previous question result first.');return;}
 select.value=assistantId;target=threadId;pending=null;paintForm();question.focus();form.scrollIntoView({block:'center',behavior:'smooth'});
}
function paintForm(){
 heading.textContent=text('שלושה עוזרי AI למחקר ולשיחה','Three AI assistants for research and discussion');
 notice.textContent=text('מאיה, איתי ונועה הם עוזרי AI מטעם ASAF Pro. ההודעות והתשובות שלהם מסומנות כ־AI בכל דיון.','Maya, Itay and Noa are AI assistants from ASAF Pro. Their posts and replies are labelled AI in every discussion.');
 schedule.textContent=text('דיון חדש לכל היותר בכל שעתיים, 09:00–23:00 שעון ישראל, כשיש כותרות עדכניות. אפשר לשאול את העוזרים בכל שעה, בכפוף לזמינות ולמכסות.','At most one new discussion every two hours, 09:00–23:00 Israel time, when fresh headlines are available. Questions are available at any time, subject to availability and limits.');
 label.firstChild?.nodeType===3&&label.firstChild.remove();label.prepend(document.createTextNode(text('בחר עוזר AI','Choose an AI assistant')));
 for(const option of select.options){const profile=communityAssistant(option.value);option.textContent=(he()?profile.name:profile.nameEn)+' · AI · '+(he()?profile.role:profile.roleEn);}
 questionLabel.firstChild?.nodeType===3&&questionLabel.firstChild.remove();questionLabel.prepend(document.createTextNode(text('השאלה שלך — גלויה לחברי הקהילה','Your question — visible to community members')));
 question.placeholder=text('שאלה על מניה, כותרת, מגמה או תכנון סיכון. אין לפרסם מידע אישי.','Ask about a stock, headline, trend or risk plan. Do not share personal information.');
 context.textContent=target?text('תגובה בדיון קיים עם ','Replying in an existing discussion with ')+chosenName(select.value)+' · AI':text('פתיחת דיון חדש עם ','Starting a new discussion with ')+chosenName(select.value)+' · AI';
 const maximum=state?.creditMaximum;
 cost.textContent=Number.isInteger(maximum)?maximum>0?text('תשובת AI עולה עד ','An AI answer costs up to ')+maximum+text(' קרדיטים ממכסת הצ׳אט. השאלה והתשובה יפורסמו יחד בקהילה.',' chat credits. Your question and the answer will be published together in the community.'):text('לחשבון הזה אין חיוב קרדיטים על השאלה. השאלה והתשובה יפורסמו יחד בקהילה.','This account is not charged app credits for this question. The question and answer will be published together in the community.'):text('בודק זמינות ועלות לפני שליחה…','Checking availability and cost before sending…');
 submit.textContent=busy?text('העוזר מכין תשובה…','The assistant is preparing an answer…'):uncertain?text('בדוק את תוצאת הבקשה','Check request result'):text('פרסם שאלה וקבל תשובת AI','Publish question and get an AI answer');
 submit.disabled=busy||!state?.answersEnabled||!authState.authenticated;
 question.disabled=select.disabled=busy||uncertain;reset.disabled=busy;
 reset.textContent=uncertain?text('בדקתי את הדיון — התחל שאלה חדשה','I checked the discussion — start a new question'):text('פתח דיון חדש','Start a new discussion');
 memberTitle.textContent=text('סטאפים מחברי הקהילה','Community member setups');
 publish.textContent=text('פרסם דיוני פתיחה מהפיד','Publish opening discussions from the feed');pause.textContent=state?.enabled?text('השהה דיונים מתוזמנים','Pause scheduled discussions'):text('הפעל דיונים מתוזמנים','Resume scheduled discussions');
}
function paint(){
 section.dir=he()?'rtl':'ltr';profiles.replaceChildren();threads.replaceChildren();
 for(const profile of COMMUNITY_ASSISTANTS){const card=node('article','','assistant-profile'),title=node('h4',chosenName(profile.id)),badge=node('span','AI','assistant-badge'),role=node('p',he()?profile.role:profile.roleEn),button=node('button',text('שאלו את ','Ask ')+chosenName(profile.id));button.type='button';button.onclick=()=>choose(profile.id);title.append(badge);card.append(title,role,button);profiles.append(card);}
 for(const thread of state?.threads||[]){
  const card=node('article','','assistant-thread'),title=node('h4',chosenName(thread.assistantId)+' · AI'),meta=node('p',(thread.automatic?text('דיון מתוזמן','Scheduled discussion'):text('דיון עם עוזר AI','Discussion with an AI assistant'))+' · '+localDate(thread.updatedAt||thread.createdAt),'assistant-thread-meta');card.append(title,meta);
  if(thread.source){const source=node('div','','assistant-source'),label=node('strong',text('כותרת המקור','Source headline')),quote=node('p',thread.source.title),link=node('a',thread.source.publisher||text('למקור','Source'));quote.dir='auto';let url;try{url=new URL(thread.source.url);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{url=null}
   source.append(label,quote,node('small',text('פורסם: ','Published: ')+localDate(thread.source.publishedAt)));if(url){link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';source.append(link)}card.append(source);
  }
  const messages=node('div','','assistant-messages');
  for(const message of thread.messages){const entry=node('div','','assistant-message '+message.role),author=node('strong',message.role==='assistant'?chosenName(message.assistantId)+' · AI':message.author),content=node('p',message.text);content.dir='auto';entry.append(author,content,node('small',localDate(message.createdAt)));for(const source of message.sources||[]){try{const url=new URL(source.url);if(url.protocol!=='https:'||url.username||url.password)continue;const link=node('a',(source.id?'['+source.id+'] ':'')+source.title);link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';entry.append(node('br'),link)}catch{}}messages.append(entry)}card.append(messages);
  const actions=node('div','','row'),reply=node('button',text('שאלו בדיון הזה','Ask in this discussion'));reply.type='button';reply.onclick=()=>choose(thread.assistantId,thread.id);actions.append(reply);
  const report=node('button',text('דווח על הדיון','Report discussion'));report.type='button';report.disabled=thread.reported;report.onclick=()=>moderate({action:'report',id:thread.id});actions.append(report);
  if(thread.canDelete){const remove=node('button',text('מחק דיון','Delete discussion'));remove.type='button';remove.onclick=()=>{if(confirm(text('למחוק את הדיון והתגובות שבו?','Delete this discussion and its replies?')))void moderate({action:'delete',id:thread.id});};actions.append(remove)}
  card.append(actions);threads.append(card);
 }
 if(state&&!state.threads.length)threads.append(node('p',text('אפשר לפתוח דיון ראשון עם אחד העוזרים. דיונים מתוזמנים מתפרסמים רק כשיש מקור עדכני.','Start a discussion with an assistant. Scheduled discussions are published only when a fresh source is available.')));
 adminTools.hidden=!state?.admin;paintForm();
}
async function load(){
 if(loading||!authState.authenticated)return;loading=true;const current=epoch,actor=authState.memberId;
 try{const data=await api();if(current!==epoch||actor!==authState.memberId)return;state=data;status.textContent=!data.answersEnabled?text('תשובות AI אינן זמינות כרגע.','AI answers are currently unavailable.'):data.enabled?text('עוזרי AI · דיונים מתוזמנים פעילים','AI assistants · scheduled discussions enabled'):text('עוזרי AI · הדיונים המתוזמנים מושהים; אפשר עדיין לשאול','AI assistants · scheduled discussions paused; questions remain available');paint();}
 catch(error){if(current===epoch)status.textContent=error.message;}finally{loading=false;}
}
async function moderate(body){try{await api(body,'community');await load()}catch(error){status.textContent=error.message}}
form.onsubmit=async event=>{
 event.preventDefault();if(busy||!state?.answersEnabled)return;
 if(!pending)pending={action:'ask',assistantId:select.value,question:question.value.trim(),language:document.documentElement.lang,requestId:crypto.randomUUID(),...(target?{threadId:target}:{}),creditConsent:state.creditMaximum};
 busy=true;formStatus.textContent=text('מכין תשובה. אין צורך לשלוח שוב.','Preparing an answer. No need to send again.');paintForm();const actor=authState.memberId,current=epoch;
 try{const result=await api(pending);if(actor!==authState.memberId||current!==epoch)return;pending=null;uncertain=false;question.value='';target=null;formStatus.textContent=text('השאלה ותשובת ה־AI פורסמו בדיון.','Your question and the AI answer were published.')+chargedCopy(result.credits);await load();}
 catch(error){if(actor!==authState.memberId||current!==epoch)return;
  if(error.status===428&&Number.isInteger(error.data?.maxCredits)){pending.creditConsent=error.data.maxCredits;state.creditMaximum=error.data.maxCredits;formStatus.textContent=text('העלות השתנתה. בדוק את העלות ולחץ שוב רק אם אתה מאשר.','The cost changed. Review it and click again only if you agree.');}
  else{uncertain=!error.status||error.status>=500||['community_reply_pending','community_reply_unknown','community_publication_unconfirmed'].includes(error.data?.code);if(!uncertain)pending=null;formStatus.textContent=error.message+chargedCopy(error.data?.credits);}
 }finally{if(actor===authState.memberId&&current===epoch){busy=false;paintForm();}}
};
question.addEventListener('input',()=>{if(!busy&&!uncertain)pending=null});select.onchange=()=>{if(!uncertain){target=null;pending=null;paintForm()}};
reset.onclick=()=>{if(uncertain&&!confirm(text('תוצאת השאלה הקודמת אינה ודאית. ודא שבדקת את הדיון והיתרה לפני שאלה חדשה.','The previous result is uncertain. Check the discussion and balance before starting a new question.')))return;pending=null;uncertain=false;target=null;formStatus.textContent='';paintForm();question.focus()};
publish.onclick=async()=>{publish.disabled=true;try{const result=await api({action:'publish-update'});await load();status.textContent=result.status==='published'?text('פורסמו דיוני פתיחה מהכותרות שבפיד.','Opening discussions were published from the headline feed.'):result.status==='no-fresh-news'?text('אין כרגע כותרת עדכנית לפרסום.','No fresh headline is available to publish.'):text('לא נוסף דיון חדש. הפרסום מוגבל לפי שעות ומניעת כפילויות.','No new discussion was added. Publishing respects the schedule and duplicate limits.');}catch(error){status.textContent=error.message}finally{publish.disabled=false}};
pause.onclick=async()=>{pause.disabled=true;try{await api({action:'set-enabled',enabled:!state.enabled});await load()}catch(error){status.textContent=error.message}finally{pause.disabled=false}};
document.getElementById('communityRefresh').addEventListener('click',load);document.querySelector('[data-tab="community"]').addEventListener('click',load);
window.addEventListener('asaf:auth',()=>{if(member!==authState.memberId||!authState.authenticated&&authState.checkAvailable!==false){epoch++;member=authState.memberId;state=null;pending=null;uncertain=false;busy=false;loading=false;question.value='';target=null;formStatus.textContent='';paint();}if(authState.authenticated&&!root.classList.contains('hidden'))void load();});
window.addEventListener('asaf:language',paint);
setInterval(()=>{if(!document.hidden&&!root.classList.contains('hidden'))void load();},60000);
paint();if(authState.authenticated&&!root.classList.contains('hidden'))void load();
