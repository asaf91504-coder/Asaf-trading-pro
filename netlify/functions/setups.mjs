import {privateSetupOutcomes,recordPrivateSetupOutcome,editableOutcomes} from '../../server/setup-outcomes.mjs';
import {withinSetupWeek} from '../../setup-lifetime.mjs';
import {currentUser,cookieToken,digest} from '../../server/auth-core.mjs';
import {subscriptionGuard} from '../../server/billing.mjs';
import {command,storageKey} from '../../server/storage.mjs';
import {MarketError,privateMarketTrial,marketAccessAllowed} from '../../server/market-feed.mjs';
import {canReviewSetups,setupReviewContext,visibleSetups,decideSetup,saveSetupDraft,archivedScannerSetups,readSetupReviewBook,setupMutationActor} from '../../server/setup-review.mjs';
import {sharedScannerKey} from '../../server/shared-scanner.mjs';
import {canAuthorSetup,manualSetupBook,manualSetupView,writeManualSetup} from '../../server/manual-setups.mjs';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export function createSetupsHandler({env=process.env,run=command,now=()=>Date.now()}={}){return async request=>{
 try{
  if(!['GET','POST'].includes(request.method))return reply({error:'Method not allowed'},405);
  const user=await currentUser(request,{env,run,includeRecords:true});if(!user)return reply({error:'יש להתחבר לחשבון באתר כדי לצפות בסטאפים.'},401);
  user.sessionKey=storageKey('auth:session:'+digest(cookieToken(request)),env);
  const blocked=await subscriptionGuard(user,{env,run,now:now()});if(blocked)return blocked;
  if(request.method==='POST'){
   if(!canReviewSetups(user,env))return reply({error:'נדרשת הרשאת אישור של אסף.'},403);
   if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origin mismatch'},403);
   if(!(request.headers.get('content-type')||'').includes('application/json'))return reply({error:'JSON only'},415);
   const raw=await request.text();if(Buffer.byteLength(raw,'utf8')>4096)return reply({error:'Request too large'},413);
   let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
   if(body?.action==='set-archive-outcome'){
    if(!canAuthorSetup(user,env))return reply({error:'נדרשת הרשאת בעלים.'},403);
    if(Object.keys(body).length!==3||!editableOutcomes.includes(body.status)||typeof body.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id))return reply({error:'בחירה לא תקינה.'},400);
    const when=now(),manual=manualSetupView(await manualSetupBook({env,run}),true,when);
    const archive=manual.manualArchive;
    if(!archive.some(item=>item.id===body.id)&&marketAccessAllowed(user.id,env,when)){
     const {book}=await readSetupReviewBook({key:sharedScannerKey(env),env,run});
     archive.push(...archivedScannerSetups(book,when));
    }
    if(!archive.some(item=>item.id===body.id))return reply({error:'הסטאפ לא נמצא בארכיון.'},404);
    const saved=await recordPrivateSetupOutcome(body,{user,env,run,actor:setupMutationActor(user,env)});
    return saved?reply({saved:true}):reply({error:'יש להתחבר מחדש לפני שינוי התוצאה.'},401);
   }
   if(['create-manual-draft','edit-manual-draft','decide-manual'].includes(body?.action))return reply(await writeManualSetup(body,{user,env,run,now:now()}));
   const context=await setupReviewContext({env,run,now:now(),memberId:user.id});
   if(typeof body?.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id))return reply({error:'בחירה לא תקינה.'},400);
   const options={id:body.id,revision:body.revision,user,env,run,now:now()};
   if(body.action==='save-draft'){
    if(Object.hasOwn(body,'decision'))return reply({error:'שמירת טיוטה ואישור לפרסום הן פעולות נפרדות.'},400);
    return reply(await saveSetupDraft(context,{...options,edits:body.edits}));
   }
   if(body.action!==undefined||Object.hasOwn(body,'edits'))return reply({error:'בחירה לא תקינה.'},400);
   return reply(await decideSetup(context,{...options,decision:body.decision}));
  }
  const when=now(),owner=canAuthorSetup(user,env),reviewer=canReviewSetups(user,env);
  let context,scanner;
  try{
   context=await setupReviewContext({env,run,now:when,memberId:user.id,includeCandidates:reviewer});
   scanner=visibleSetups(context,reviewer,when);
  }catch(e){
   if(!(e instanceof MarketError)||![403,409,503].includes(e.status)||!owner&&privateMarketTrial(env))throw e;
   // Existing approvals must not disappear when the current scan is unavailable.
   if(marketAccessAllowed(user.id,env,when)){
    const {book}=await readSetupReviewBook({key:sharedScannerKey(env),env,run,persist:owner});
    context={book,scan:{stale:true,partial:true,queueUnavailable:true},candidates:[]};
    scanner=visibleSetups(context,reviewer,when);
   }else scanner={reviewer,published:[],...(reviewer?{queue:[]}:{}),stale:true,partial:true};
   const manual=manualSetupView(await manualSetupBook({env,run}),owner,when);
   if(!owner&&!manual.published.length&&!scanner.published.length)throw e;
   return await respond(manual);
  }
  return await respond(manualSetupView(await manualSetupBook({env,run}),owner,when));
  async function respond(manual){
   const body={...scanner,published:[...manual.published,...scanner.published]};
   if(owner){
    const history=[...manual.manualArchive,...archivedScannerSetups(context?.book||{},when)].sort((a,b)=>b.approvedAt.localeCompare(a.approvedAt));
    Object.assign(body,{canAuthor:true,manualQueue:manual.manualQueue,archive:await privateSetupOutcomes(history,{user,env,run,now:when})});
   }
   // A slow queue/history read may cross an approval's expiry. Recheck at the
   // response boundary and provide a clock for tabs that remain open.
   body.serverNow=now();
   body.published=body.published.filter(item=>withinSetupWeek(item.approvedAt,body.serverNow));
   return reply(body);
  }
 }catch(e){return reply({error:e instanceof MarketError?e.message:'הסטאפים אינם זמינים כרגע. נסה שוב מאוחר יותר.'},e instanceof MarketError?e.status:503)}
}}
export default request=>createSetupsHandler()(request);
