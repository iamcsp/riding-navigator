'use strict';
const C=RidingCore,$=id=>document.getElementById(id),KEY='riding-navigator-v1';
let state=null;
function info(t){$('feedback').textContent=t||''}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));return true}catch(e){info('기기 저장 실패: 페이지를 닫으면 진행 상태가 사라질 수 있습니다.');return false}}
function restore(){
 try{
  const x=JSON.parse(localStorage.getItem(KEY)||'null');if(!x)return;
  const project=C.normalize(x.raw);
  const max=project.points.length-1;
  if(!Number.isInteger(x.cursor)||x.cursor<0||x.cursor>max||!Array.isArray(x.skipped)||!Array.isArray(x.history))throw Error('진행 상태 오류');
  x.project=project;x.skipped=x.skipped.filter(id=>project.points.some(p=>p.id===id&&p.visit==='optional'));
  x.history=x.history.filter(i=>Number.isInteger(i)&&i>=0&&i<x.cursor);state=x;
 }catch(e){info('이전 진행 기록을 복원하지 못했습니다. 프로젝트를 다시 열어 주세요.')}
}
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x}
function row(p,opts={}){
 const r=el('div','row'+(opts.skipped?' skipped':'')),dot=el('span','dot'+(p.role==='correction'?' correction':p.role==='start'||p.role==='end'?' endpoint':p.kind==='premium'?' fuel':''),p.role==='start'?'출':p.role==='end'?'도':p.role==='correction'?'보':String(p.mainIndex));
 const d=el('div','desc');const tags=[p.label];
 if(p.role==='way'&&p.kind!=='normal')tags.push(C.kinds[p.kind]);
 if(p.role==='way')tags.push(p.visit==='optional'?'선택':p.visit==='pass'?'자동 통과':'필수');
 if(opts.skipped)tags.push('PASS');
 d.append(el('small','',tags.join(' · ')),el('strong','',p.name));
 if(p.address&&opts.full)d.append(el('small','',p.address));
 if(p.memo&&opts.full)d.append(el('small','',p.memo));
 r.append(dot,d);
 if(opts.action){const b=el('button','small',opts.skipped?'복원':'PASS');b.type='button';b.onclick=()=>toggleSkip(p);r.append(b)}
 return r;
}
function toggleSkip(p){
 if(!state||p.visit!=='optional'||state.project.points.findIndex(x=>x.id===p.id)<=state.cursor)return;
 const skipped=state.skipped.includes(p.id);
 if(!skipped&&!confirm(p.label+' '+p.name+'을(를) 건너뛸까요?\n카카오맵 경로가 변경될 수 있습니다. 보정점은 유지합니다.'))return;
 state.skipped=skipped?state.skipped.filter(id=>id!==p.id):[...state.skipped,p.id];save();render();
}
function render(){
 $('ride').hidden=!state;$('empty').hidden=!!state;if(!state)return;
 const {project,cursor,skipped,history}=state,max=project.points.length-1,groups=C.segments(project,cursor,skipped),seg=groups[0];
 $('filename').textContent=state.name+' · 경유지 '+(project.mainCount-2)+'개 · 보정점 '+(project.points.length-project.mainCount)+'개';
 const activeBefore=project.points.slice(1,cursor+1).filter(p=>!skipped.includes(p.id)).length,activeTotal=Math.max(1,max-skipped.length);
 const progress=Math.min(100,Math.round(activeBefore/activeTotal*100));
 $('bar').style.width=progress+'%';$('bar').parentNode.setAttribute('aria-valuenow',progress);
 $('counter').textContent=cursor===max?'완주 확인':activeBefore+' / '+activeTotal+' 지점 확인';
 $('distance').textContent=project.originalDistance===null?'—':(project.originalDistance/1000).toFixed(1)+' km';
 $('remaining').textContent=groups.length+'개';$('passed').textContent=skipped.length+'개';
 $('segmentTitle').textContent=seg?'현재 구간 · '+(history.length+1):'라이딩 완료';$('viaCount').textContent=seg?'경유 '+seg.viaCount+' / 5':'도착 확인';
 $('currentPoints').replaceChildren();$('actions').hidden=!seg;$('roadWarning').hidden=!seg||!(seg.roadBoundary||seg.end.role==='way');
 if(seg){
  for(const p of seg.points)$('currentPoints').append(row(p,{full:true}));
  $('segmentDistance').textContent=seg.distance===null?'원본 구간 거리 미산출 (보정점 분할·PASS 또는 미계산)':'원본 계획 구간 '+(seg.distance/1000).toFixed(1)+' km';
  if(!$('roadWarning').hidden)$('roadWarning').textContent=seg.roadBoundary?'구간 끝이 도로 통과점입니다. 도로 위에서 멈추지 말고 안전한 정차 장소를 찾은 뒤 다음 구간을 여세요.':'구간 도착지에서 안전하게 정차한 후 다음 구간을 여세요.';
  const link=C.links(seg);$('launch').href=link.app;$('web').href=link.web;
 }else{$('currentPoints').append(row(project.points[max],{full:true}));$('segmentDistance').textContent='모든 구간 완료가 확인되었습니다.'}
 $('undo').disabled=!history.length;
 const future=project.points.slice(cursor+1);$('pointCount').textContent=future.length+'개';$('upcoming').replaceChildren();
 future.forEach(p=>$('upcoming').append(row(p,{skipped:skipped.includes(p.id),action:p.visit==='optional'})));
 if(!future.length)$('upcoming').append(el('p','muted','남은 지점이 없습니다.'));
 $('fuel').replaceChildren();const fuel=project.points.filter(p=>p.kind==='premium'||p.kind==='candidate');
 fuel.forEach(p=>$('fuel').append(row(p,{full:true,skipped:skipped.includes(p.id),action:false})));
 if(!fuel.length)$('fuel').append(el('p','muted','등록된 고급유 경유지가 없습니다.'));
 $('groups').replaceChildren();groups.forEach((g,i)=>{
  const div=el('div','group');div.append(el('small','',(history.length+i+1)+'구간 · 경유 '+g.viaCount+'개'+(g.distance===null?'':' · '+(g.distance/1000).toFixed(1)+' km')),el('b','',g.start.label+' '+g.start.name+' → '+g.end.label+' '+g.end.name));$('groups').append(div);
 });
 if(!groups.length)$('groups').append(el('p','muted','남은 구간 없음'));
}
$('file').addEventListener('change',async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  if(f.size>25*1024*1024)throw Error('25MB 이하 프로젝트 파일을 선택하세요.');
  const raw=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
  const project=C.normalize(raw);
  if(state&&!confirm('새 프로젝트를 열면 기존 진행 상태가 교체됩니다. 계속할까요?'))return;
  // Retain only the normalized route-related fields; original project stays untouched.
  const clean={format:'riding-planner',start:raw.start,end:raw.end,ways:raw.ways,routeData:{legs:project.distances.map(distance=>({distance}))}};
  state={raw:clean,project,name:f.name,cursor:0,skipped:[],history:[]};info('프로젝트 불러오기 완료');save();render();
 }catch(err){info('불러오기 실패: '+err.message)}
 finally{e.target.value=''}
});
$('launch').addEventListener('click',()=>{save()});
$('advance').onclick=()=>{
 if(!state)return;const seg=C.segments(state.project,state.cursor,state.skipped)[0];if(!seg)return;
 if(!confirm(seg.end.label+' '+seg.end.name+'까지 이 구간의 경유를 완료하고 안전하게 정차했습니까?\n미완료 지점이 있거나 정차하지 않았다면 취소하세요.'))return;
 state.history.push(state.cursor);state.cursor=seg.end.index;save();render();$('segmentTitle').scrollIntoView({block:'nearest'});
};
$('undo').onclick=()=>{if(state?.history.length&&confirm('이전 구간으로 되돌릴까요? PASS 설정은 유지됩니다.')){state.cursor=state.history.pop();save();render()}};
$('reset').onclick=()=>{if(state&&confirm('모든 진행 및 PASS 상태를 초기화할까요? 코스는 유지됩니다.')){state.cursor=0;state.skipped=[];state.history=[];save();render()}};
restore();render();
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
