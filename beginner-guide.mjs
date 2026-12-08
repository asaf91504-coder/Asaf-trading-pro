import {helpCopy} from './beginner-help-copy.mjs';
const main=document.getElementById('mainContent');
if(main){
 const guide=document.createElement('details');guide.className='panel beginner-guide';guide.id='beginnerGuide';
 const summary=document.createElement('summary');summary.textContent='חדש כאן? התחלה בשתי דקות';
 const intro=document.createElement('p');intro.textContent='ASAF Pro עוזר לחקור מניות וקריפטו. מתחילים בחיפוש חברה או בסורק, בודקים את הנתונים ורק אז בוחנים תרחיש.';
 const steps=document.createElement('ol');
 for(const text of ['חפש שם חברה, למשל אפל, ופתח את הגרף. בדוק את תאריך הנתונים.','בסורק, ״עומדת במסננים״ מתאר את הבדיקה. ״ממתין לחצייה״ אומר שתנאי הכניסה עדיין לא התקיים.','תרגל במחשבון הסיכון עם הדוגמה המוכנה, לפני הזנת מספרים משלך.']){const item=document.createElement('li');item.textContent=text;steps.append(item);}
 const glossary=document.createElement('details'),glossaryTitle=document.createElement('summary'),list=document.createElement('dl');glossaryTitle.textContent='מושגים בקצרה';
 for(const [term,explanation] of [
  ['Long / Short','לונג הוא תרחיש של עלייה במחיר; שורט הוא תרחיש של ירידה.'],
  ['MA20 / MA150','ממוצע של המחיר לאורך 20 או 150 נרות; הוא עוזר להבין את כיוון המגמה.'],
  ['ATR','מדד לטווח התנועה הממוצע במחיר; הוא עוזר להעריך תנודתיות.'],
  ['RSI / ADX','RSI מתאר עוצמת תנועה יחסית; ADX מתאר את חוזק המגמה, בלי לקבוע את כיוונה.'],
  ['EOD','נתוני סוף יום מסחר שהסתיים, ולא מחיר חי.'],
  ['Stop','מחיר מתוכנן ליציאה אם התרחיש נכשל. המחיר שבו העסקה תבוצע בפועל עלול להיות שונה.']
 ]){const key=document.createElement('dt'),value=document.createElement('dd');key.textContent=term;key.translate=false;value.textContent=explanation;list.append(key,value);}
 glossary.append(glossaryTitle,list);const practice=document.createElement('a');practice.href='/?tab=risk';practice.textContent='פתח דוגמה במחשבון הסיכון';
 guide.append(summary,intro,steps,glossary,practice);main.prepend(guide);
 const stopHelp=document.getElementById('stopHelp'),stopInput=document.getElementById('stop');
 if(stopHelp&&stopInput){const definition=document.createElement('small');definition.id='stopDefinition';definition.textContent='מחיר מתוכנן ליציאה אם התרחיש נכשל. המחיר שבו העסקה תבוצע בפועל עלול להיות שונה.';stopHelp.after(definition);stopInput.setAttribute('aria-describedby',[(stopInput.getAttribute('aria-describedby')||''),'stopDefinition'].filter(Boolean).join(' '));}
}

const overview=document.getElementById('overview'),charts=document.getElementById('charts');
if(overview&&charts){
 const start=document.createElement('section'),title=document.createElement('h2'),intro=document.createElement('p'),actions=document.createElement('div');
 start.id='beginnerStart';start.className='beginner-start';start.translate=false;actions.className='beginner-start-actions';
 const chartHelp=document.createElement('details'),summary=document.createElement('summary'),paragraphs=Array.from({length:4},()=>document.createElement('p'));
 chartHelp.id='beginnerChartHelp';chartHelp.className='beginner-chart-help';chartHelp.translate=false;chartHelp.tabIndex=-1;chartHelp.append(summary,...paragraphs);charts.prepend(chartHelp);
 const go=tab=>document.querySelector('[data-tab="'+tab+'"]')?.click();
 const buttons=Array.from({length:3},()=>{const button=document.createElement('button');button.type='button';actions.append(button);return button});
 buttons[0].onclick=()=>document.querySelector('.asset-search-trigger')?.click();
 buttons[1].onclick=()=>{go('charts');chartHelp.open=true;chartHelp.focus();chartHelp.scrollIntoView({block:'start'})};
 buttons[2].onclick=()=>{go('risk');document.getElementById('account')?.focus()};
 start.append(title,intro,actions);const hero=overview.querySelector('.nv-hero');if(hero)hero.after(start);else overview.prepend(start);
 function paint(){const language=document.documentElement.lang||'he';title.textContent=helpCopy('startTitle',language);intro.textContent=helpCopy('startIntro',language);['searchAction','chartAction','riskAction'].forEach((key,i)=>buttons[i].textContent=helpCopy(key,language));summary.textContent=helpCopy('chartTitle',language);['axes','candles','indicators','coverage'].forEach((key,i)=>paragraphs[i].textContent=helpCopy(key,language))}
 window.addEventListener('asaf:language',paint);paint();
}
