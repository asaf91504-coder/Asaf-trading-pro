import test from 'node:test';
import assert from 'node:assert/strict';
import {setupOutcome} from '../server/setup-outcomes.mjs';
import {archivedScannerSetups,visibleSetups,REVIEW_COMMIT} from '../server/setup-review.mjs';
import {SETUP_WEEK_MS,withinSetupWeek} from '../setup-lifetime.mjs';
const at='2026-12-01T19:00:00Z',now=Date.parse('2026-12-10T20:00Z');
const item={id:'a'.repeat(64),approvedAt:at,scanAt:'2026-12-01T10:00:00Z',symbol:'AAPL',scenario:{side:'long',entry:100,stop:95,target:110}};
const bar=(day,low,high)=>({date:'2026-12-'+day,low,high});
const snap=(...bars)=>({source:'Twelve Data',interval:'1day',barPolicy:'previous-daily-sessions',latestBarMayBePartial:false,priceAdjustment:'splits',extendedHours:false,bars:[bar('01',70,120),...bars]});
test('outcomes require a later session entry followed by a verifiable target or stop',()=>{
 assert.deepEqual(setupOutcome(item,snap(bar('02',99,103),bar('03',101,113)),now),{status:'success',reason:'target',asOf:'2026-12-03'});
 assert.equal(setupOutcome(item,snap(bar('02',99,103),bar('03',93,105)),now).status,'failed');
 assert.equal(setupOutcome(item,snap(bar('02',102,113)),now).reason,'waiting');
 const short={...item,scenario:{side:'short',entry:100,stop:105,target:90}};
 assert.equal(setupOutcome(short,snap(bar('02',97,103),bar('03',88,104)),now).status,'success');
 assert.equal(setupOutcome(short,snap(bar('02',97,103),bar('03',92,107)),now).status,'failed');
});
test('same-day ambiguous, partial, missing and pre-approval data do not claim an outcome',()=>{
 assert.equal(setupOutcome(item,snap(bar('02',99,112)),now).reason,'ambiguous');
 assert.equal(setupOutcome(item,snap(bar('02',99,103),bar('03',93,113)),now).reason,'ambiguous');
 assert.equal(setupOutcome(item,{...snap(bar('02',99,103),bar('03',93,105)),volumeConflictDates:['2026-12-03']},now).reason,'unverified');
 assert.equal(setupOutcome(item,{...snap(bar('02',99,103)),latestBarMayBePartial:true},now).reason,'unverified');
 assert.equal(setupOutcome(item,snap(bar('02',99,103),bar('10',95,115)),now).reason,'active');
 assert.equal(setupOutcome(item,snap(bar('02',99,103),bar('04',101,113)),now).reason,'unverified');
 assert.equal(setupOutcome(item,snap(),now).reason,'unverified');
 assert.equal(setupOutcome(item,null,now).status,'open');
});
test('public scanner cards expire precisely at seven days from approval and only archived projection retains them',()=>{
 const start=Date.parse(at),boundary=start+SETUP_WEEK_MS,book={one:{at,status:'approved',item}},context={book,scan:{},candidates:[]};
 assert.equal(withinSetupWeek(at,start-1),false);
 assert.equal(visibleSetups(context,false,boundary-1).published.length,1);
 assert.equal(visibleSetups(context,false,boundary).published.length,0);
 assert.equal(archivedScannerSetups(book,boundary-1).length,0);
 assert.equal(archivedScannerSetups(book,boundary)[0].id,item.id);
 assert.equal(visibleSetups(context,false,boundary).archive,undefined);
 assert.doesNotMatch(REVIEW_COMMIT,/'EX'/);
});
