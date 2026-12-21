import {ownerCreditCopy} from './owner-credit-copy.mjs';
import {subscriptionCopy} from './subscription-copy.mjs';
import {PLANS,consentFor,CHECKOUT_PRICE_VERSION,usdPriceText} from './server/plans.mjs';
const $=id=>document.getElementById(id),t=text=>window.asafTranslate?.(text)||text;
let state=null,busy=false,retryAction;
const show=(id,visible)=>{$(id).hidden=!visible;};
const date=value=>new Intl.DateTimeFormat(document.documentElement.lang||'he',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
async function request(action){
 const r=await fetch('/.netlify/functions/billing',{method:action?'POST':'GET',cache:'no-store',headers:action?{'Content-Type':'application/json'}:{},...(action?{body:JSON.stringify({action,...(action==='subscribe'?{promoCode:$('billingPromoCode')?.value?.trim()||'',planId:$('billingPlan').value,consent:window.asafBillingPromotion?.consent||consentFor($('billingPlan').value)}:{})})}:{}),signal:AbortSignal.timeout(45000)});
 const data=await r.json();if(!r.ok){const error=Error(data.error||t('לא ניתן לבדוק את המנוי כרגע. נסה שוב.'));error.status=r.status;throw error;}return data;
}
const copy=(key,values)=>subscriptionCopy(document.documentElement.lang,key,values);
let cardHost,cardPending=false;
function cardAvailable(){
 return !busy && !cardPending && !$('billingCheckout').hidden && !$('billingSubscribe').disabled && $('billingConsent').checked;
}
function updateCard(){
 if(cardHost){cardHost.hidden=!cardPending&&!cardAvailable();return;}
 if(!cardAvailable()||!state.paypalClientId)return;
 cardHost=document.createElement('div');
 $('billingSubscribe').before(cardHost);
 const sdk=document.createElement('script');
 sdk.src='https://www.paypal.com/sdk/js?'+new URLSearchParams({'client-id':state.paypalClientId,intent:'subscription',vault:'true',currency:'USD',components:'buttons'});
 function finish(){
  cardPending=false;
  for(const id of ['billingPlan','billingConsent','billingPromoCode'])if($(id))$(id).disabled=false;
  render();
 }
 function failed(){
  finish();
  cardHost.replaceChildren();
  $('billingMessage').textContent=t('תשלום בכרטיס אינו זמין כרגע. אם כבר אישרת תשלום, יש לבדוק את מצב המנוי לפני ניסיון נוסף.');
  show('billingSync',true);
 }
 sdk.onload=async()=>{
  try{
   const pp=window.paypal;
   if(!pp?.FUNDING?.CARD)return;
   const card=pp.Buttons({
    fundingSource:pp.FUNDING.CARD,
    createSubscription:async()=>{
     if(!cardAvailable())throw Error('Checkout unavailable');
     cardPending=true;
     for(const id of ['billingSubscribe','billingPlan','billingConsent','billingPromoCode'])if($(id))$(id).disabled=true;
     const result=await request('subscribe');
     if(!/^I-[A-Z0-9]+$/.test(result.subscriptionId||''))throw Error('Missing subscription');
     return result.subscriptionId;
    },
    onApprove:()=>{finish();return perform('sync');},
    onCancel:()=>{finish();return perform();},
    onError:failed
   });
   if(card.isEligible())await card.render(cardHost);
  }catch{cardHost.replaceChildren();}
 };
 document.head.append(sdk);
}
function renderPlan(){
 if(state?.ownerUnlimited){$('planTitle').textContent='ASAF Pro';$('billingPlanDetails').textContent=ownerCreditCopy(document.documentElement.lang,'unlimited');document.querySelector('.subscription-price').hidden=true;$('billingCredits').textContent=ownerCreditCopy(document.documentElement.lang,'unlimited');return;}
 const existing=state?.status==='paid'||state?.priorCheckoutUnresolved===true;
 const verifiedPlan=existing&&(state.subscriptionPlanId||state.credits?.planId);
 if(verifiedPlan&&Object.hasOwn(PLANS,verifiedPlan))$('billingPlan').value=verifiedPlan;
 const plan=PLANS[$('billingPlan').value]||PLANS.starter;
 const effectivePrice=existing?state.subscriptionMonthlyPrice:window.asafBillingPromotion?.planId===plan.id?window.asafBillingPromotion.monthlyPrice:plan.price;
 const amount=effectivePrice==null?'':usdPriceText(effectivePrice);
 const values={price:amount,credits:plan.weeklyCredits.toLocaleString(document.documentElement.lang||'he'),bonus:plan.bonusPercent};
 $('planTitle').textContent='ASAF Pro · '+plan.id[0].toUpperCase()+plan.id.slice(1);
 $('billingPlanDetails').textContent=amount&&(!existing||verifiedPlan)?copy('summary',values):'';
 document.querySelector('.subscription-price bdi').textContent=amount?'$'+amount:'';
 document.querySelector('.subscription-price').hidden=!amount;
 $('billingConsentText').textContent=copy('consent',values);
 $('billingSubscribe').textContent=copy('checkout',values);
 const promo=!existing&&window.asafBillingPromotion?.planId===plan.id?window.asafBillingPromotion:null;
 if(promo?.duration==='first_month'){
  const terms=document.documentElement.lang.startsWith('he')?`$${amount} בחודש הראשון בלבד, ואז $${usdPriceText(promo.regularPrice)} לחודש עד ביטול המנוי.`:`$${amount} for the first month only, then $${usdPriceText(promo.regularPrice)}/month until cancellation.`;
  $('billingPlanDetails').textContent=terms;$('billingConsentText').textContent=(document.documentElement.lang.startsWith('he')?'אני מאשר/ת חיוב מתחדש: ':'I agree to recurring billing: ')+terms;
 }
 const baseBalance=state?.credits?.baseRemaining??state?.credits?.remaining,baseLimit=state?.credits?.baseLimit??state?.credits?.limit;
 $('billingCredits').textContent=state?.ownerUnlimited?ownerCreditCopy(document.documentElement.lang,'unlimited'):state?.credits?.planId==='gift'?'':state?.credits?copy(state.credits.planId==='trial'?'trialBalance':'balance',{remaining:baseBalance,limit:baseLimit,date:date(state.credits.resetsAt)}):'';
 if(state?.credits?.bonusRemaining>0)$('billingCredits').textContent=state.credits.planId==='gift'?ownerCreditCopy(document.documentElement.lang,'giftChat',state.credits.bonusRemaining):$('billingCredits').textContent+' · '+ownerCreditCopy(document.documentElement.lang,'balance',state.credits.bonusRemaining);
}
function render(){
 renderPlan();
 if(!state)return;
 const ready=state.ready===true,checkoutReady=ready&&state.pricingVersion===2&&state.checkoutPriceVersion===CHECKOUT_PRICE_VERSION&&state.checkoutAllowed===true&&!state.priorCheckoutUnresolved,auth=state.authenticated===true;
 $('billingStatus').textContent=t(state.ownerUnlimited?ownerCreditCopy(document.documentElement.lang,'unlimited'):!ready?'ההרשמה למנוי תיפתח בקרוב. החיוב עדיין אינו פעיל.':!auth?'התחבר לחשבון כדי לקבל 7 ימים בחינם.':state.status==='owner'?ownerCreditCopy(document.documentElement.lang,'unlimited'):state.status==='trial'?'תקופת הניסיון שלך פעילה.':state.status==='paid'?'המנוי שלך פעיל.':state.status==='expired'?'תקופת הניסיון הסתיימה.':'7 ימי ניסיון בחינם מחכים לך.');
 if(ready&&auth&&!state.access&&state.subscriptionStatus==='APPROVAL_PENDING')$('billingStatus').textContent=t('ממתינים לאישור המנוי ב־PayPal.');
 if(ready&&auth&&!state.access&&['ACTIVE','APPROVED'].includes(state.subscriptionStatus))$('billingStatus').textContent=t('המנוי אושר, אך עדיין אין אישור לתשלום. לחץ על בדיקת תשלום.');
 if(ready&&auth&&!state.access&&state.subscriptionStatus==='SUSPENDED')$('billingStatus').textContent=t('המנוי הושהה. בדוק את אמצעי התשלום בחשבון PayPal.');
 $('billingDate').textContent=state.status==='trial'?t('סיום הניסיון:')+' '+date(state.trialEndsAt):state.status==='paid'?t('גישה עד:')+' '+date(state.paidUntil):'';
 if(state.subscriptionStatus==='CANCELLED')$('billingDate').textContent+=' '+t('החידוש החודשי בוטל.');
 show('billingSandbox',state.sandbox===true);show('billingLogin',ready&&!auth);show('billingTrial',ready&&auth&&state.status==='not_started');show('billingContinue',auth&&state.access&&(ready||state.ownerUnlimited===true));
 show('billingCheckout',checkoutReady&&auth&&!['paid','owner'].includes(state.status)&&!state.canCancel);show('billingCancel',ready&&auth&&state.canCancel);show('billingSync',ready&&auth&&!!state.subscriptionStatus);
 const availability=state.paymentPilot&&checkoutReady
  ?'בדיקת מנהל: זהו חיוב אמיתי ומתחדש. הצ׳אט בתשלום והחיפוש עדיין בהכנה. ניתן לבטל את החידוש לאחר הבדיקה.'
  :ready&&!checkoutReady&&!['paid','owner'].includes(state.status)
   ?'המסלולים החדשים בהכנה. רכישה תיפתח לאחר בדיקת התשלום ומכסות השימוש.'
   :'';
 $('billingAvailability').textContent=availability?t(availability):'';
 show('billingAvailability',!!availability);
 $('billingSubscribe').disabled=busy||cardPending||!checkoutReady||!$('billingConsent').checked;
 updateCard();
}
async function perform(action){
 if(busy||cardPending)return;busy=true;retryAction=action==='sync'?'sync':undefined;$('billingMessage').textContent=t('בודק את מצב החשבון…');show('billingRetry',false);
 for(const id of ['billingTrial','billingSubscribe','billingSync','billingCancel'])$(id).disabled=true;
 try{
  const data=await request(action);
  if(data.approvalUrl){const u=new URL(data.approvalUrl);if(u.protocol!=='https:'||!['www.paypal.com','www.sandbox.paypal.com'].includes(u.hostname))throw Error('Invalid payment destination');location.assign(u.href);return;}
  state=data;render();$('billingMessage').textContent=action==='cancel'?t('החידוש החודשי בוטל.'):action==='sync'&&!state.access?t('טרם התקבל אישור תשלום. אפשר לבדוק שוב.'):'';
 }catch(e){
  if(e.status===401){state={...state,authenticated:false,access:false,status:'not_started',subscriptionStatus:null,canCancel:false,trialEndsAt:null,paidUntil:null,credits:null,subscriptionMonthlyPrice:null,subscriptionPlanId:null,priorCheckoutUnresolved:false};retryAction=undefined;}
  $('billingMessage').textContent=e.status?t(e.message):copy('error');show('billingRetry',true);
 }
 finally{busy=false;for(const id of ['billingTrial','billingSync','billingCancel'])$(id).disabled=false;render();}
}
const params=new URLSearchParams(location.search),returned=params.get('paypal')==='return';
if(Object.hasOwn(PLANS,params.get('plan')))$('billingPlan').value=params.get('plan');
if(params.get('returnTo')==='scanner')$('billingContinue').href='/?tab=scanner';
// A plan choice stays on this page and reveals the actual account/checkout
// controls. Reloading the price list used to lose the customer's place.
for(const link of document.querySelectorAll('.plan-grid a.subscription-primary'))link.onclick=event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button>0)return;
 const plan=new URL(link.href,location.href).searchParams.get('plan');
 if(!Object.hasOwn(PLANS,plan))return;
 event.preventDefault();if(busy)return;
 $('billingPlan').value=plan;$('billingPlan').dispatchEvent(new Event('change'));
 $('billingAccount').scrollIntoView({block:'start'});$('billingAccount').focus({preventScroll:true});
};
// PayPal callback parameters are never proof of payment. The server looks up
// only the authenticated account's own saved subscription.
if(params.has('testPayment')||params.has('paypal')||params.has('subscription_id')||params.has('ba_token')||params.has('token'))history.replaceState(null,'','/subscription.html');
$('billingPlan').onchange=()=>{$('billingConsent').checked=false;render();};
$('billingTrial').onclick=()=>perform('start-trial');$('billingSubscribe').onclick=()=>{if(!$('billingSubscribe').disabled&&$('billingConsent').checked)perform('subscribe');};$('billingConsent').onchange=render;
$('billingSync').onclick=()=>perform('sync');$('billingRetry').onclick=()=>perform(retryAction);
$('billingCancel').onclick=()=>{if(window.confirm(t('לבטל את החידוש החודשי? הגישה ששולמה תישאר עד סוף התקופה.')))perform('cancel');};
for(const id of ['billingPlanDetails','billingConsentText','billingSubscribe','billingCredits'])$(id).setAttribute('translate','no');
window.addEventListener('asaf:language',render);
window.addEventListener('asaf:promotion',render);
renderPlan();
await perform();if(returned&&state?.authenticated&&state?.ready)await perform('sync');
