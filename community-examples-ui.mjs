import {communityExamples} from './community-examples.mjs';
const root=document.getElementById('community'),section=document.createElement('section');
section.className='community-examples';section.setAttribute('aria-labelledby','communityExamplesTitle');root.append(section);
let context=null;
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el};
function render(){
 const he=document.documentElement.lang.startsWith('he'),data=communityExamples(context,document.documentElement.lang);
 section.replaceChildren();section.dir=he?'rtl':'ltr';section.translate=false;
 const title=node('h3',he?'שיחות לדוגמה — לומדים לחקור יחד':'Example conversations — research together');title.id='communityExamplesTitle';
 section.append(title,node('p',he?'עשר דמויות מומצאות לצורכי לימוד בלבד. אלה אינן הודעות של לקוחות ואינן נספרות בפיד הקהילה.':'Ten fictional participants for learning only. These are not customer posts and are not included in community counts.','community-example-notice'));
 const source=data.source;
 section.append(node('p',source?(he?'הקשר מהגרף שטענת: ':'Context from your loaded chart: ')+source.symbol+' · '+source.interval+' · '+source.date+' · '+source.provider:(he?'טען גרף כדי לקשר את הדוגמה לסימול ולתאריך נר שהתקבלו מהשרת. בדוגמאות אין מחירים או נתוני שוק מומצאים.':'Load a chart to attach its actual symbol and candle date. These examples do not invent market prices or data.'),'community-example-source'));
 const threads=node('div',null,'community-example-threads');
 for(const thread of data.threads){
  const card=node('article',null,'community-example-thread');card.append(node('h4',thread.topic));
  for(const message of thread.messages){const entry=node('div',null,'community-example-message');entry.append(node('strong',message.author+' · '+(he?'דמות לדוגמה':'fictional example')),node('p',message.text));card.append(entry)}
  threads.append(card);
 }
 section.append(threads);
 const actions=node('div',null,'row');
 for(const [tab,label] of [['charts',he?'פתח גרף למחקר':'Open research chart'],['risk',he?'חשב סיכון':'Calculate risk']]){const button=node('button',label);button.type='button';button.onclick=()=>document.querySelector('[data-tab="'+tab+'"]').click();actions.append(button)}
 section.append(actions);
}
window.addEventListener('asaf:provider-image-ready',event=>{context={...event.detail,presentation:'server-raster'};render()});
window.addEventListener('asaf:dataset-cleared',()=>{context=null;render()});
window.addEventListener('asaf:logout',()=>{context=null;render()});
window.addEventListener('asaf:language',render);render();
