// Run after npm run build. Tests never write into records/.
const assert=require('node:assert/strict');
const {normalizeStudioPrefs,studioDefaults}=require('../dist/main/studio-prefs');
const {FinanceLedger}=require('../dist/engine/finance');
const {readRecord}=require('../dist/engine/record');
const {buildMatchReview,briefFromReview,ShelfTracker}=require('../dist/engine/review');
const {loadChessData}=require('../dist/engine/chess');
const {LiveEngine}=require('../dist/engine/engine');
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
 const shelf=new ShelfTracker(),cells=(codes,p=2)=>codes.map((chess,i)=>({i,chess,p})).filter(c=>c.chess!=null);
 const added=(codes,p)=>shelf.sync(cells(codes,p)).map(c=>c.chess);
 assert.deepEqual(added([1,1,2]),[1,1,2],'同名两张各算一次');
 assert.deepEqual([added([1,1,2]),added([null,1,2])],[[],[]],'重复同步和购买后剩余不算');
 shelf.refresh();
 assert.deepEqual(added([1,1,2]),[1,1,2],'刷新后刷出同样的牌也算');
 assert.deepEqual(added([1,3,2]),[3],'锁定留下的不算，补上的算');
 assert.deepEqual([added([4,5],0),shelf.choosing],[[],true],'免费候选不算商店出现');
 assert.deepEqual([added([],0),shelf.choosing],[[],true]);
 assert.deepEqual([added([1,3,2]),shelf.choosing],[[],false],'选完复原不重复算');
 assert.deepEqual(added([6,7,8,9]),[6,7,8,9],'道具触发的特殊刷新要算');
 console.log('PASS shelf appearances: duplicates, purchases, refresh, lock, free choices, special refresh');
}
const dir=path.join(root,'records');
const grabs=s=>Object.fromEntries(s.grabs.map(g=>[g.name,[g.grabbed,g.seen]]));
const sample=fs.existsSync(dir) && fs.readdirSync(dir).find(n=>n.startsWith('2026-12-20_03-02-20_')&&n.endsWith('.jsonl'));
if(sample){
 const record=readRecord(path.join(dir,sample)),review=buildMatchReview(record,chess);
 const summary=briefFromReview(review);
 assert.equal(review.rounds.length,15);
 assert(review.rounds.every(r=>r.finance.complete && r.finance.difference===0));
 assert.deepEqual([summary.spent,summary.refresh,summary.soloLeaks],[416,136,7]);
 assert.deepEqual([summary.boss14,summary.boss15],[1588633,6401153]);
 assert(summary.grabs.every(g=>g.grabbed<=g.seen));
 // 薇薇安娜另有两次来自寻呼类免费候选，不计入购买。
 assert.deepEqual([grabs(summary)['空弦'],grabs(summary)['薇薇安娜']],[[14,16],[1,4]]);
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
const coopSample=fs.existsSync(dir) && fs.readdirSync(dir).find(n=>n.startsWith('2026-12-21_21-18-11_')&&n.endsWith('.jsonl'));
if(coopSample){
 const record=readRecord(path.join(dir,coopSample)),review=buildMatchReview(record,chess);
 const summary=briefFromReview(review),mine=review.assistSummary.bySeat[review.meta.mySeat-1];
 assert.deepEqual([summary.coopLeaks,summary.cover,summary.spent],[16,44,254]);
 assert.deepEqual([mine.leakedIntoAssist,mine.caughtForTeam],[16,44]);
 assert(summary.grabs.every(g=>g.grabbed<=g.seen));
 assert.deepEqual([grabs(summary)['仇白'],grabs(summary)['诗怀雅']],[[4,5],[6,7]]);
 // R15 用服务器结算：四人之和等于 Boss 总血量；R14 没有结算，本方取逐次上报。
 const boss=n=>review.damage.find(d=>d.round===n),r15=boss(15);
 assert.deepEqual([summary.boss14,summary.boss15],[2832960,4180597]);
 assert(Math.abs(r15.players.reduce((n,p)=>n+p.damage,0)/r15.bossMaxHp-1)<0.001);
 assert.equal(r15.operators.find(o=>o.seat===review.meta.mySeat&&o.name==='其他来源').damage,3300878);
 assert.deepEqual([boss(14).bossMaxHp,boss(14).defeated],[12180375,true]);
 // 没人漏怪就没有协防阶段，按 0 计；发生过协防但明细缺失则不给总数。
 const quiet=review.rounds.filter(r=>!r.isBoss && !r.summary.assist);
 assert.deepEqual(quiet.map(r=>[r.round,r.summary.leaks,!!r.summary.assistMissing]),[[2,0,false],[6,0,false]]);
 const partial=review.rounds.find(r=>r.round===3);partial.summary.assistMissing=true;
 assert.deepEqual([briefFromReview(review).coopLeaks,briefFromReview(review).cover],[null,null]);
 // 只丢协防开始包时，引擎能从结算包补全；整段协防都丢了才算缺失。
 const engine=new LiveEngine(chess,review.meta.mySeat,true);
 const assistFrames=new Set(record.frames.filter(f=>{const before=engine.current.phase;engine.push(f);
  return engine.current.round===1 && (before==='assist'||engine.current.phase==='assist');}));
 const drop=set=>briefFromReview(buildMatchReview({...record,frames:record.frames.filter(f=>!set.has(f))},chess));
 assert(assistFrames.size>1);
 assert.deepEqual([drop(new Set([...assistFrames].slice(0,1))).coopLeaks,drop(assistFrames).coopLeaks],[16,null]);
 console.log('PASS co-op leaks and cover from the assist summary, rounds without assist, missing assist');
}else console.log('SKIP optional co-op fixture');
