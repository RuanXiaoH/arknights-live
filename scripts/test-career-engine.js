// Run after npm run build. Tests never write into records/.
const assert=require('node:assert/strict');
const {normalizeStudioPrefs,studioDefaults}=require('../dist/main/studio-prefs');
const {FinanceLedger}=require('../dist/engine/finance');
const {readRecord}=require('../dist/engine/record');
const {buildMatchReview,briefFromReview}=require('../dist/engine/review');
const {loadChessData}=require('../dist/engine/chess');
const {DamageTracker,withoutUnattributed}=require('../dist/engine/combat');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'), chess=loadChessData(root);
assert.deepEqual(normalizeStudioPrefs({scale:0,close:'bad',start:'bad',autoStart:'x'}),studioDefaults);
assert.equal(normalizeStudioPrefs({autoStart:true}).autoStart,true);
assert.equal(studioDefaults.sklandAutoSync,false);
assert.equal(normalizeStudioPrefs({sklandAutoSync:'x'}).sklandAutoSync,false);
assert.equal(normalizeStudioPrefs({sklandAutoSync:true}).sklandAutoSync,true);
function income(n,opening,strategy,prev){
 const ledger=new FinanceLedger(chess,1);
 function add(i,opening,closing){
  ledger.rows.set(i,{pending:[],value:{opening,closing,unknown:0,expenses:[opening-closing,0,0,0],income:[0,0,0,0,0,0]}});
 }
 if(prev!=null)add(n-1,prev,prev);
 add(n,opening,0);
 const r={round:n};ledger.finish([r],strategy);return r.finance;
}
assert.equal(income(3,15,'老鲤').income[0],15);
assert.equal(income(2,7,'得闲饮茶').income[0],0);
assert.equal(income(4,10,'坎诺特',3).income[0],7);
assert.equal(income(4,10,'坎诺特').incomeKnown,false);
assert.equal(income(4,0,'复奏').complete,true);
assert.equal(income(15,13,'复奏').income[5],2);
console.log('PASS prefs, deferred and carried funds, known zero, missing carry and R15 remainder');
{
 // 没有攻击者的伤害（来源 0）不进复盘统计；装置等其他来源保留，原始记录不变。
 const tracker=new DamageTracker(chess);
 const hit=(...params)=>({op:3,params});
 tracker.ensure(14,0,true);
 tracker.apply(14,{sender:1,seq:0,actions:[hit(1000,5,1,1),hit(70,-1,0,1),hit(70,-1,0,1),hit(30,-1,2,1),hit(9,-1,0,-1)]},false,1);
 const raw=tracker.rounds[0],clean=withoutUnattributed(raw);
 const seat1=r=>r.players.find(p=>p.seat===1).damage;
 assert.deepEqual([seat1(raw),seat1(clean)],[1170,1030]);
 assert.deepEqual(clean.operators.map(o=>o.damage),[1000,30]);
 assert.equal(raw.operators.length,4);
 const as=(source,damage)=>seat1(withoutUnattributed({...raw,players:[{seat:1,source,damage}]}));
 assert.equal(as('settlement',1170),1030);
 assert.equal(as('settlement',1030),1030,'本就不含时不重复扣');
 assert.equal(as('milestone',5000),5000);
 assert.equal(as('pending',null),null);
 assert.equal(withoutUnattributed(clean),clean);
 console.log('PASS attackerless damage stays out of review totals');
}
const dir=path.join(root,'records');
const sample=fs.existsSync(dir) && fs.readdirSync(dir).find(n=>n.startsWith('2026-12-20_03-02-20_')&&n.endsWith('.jsonl'));
if(sample){
 const record=readRecord(path.join(dir,sample)),review=buildMatchReview(record,chess);
 const summary=briefFromReview(review);
 assert.equal(review.rounds.length,15);
 assert(review.rounds.every(r=>r.finance.complete && r.finance.difference===0));
 assert.deepEqual([summary.spent,summary.refresh,summary.soloLeaks],[416,136,7]);
 assert.deepEqual([summary.boss14,summary.boss15],[1587443,6401153]);
 assert(review.damage.every(d=>!d.operators.some(o=>o.unattributed)));
 const pool=review.finalState.banPool;
 for(const b of pool.bonds){
  const names=review.banMembers[b.id].map(u=>u.name);
  assert.equal(names.length,b.total);assert(b.survivors.every(u=>names.includes(u.name)));
 }
 const r8=review.rounds.find(r=>r.round===8);
 assert.deepEqual(r8.finance.expenses,[9,0,1,8]);
 assert.deepEqual([r8.finance.paid,r8.finance.free,r8.summary.settledHp],[1,1,11]);
 const first=record.frames.findIndex(f=>f.msg===354);
 const duplicate=record.frames.slice();duplicate.splice(first,0,record.frames[first]);
 assert.equal(briefFromReview(buildMatchReview({...record,frames:duplicate},chess)).spent,416);
 const missing=record.frames.filter((_,i)=>i!==first);
 assert.equal(briefFromReview(buildMatchReview({...record,frames:missing},chess)).spent,null);
 const interrupted=buildMatchReview({...record,header:{...record.header,interrupted:true}},chess);
 assert.equal(interrupted.meta.cleared,false);
 console.log('PASS 15 real rounds, 416G, free refresh, duplicate and missing receipt, manual stop');
}else console.log('SKIP optional solo fixture');
