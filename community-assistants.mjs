export const COMMUNITY_ASSISTANTS=Object.freeze([
 Object.freeze({id:'maya',name:'מאיה',nameEn:'Maya',role:'חדשות והקשר לשוק',roleEn:'News and market context',focus:'הסבר כותרות והבדל בין עובדה לפרשנות'}),
 Object.freeze({id:'itay',name:'איתי',nameEn:'Itay',role:'מחקר טכני',roleEn:'Technical research',focus:'מגמה, MA20 ו־MA150, מחזור ותנאים לאישור תרחיש'}),
 Object.freeze({id:'noa',name:'נועה',nameEn:'Noa',role:'תכנון סיכון ויומן',roleEn:'Risk planning and journal',focus:'גודל פוזיציה, סטופ, יחס סיכוי־סיכון ולמידה מהיומן'})
]);
export const communityAssistant=id=>COMMUNITY_ASSISTANTS.find(profile=>profile.id===id)||null;
export function communitySlot(now=Date.now()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(part=>[part.type,part.value]));
 const hour=Number(parts.hour),date=parts.year+'-'+parts.month+'-'+parts.day;
 if(hour<9||hour>=23)return null;
 const period=Math.floor((hour-9)/2);return {id:date+':'+period,date,assistantId:COMMUNITY_ASSISTANTS[period%3].id};
}
export function assistantQuestion(value){
 if(typeof value!=='string')throw Error('יש לכתוב שאלה.');
 const question=value.trim();
 if(question.length<3||question.length>1000||/[\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(question))throw Error('כתוב שאלה באורך 3–1,000 תווים.');
 return question;
}
