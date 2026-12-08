import {clarityCopy} from './novice-clarity-copy.mjs';
import {flowCopy} from './novice-flow-copy.mjs';
const language=()=>document.documentElement.lang||'he',paint=[];
const node=(tag,className)=>{const item=document.createElement(tag);if(className)item.className=className;return item};
const scanner=document.getElementById('scanner');
if(scanner){
 const direction=document.getElementById('scanScenarioSide');
 if(direction){const help=node('small','novice-term-help');help.id='scanDirectionHelp';help.translate=false;direction.closest('label').append(help);direction.setAttribute('aria-describedby',[direction.getAttribute('aria-describedby'),help.id].filter(Boolean).join(' '));paint.push(()=>{help.textContent=flowCopy('directionHelp',language());for(const option of direction.options){option.translate=false;option.textContent=flowCopy(option.value,language())}})}
 const groups=[[['scanMinATR'],'atr'],[['scanBreakout20'],'breakout'],[['scanRSIEnabled','scanMinRSI','scanMaxRSI'],'rsi'],[['scanMACDSignal'],'macdSignal'],[['scanMACDPositive'],'macdPositive'],[['scanStochastic'],'stochastic'],[['scanOBVRising'],'obv'],[['scanADXEnabled','scanMinADX'],'adx'],[['scanDIDirection'],'dmi'],[['scanSupertrend'],'supertrend'],[['scanPattern'],'pattern'],[['scanPatternCrossed'],'crossed'],[['scanMinMeasuredMove'],'measured'],[['scanMinScenarioRR'],'rr']];
 for(const [ids,key] of groups){const fields=ids.map(id=>document.getElementById(id)).filter(Boolean);if(!fields.length)continue;const note=node('small','novice-term-help');note.id=ids[0]+'TermHelp';note.translate=false;fields[0].closest('label').append(note);for(const field of fields)field.setAttribute('aria-describedby',[field.getAttribute('aria-describedby'),note.id].filter(Boolean).join(' '));paint.push(()=>note.textContent=clarityCopy(key,language()));}
 const advanced=scanner.querySelector('.scanner-advanced');if(advanced){const intro=node('p','novice-term-intro');intro.translate=false;advanced.querySelector('summary').after(intro);paint.push(()=>intro.textContent=clarityCopy('optional',language()))}
}
const form=document.getElementById('chatForm');
if(form){
 const privacy=node('div','chat-privacy-notice'),title=node('strong'),body=node('p'),link=node('a');privacy.id='chatPrivacyNotice';privacy.translate=false;link.href='/data-privacy.html';privacy.append(title,body,link);form.prepend(privacy);
 const input=document.getElementById('chatInput');input?.setAttribute('aria-describedby',[input.getAttribute('aria-describedby'),'chatPrivacyNotice'].filter(Boolean).join(' '));
 paint.push(()=>{title.textContent=clarityCopy('privacyTitle',language());body.textContent=clarityCopy('privacyBody',language());link.textContent=clarityCopy('privacyLink',language())});
}
const published=document.getElementById('publishedTitle');
for(const [id,key] of [['setupScheduleIntro','cycleIntro'],['setupScheduleBadge','cycleBadge']]){const target=document.getElementById(id);if(target){target.translate=false;paint.push(()=>target.textContent=flowCopy(key,language()))}}
if(published){const guide=node('details','setup-reading-guide'),summary=node('summary'),body=node('p');guide.id='setupReadingGuide';guide.translate=false;guide.append(summary,body);published.closest('section').prepend(guide);paint.push(()=>{summary.textContent=clarityCopy('setupGuideTitle',language());body.textContent=clarityCopy('setupGuideBody',language())})}
function render(){for(const update of paint)update()}
window.addEventListener('asaf:language',render);render();
