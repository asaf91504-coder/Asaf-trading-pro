const host=document.getElementById('creditUsage');let maximum=null;
function render(){
 const he=document.documentElement.lang.startsWith('he');host.replaceChildren();host.dir=he?'rtl':'ltr';host.translate=false;
 const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node};
 host.append(el('h2',he?'מה אפשר לעשות עם הקרדיטים?':'What do credits cover?'));
 host.append(el('p',he?'המחיר הוא חודשי; מכסת הקרדיטים מתחדשת בכל 7 ימים ואינה נצברת. העלות לבקשת AI מוצגת לפני השליחה.':'Billing is monthly. The credit allowance renews every 7 days without rollover. The AI request cost is shown before sending.'));
 if(maximum){
  const table=el('table','');table.className='credit-usage-table';
  for(const [a,b] of [[he?'בקשת AI בחיבור הנוכחי':'AI request on the current connection',(he?'עד ':'Up to ')+maximum+(he?' קרדיטים':' credits')],[he?'דוגמה למכסה של 150 קרדיטים':'Example: a 150-credit allowance',Math.floor(150/maximum)+(he?' בקשות בעלות המרבית':' requests at the maximum cost')]]){const row=el('tr',''),label=el('th',a),value=el('td',b);label.scope='row';row.append(label,value);table.append(row)}
  host.append(table,el('p',he?'זו דוגמה לפי התקרה הנוכחית, לא הבטחת כמות שאלות. יתרת הקרדיטים והחיוב בפועל מוצגים בחשבון ובשליחה.':'This is an example using the current cap, not a guaranteed question count. Your account and request show the actual balance and charge.'));
 }
 host.append(el('p',he?'סריקה: 2 קרדיטים להפעלה, כולל כל קבוצות המניות. ניתוח גרף או פתיחת גרף מסומן: קרדיט אחד. פתיחת גרף רגיל, שינוי טווח ואינדיקטורים אינם מחויבים. חשבון הבעלים ללא הגבלה.':'Scanner: 2 credits per run, including all batches. Chart analysis or opening an annotated chart: 1 credit. Plain charts, timeframes and indicators are free. The owner account is unlimited.'));
 host.append(el('p',he?'חיפוש אינטרנט תלוי בסוג הבקשה, בחשבון ובזמינות השירות. הגרפים והסורק משתמשים בנרות יומיים שהסתיימו; תמונת סוף יום אינה מחיר חי.':'Web search depends on request type, account and service availability. Charts and the scanner use completed daily candles; an end-of-day image is not a live quote.'));
}
window.addEventListener('asaf:language',render);render();
fetch('/.netlify/functions/health',{cache:'no-store',signal:AbortSignal.timeout(8000)}).then(async response=>{if(!response.ok)return;const data=await response.json();if(Number.isSafeInteger(data.chatCreditMaximum)&&data.chatCreditMaximum>0&&data.chatCreditMaximum<=10){maximum=data.chatCreditMaximum;render()}}).catch(()=>{});
