(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RidingCore=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const kinds={premium:'고급휘발유',candidate:'고급유 후보 · 미확인',fuel:'주유소',food:'식당',cafe:'카페',shop:'편의점',tour:'관광지',road:'도로 통과점',normal:'일반'};
function normalize(raw){
 if(!raw||typeof raw!=='object'||!raw.start||!raw.end||!Array.isArray(raw.ways)||raw.ways.length>1000)throw Error('라이딩 플래너 프로젝트를 선택하세요. 출발지·도착지가 필요합니다.');
 if(raw.format&&raw.format!=='riding-planner')throw Error('지원하지 않는 프로젝트 형식입니다.');
 const main=[raw.start,...raw.ways,raw.end],points=[];
 function point(p,id,role,mainIndex,label){
  if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||p.lat < -90||p.lat > 90||p.lng < -180||p.lng > 180)throw Error(label+' 좌표가 올바르지 않습니다.');
  const kind=Object.hasOwn(kinds,p.kind)?p.kind:'normal';
  return {id,role,mainIndex,label,name:typeof p.name==='string'&&p.name.trim()?p.name.trim().slice(0,150):label,lat:p.lat,lng:p.lng,kind,visit:role==='way'?(kind==='road'||p.visit==='pass'?'pass':p.visit==='required'?'required':'optional'):'required',rest:Math.min(1440,Math.max(0,Number(p.rest)||0)),memo:typeof p.memo==='string'?p.memo.slice(0,500):'',address:typeof p.address==='string'?p.address.slice(0,300):''};
 }
 main.forEach((p,i)=>{
  const role=i===0?'start':i===main.length-1?'end':'way',label=role==='start'?'출발':role==='end'?'도착':'경유 '+i;
  points.push(point(p,'m'+i,role,i,label));
  if(p.via!=null&&!Array.isArray(p.via))throw Error(label+' 보정점 형식 오류');
  if(role==='end'&&p.via?.length)throw Error('도착지 뒤에 보정점이 있습니다.');
  if(p.via?.length>1000)throw Error('보정점이 너무 많습니다.');
  (p.via||[]).forEach((v,j)=>points.push(point(v,'c'+i+'-'+j,'correction',i,label+' · 보정 '+(j+1))));
 });
 if(points.length>3000)throw Error('지원 가능한 지점 수를 초과했습니다.');
 const legs=raw.routeData?.legs;
 const distances=Array.from({length:main.length-1},(_,i)=>Array.isArray(legs)&&legs.length===main.length-1&&Number.isFinite(legs[i]?.distance)&&legs[i].distance>=0?legs[i].distance:null);
 return {points,distances,mainCount:main.length,originalDistance:distances.every(x=>x!==null)?distances.reduce((a,b)=>a+b,0):null};
}
function segments(project,cursor=0,skipped=[]){
 const {points}=project,skip=new Set(skipped);
 if(!Number.isInteger(cursor)||cursor<0||cursor>=points.length)return [];
 const active=points.map((p,i)=>({...p,index:i})).filter(p=>p.index>=cursor&&!(p.index>cursor&&p.visit==='optional'&&skip.has(p.id)));
 const out=[];
 let i=0;
 while(i<active.length-1){
   const available=Math.min(i+6,active.length-1);
   let end=available;
   if(available<active.length-1){
    // Prefer a real waypoint to a correction point, but keep all corrections.
    for(let k=available;k>i;k--){if(active[k].role!=='correction'){end=k;break}}
   }
   const seq=active.slice(i,end+1),a=seq[0],b=seq.at(-1);
   const omitted=points.slice(a.index+1,b.index).some(p=>skip.has(p.id)&&p.visit==='optional');
   const ds=project.distances.slice(a.mainIndex,b.mainIndex);
   const distance=(!omitted&&a.role!=='correction'&&b.role!=='correction'&&ds.length===b.mainIndex-a.mainIndex&&ds.every(x=>x!==null))?ds.reduce((s,n)=>s+n,0):null;
   out.push({points:seq,start:a,end:b,distance,viaCount:seq.length-2,roadBoundary:b.role==='correction'||b.kind==='road'||b.visit==='pass'});
   i=end;
 }
 return out;
}
function coord(p){return p.lat.toFixed(7)+','+p.lng.toFixed(7)}
function links(seg){
 if(!seg||seg.points.length<2||seg.points.length>7)throw Error('경유지 제한 오류');
 const p=seg.points,part=['sp='+coord(p[0]),...p.slice(1,-1).map((v,i)=>(i?'vp'+(i+1):'vp')+'='+coord(v)),'ep='+coord(p.at(-1)),'by=car'].join('&');
 return {app:'kakaomap://route?'+part,web:'https://m.map.kakao.com/scheme/route?'+part};
}
return {normalize,segments,links,kinds,coord};
});
