import {graphSVG,prepareRows,escapeXML} from './graph.mjs?v=2';
import {featuresFor,formatMath,formatNumber} from './analysis.mjs?v=2';
import {scalar} from './math.mjs?v=2';
const $=id=>document.getElementById(id),colors=['#218b7e','#dc9255','#6f7fc0','#cd6c86','#69a5bf','#a486bb'];
const KEY='function-studio-v2';let nextId=1,frame=0,toastTimer,exportObjectUrl,savedDraft=null,featureCache=null,featureKey='',propertyKey='',rangeMode='number';
const initial=()=>({rows:[],view:{xmin:-6,xmax:6,ymin:-4,ymax:6},params:{a:1,b:0,c:0},grid:true,axes:true,lineWidth:2.5,axisUnit:'number',annotations:{periods:false,axes:false,centers:false,intersections:false,pair:[]}});
function goodView(v){return v&&['xmin','xmax','ymin','ymax'].every(k=>typeof v[k]==='number'&&Number.isFinite(v[k])&&Math.abs(v[k])<=1e7)&&v.xmax-v.xmin>=1e-6&&v.ymax-v.ymin>=1e-6;}
function cleanState(data){
  if(!data||!Array.isArray(data.rows)||data.rows.length>12||!goodView(data.view))throw Error('图像数据无效');
  const rows=data.rows.map((r,i)=>{if(typeof r.expr!=='string'||r.expr.length>250)throw Error('函数数据无效');return{id:i+1,expr:r.expr,color:/^#[\da-f]{6}$/i.test(r.color)?r.color:colors[i%colors.length],visible:r.visible!==false,min:String(r.min??'').slice(0,30),max:String(r.max??'').slice(0,30),dashed:!!r.dashed};});
  const params={};for(const k of ['a','b','c'])params[k]=Number.isFinite(data.params?.[k])&&Math.abs(data.params[k])<=100?data.params[k]:k==='a'?1:0;
  const annotations={};for(const k of ['periods','axes','centers','intersections'])annotations[k]=data.annotations?.[k]===true;annotations.pair=Array.isArray(data.annotations?.pair)?data.annotations.pair.slice(0,2).map(id=>{const index=data.rows.findIndex(r=>r.id===id);return index>=0?index+1:0;}):[];
  return {rows,view:{...data.view},params,grid:data.grid!==false,axes:data.axes!==false,lineWidth:[1.5,2.5,4].includes(data.lineWidth)?data.lineWidth:2.5,axisUnit:data.axisUnit==='pi'?'pi':'number',annotations};
}
let state=initial(),loadMessage='';
try{const saved=localStorage.getItem(KEY)||localStorage.getItem('function-studio-v1');if(saved){savedDraft=cleanState(JSON.parse(saved));if(!savedDraft.rows.length)savedDraft=null;}}catch{savedDraft=null;}
try{if(location.hash.startsWith('#graph=')){const encoded=location.hash.slice(7);if(encoded.length>20000)throw Error('分享内容过长');const bytes=Uint8Array.from(atob(encoded.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));state=cleanState(JSON.parse(new TextDecoder().decode(bytes)));loadMessage='已载入分享的函数图像';}}catch{loadMessage='未能载入分享的图像，已打开空白画板';}
nextId=Math.max(0,...state.rows.map(r=>r.id))+1;
function toast(text){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3200);}
function persist(){try{if(state.rows.length){localStorage.setItem(KEY,JSON.stringify(state));$('saveStatus').textContent='绘图已保存，重访时可点击恢复上次绘图';}else $('saveStatus').textContent='从空白画板开始，绘图会自动保存在本机';}catch{$('saveStatus').textContent='浏览器未允许保存，请导出或分享备份';}}
function currentFeatures(){const key=JSON.stringify([state.rows,state.params,state.view,state.annotations.pair]);if(key!==featureKey){featureKey=key;featureCache=featuresFor(state);}return featureCache;}
function draw(){frame=0;const rect=$('graphStage').getBoundingClientRect();if(rect.width<1)return;const features=currentFeatures();$('graph').innerHTML=graphSVG(state,Math.round(rect.width),Math.round(rect.height),{features});renderProperties(features);}
function update(){persist();if(!frame)frame=requestAnimationFrame(draw);}
function syncView(){for(const k of ['xmin','xmax','ymin','ymax'])$(k).value=Number(state.view[k].toPrecision(9));$('periodYmin').value=Number(state.view.ymin.toPrecision(9));$('periodYmax').value=Number(state.view.ymax.toPrecision(9));syncSliders();}
function setView(view){if(!goodView(view))return false;state.view=view;syncView();update();return true;}
function errors(){for(const row of prepareRows(state.rows)){const node=document.querySelector(`[data-error="${row.id}"]`);if(node)node.textContent=row.error||'';const input=document.querySelector(`[data-expression="${row.id}"]`);if(input)input.setAttribute('aria-invalid',String(!!row.error));}}
function renderRows(){
  $('functionCount').textContent=state.rows.length;
  $('functionList').innerHTML=state.rows.length?state.rows.map(r=>`<div class="function-row" data-row="${r.id}" style="--curve:${r.color}"><div class="function-top"><button class="visibility ${r.visible?'':'hidden'}" data-action="visible" aria-label="${r.visible?'隐藏':'显示'}函数 ${r.id}" aria-pressed="${r.visible}">${r.visible?'✓':''}</button><label class="equation"><span>y =</span><input data-expression="${r.id}" aria-label="函数 ${r.id} 表达式" placeholder="例如 x^2" maxlength="250" value="${escapeXML(r.expr)}" spellcheck="false" autocomplete="off" autocapitalize="off"></label><button class="icon-button remove-function" data-action="delete" aria-label="删除函数 ${r.id}">×</button></div><div class="row-footer"><button data-action="details" aria-expanded="false">样式与定义域 <span>⌄</span></button><span class="domain-summary" data-summary="${r.id}">${domainSummary(r)}</span></div><p class="row-error" data-error="${r.id}" role="status"></p><div class="row-details" hidden><div class="row-style"><label>曲线颜色<input type="color" value="${r.color}" data-color="${r.id}" aria-label="函数 ${r.id} 曲线颜色"></label><label><input type="checkbox" data-dashed="${r.id}" ${r.dashed?'checked':''}>虚线</label></div><div class="domain-inputs"><input type="number" step="any" placeholder="−∞" aria-label="函数 ${r.id} 定义域下限" data-bound="min" value="${escapeXML(r.min)}"><span>≤ x ≤</span><input type="number" step="any" placeholder="+∞" aria-label="函数 ${r.id} 定义域上限" data-bound="max" value="${escapeXML(r.max)}"></div></div></div>`).join(''):'<div class="empty-functions"><span>ƒ(x)</span><strong>从一个函数开始</strong><p>添加表达式，或选择下方的常用函数。<br>画板现在只显示坐标轴与网格。</p></div>';
  errors();renderParameters();
}
function domainSummary(r){return r.min===''&&r.max===''?'x ∈ ℝ':`${escapeXML(r.min||'−∞')} ≤ x ≤ ${escapeXML(r.max||'+∞')}`;}
let parameterKeys='';
function renderParameters(force=false){
  const keys=['a','b','c'].filter(k=>state.rows.some(r=>new RegExp(`(^|[^a-z])${k}([^a-z]|$)`,'i').test(r.expr)));
  $('parameterPanel').hidden=keys.length===0;if(keys.join()===parameterKeys&&!force)return;parameterKeys=keys.join();
  $('parameterList').innerHTML=keys.map(k=>`<div class="parameter"><div class="parameter-header"><span>${k}</span><input type="number" aria-label="参数 ${k} 数值" min="-100" max="100" step="0.1" value="${state.params[k]}" data-param="${k}"></div><input type="range" aria-label="参数 ${k} 滑块" min="-10" max="10" step="0.1" value="${state.params[k]}" data-slider="${k}"><div class="parameter-scale"><span>−10</span><span>0</span><span>10</span></div></div>`).join('');
}
function addFunction(expr=''){if(state.rows.length>=12){toast('最多同时绘制 12 条函数');return;}const id=nextId++;state.rows.push({id,expr,color:colors[(id-1)%colors.length],visible:true,min:'',max:'',dashed:false});renderRows();update();document.querySelector(`[data-expression="${id}"]`)?.focus();}
$('functionList').addEventListener('input',event=>{
  const t=event.target,row=state.rows.find(r=>r.id===Number(t.closest('[data-row]')?.dataset.row));if(!row)return;
  if(t.hasAttribute('data-expression')){row.expr=t.value;renderParameters();}
  if(t.hasAttribute('data-color')){row.color=t.value;t.closest('[data-row]').style.setProperty('--curve',t.value);}
  if(t.hasAttribute('data-dashed'))row.dashed=t.checked;
  if(t.dataset.bound){row[t.dataset.bound]=t.value;document.querySelector(`[data-summary="${row.id}"]`).innerHTML=domainSummary(row);}
  errors();update();
});
$('functionList').addEventListener('click',event=>{const btn=event.target.closest('[data-action]');if(!btn)return;const node=btn.closest('[data-row]'),row=state.rows.find(r=>r.id===Number(node.dataset.row));if(btn.dataset.action==='details'){const details=node.querySelector('.row-details');details.hidden=!details.hidden;btn.setAttribute('aria-expanded',String(!details.hidden));return;}if(btn.dataset.action==='delete')state.rows=state.rows.filter(r=>r.id!==row.id);if(btn.dataset.action==='visible')row.visible=!row.visible;renderRows();update();});
$('parameterList').addEventListener('input',event=>{const t=event.target,k=t.dataset.param||t.dataset.slider;if(!k)return;const value=Number(t.value);if(!Number.isFinite(value)||Math.abs(value)>100||t.value==='')return;state.params[k]=value;for(const el of $('parameterList').querySelectorAll(`[data-param="${k}"],[data-slider="${k}"]`)){if(el!==t)el.value=value;}update();});
for(const id of ['addBtn','addTop'])$(id).onclick=()=>addFunction();
document.querySelectorAll('[data-expr]').forEach(btn=>btn.onclick=()=>addFunction(btn.dataset.expr));
$('parameterExample').onclick=()=>addFunction('a*(x-b)^2+c');
for(const [id,key]of [['gridToggle','grid'],['axesToggle','axes']]){$(id).checked=state[key];$(id).onchange=()=>{state[key]=$(id).checked;update();};}
$('lineWidth').value=state.lineWidth;$('lineWidth').onchange=()=>{state.lineWidth=Number($('lineWidth').value);update();};
$('settingsBtn').onclick=()=>{const panel=$('viewSettings');panel.hidden=!panel.hidden;$('settingsBtn').setAttribute('aria-expanded',String(!panel.hidden));};
$('applyView').onclick=()=>{try{const view={};for(const k of ['xmin','xmax','ymin','ymax'])view[k]=scalar($(k).value);if(!setView(view))throw Error('下限必须小于上限，坐标绝对值不超过 1000 万');$('rangeError').textContent='';}catch(e){$('rangeError').textContent=e.message;}};
function zoom(factor,cx,cy){const v=state.view;cx??=(v.xmin+v.xmax)/2;cy??=(v.ymin+v.ymax)/2;setView({xmin:cx+(v.xmin-cx)*factor,xmax:cx+(v.xmax-cx)*factor,ymin:cy+(v.ymin-cy)*factor,ymax:cy+(v.ymax-cy)*factor});}
$('zoomIn').onclick=()=>zoom(.8);$('zoomOut').onclick=()=>zoom(1.25);$('resetView').onclick=()=>setView(initial().view);
$('squareView').onclick=()=>{const r=$('graphStage').getBoundingClientRect(),v=state.view,center=(v.xmin+v.xmax)/2,span=(v.ymax-v.ymin)*(r.width-48)/(r.height-50);setView({...v,xmin:center-span/2,xmax:center+span/2});};
$('resetAll').onclick=()=>{state=initial();nextId=1;parameterKeys='';savedDraft=null;$('restoreDraft').hidden=true;try{localStorage.removeItem(KEY);localStorage.removeItem('function-studio-v1');}catch{}syncSettings();renderRows();syncView();update();toast('已清空函数和标注，返回空白画板');};
$('restoreDraft').hidden=!savedDraft;
$('restoreDraft').onclick=()=>{if(!savedDraft)return;state=cleanState(savedDraft);nextId=Math.max(0,...state.rows.map(r=>r.id))+1;syncSettings();renderRows();syncView();update();$('restoreDraft').hidden=true;toast('已恢复上次保存的绘图');};
const stage=$('graphStage'),pointers=new Map();let gesture;
const localPoint=e=>{const r=stage.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
function beginGesture(){const points=[...pointers.values()];gesture={view:{...state.view},center:points.length===2?{x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}:points[0],distance:points.length===2?Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y):0};}
stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;if(pointers.size>=2)return;stage.focus({preventScroll:true});stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,localPoint(e));beginGesture();});
stage.addEventListener('pointermove',e=>{const p=localPoint(e),r=stage.getBoundingClientRect(),v=state.view;
  if(!pointers.has(e.pointerId)){const x=v.xmin+(p.x-28)/(r.width-48)*(v.xmax-v.xmin),y=v.ymax-(p.y-20)/(r.height-50)*(v.ymax-v.ymin);$('readout').textContent=`x ${x.toFixed(2)}   y ${y.toFixed(2)}`;return;}
  pointers.set(e.pointerId,p);const points=[...pointers.values()],g=gesture,center=points.length===2?{x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}:points[0];
  const factor=points.length===2&&g.distance>0?g.distance/Math.max(10,Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y)):1;
  const old=g.view,spanX=old.xmax-old.xmin,spanY=old.ymax-old.ymin,anchorX=old.xmin+(g.center.x-28)/(r.width-48)*spanX,anchorY=old.ymax-(g.center.y-20)/(r.height-50)*spanY;
  const xmin=anchorX-(center.x-28)/(r.width-48)*spanX*factor,ymax=anchorY+(center.y-20)/(r.height-50)*spanY*factor;
  setView({xmin,xmax:xmin+spanX*factor,ymax,ymin:ymax-spanY*factor});
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,e=>{pointers.delete(e.pointerId);if(pointers.size)beginGesture();});
stage.addEventListener('pointerleave',()=>{$('readout').textContent='';});
stage.addEventListener('wheel',e=>{e.preventDefault();const p=localPoint(e),r=stage.getBoundingClientRect(),v=state.view;zoom(Math.exp(Math.max(-.3,Math.min(.3,e.deltaY*.0015))),v.xmin+(p.x-28)/(r.width-48)*(v.xmax-v.xmin),v.ymax-(p.y-20)/(r.height-50)*(v.ymax-v.ymin));},{passive:false});
stage.addEventListener('keydown',e=>{if(e.target!==stage)return;const v=state.view,dx=(v.xmax-v.xmin)*.1,dy=(v.ymax-v.ymin)*.1;let handled=true;if(e.key==='+'||e.key==='=')zoom(.8);else if(e.key==='-')zoom(1.25);else if(e.key==='0')setView(initial().view);else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){const x=e.key==='ArrowLeft'?-dx:e.key==='ArrowRight'?dx:0,y=e.key==='ArrowDown'?-dy:e.key==='ArrowUp'?dy:0;setView({xmin:v.xmin+x,xmax:v.xmax+x,ymin:v.ymin+y,ymax:v.ymax+y});}else handled=false;if(handled)e.preventDefault();});
if(matchMedia('(pointer:coarse)').matches)$('gestureHint').textContent='单指平移 · 双指缩放';
$('helpBtn').onclick=()=>$('helpDialog').showModal();
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
function exportSVG(){return graphSVG(state,960,600,{transparent:$('exportTransparent').checked,title:$('exportTitle').value.trim(),legend:$('exportLegend').checked,exporting:true});}
function previewExport(){$('exportPreview').innerHTML=exportSVG();$('exportSize').disabled=$('exportFormat').value==='svg';}
$('exportBtn').onclick=()=>{const rows=prepareRows(state.rows),valid=rows.filter(r=>r.visible&&!r.error);if(!valid.length){toast('请先输入并显示一个有效函数');return;}$('exportError').textContent=rows.some(r=>r.visible&&r.error)?'存在错误的函数将不会导出，请检查左侧提示。':'';$('exportFallback').hidden=true;previewExport();$('exportDialog').showModal();};
for(const id of ['exportTitle','exportTransparent','exportLegend','exportFormat','exportSize'])$(id).addEventListener('input',previewExport);
function downloadBlob(blob,filename){if(exportObjectUrl)URL.revokeObjectURL(exportObjectUrl);exportObjectUrl=URL.createObjectURL(blob);const a=document.createElement('a');a.href=exportObjectUrl;a.download=filename;document.body.append(a);a.click();a.remove();$('imageLink').href=exportObjectUrl;$('imageLink').textContent='打开图片并保存';$('exportFallback').hidden=false;}
$('downloadBtn').onclick=async()=>{
  const button=$('downloadBtn');button.disabled=true;button.textContent='正在生成图片…';$('exportError').textContent='';
  try{const svg=exportSVG(),name=($('exportTitle').value.trim()||'函数图像').replace(/[<>:"/\\|?*]/g,'_');
    if($('exportFormat').value==='svg')downloadBlob(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),`${name}.svg`);
    else{const svgUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));try{const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('图片生成失败，请尝试 SVG 格式'));img.src=svgUrl;});const canvas=document.createElement('canvas'),size=Number($('exportSize').value);canvas.width=size;canvas.height=size/1.6;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('当前浏览器无法生成 PNG，请尝试 SVG 格式');downloadBlob(blob,`${name}.png`);}finally{URL.revokeObjectURL(svgUrl);}}
    toast('图片已生成，请查看下载或打开图片保存');
  }catch(e){$('exportError').textContent=e.message;}finally{button.disabled=false;button.textContent='下载图片';}
};
$('shareBtn').onclick=()=>{const data=new TextEncoder().encode(JSON.stringify(state));let binary='';for(const byte of data)binary+=String.fromCharCode(byte);const hash=btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');$('shareUrl').value=`${location.origin}${location.pathname}#graph=${hash}`;$('shareMessage').textContent='此链接保存了当前图像的副本。';$('shareDialog').showModal();};
$('copyShare').onclick=async()=>{try{await navigator.clipboard.writeText($('shareUrl').value);$('shareMessage').textContent='链接已复制，可以发给同事了。';}catch{$('shareUrl').focus();$('shareUrl').select();$('shareMessage').textContent='请长按或使用 Ctrl+C 复制已选中的链接。';}};
$('goEditor').onclick=()=>document.querySelector('.editor-panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
$('goGraph').onclick=()=>document.querySelector('.canvas-panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
function familyText(item){const base=formatMath(item.x);return item.step?`${base==='0'?'':base+' + '}k·${formatMath(item.step)}（k∈ℤ）`:base;}
function syncSettings(){$('gridToggle').checked=state.grid;$('axesToggle').checked=state.axes;$('lineWidth').value=state.lineWidth;$('piTicks').checked=state.axisUnit==='pi';document.querySelectorAll('[data-annotation-toggle]').forEach(input=>input.checked=state.annotations[input.dataset.annotationToggle]);}
function renderProperties(features){
  const key=JSON.stringify(features);if(key===propertyKey)return;propertyKey=key;
  $('functionProperties').innerHTML=features.functions.length?features.functions.map(info=>{const details=[];if(info.period)details.push(`<p><span>${info.restricted?'表达式周期':'正周期'}</span><strong>T = ${escapeXML(formatMath(info.period))}</strong><small>≈ ${formatNumber(info.period)}</small></p>`);if(info.axes.length)details.push(`<p><span>对称轴</span><strong>${info.axes.map(a=>'x = '+escapeXML(familyText(a))).join('；')}</strong></p>`);if(info.centers.length)details.push(`<p><span>对称中心</span><strong>${info.centers.map(a=>'('+escapeXML(familyText(a))+', '+escapeXML(formatMath(a.y))+')').join('；')}</strong></p>`);if(!details.length)details.push('<p class="unrecognized">暂未识别到周期或对称性质。</p>');return `<article class="property-card" style="--curve:${info.row.color}"><div class="property-expression"><span></span>y = ${escapeXML(info.row.expr)}</div>${details.join('')}${info.note?`<div class="control-hint">${escapeXML(info.note)}</div>`:''}</article>`;}).join(''):'<p class="analysis-empty">添加有效函数后，这里会显示识别到的周期与对称性质。</p>';
  const periodic=features.functions.filter(f=>f.period),options=periodic.map(f=>`<option value="${f.id}">y = ${escapeXML(f.row.expr)} · T = ${escapeXML(formatMath(f.period))}</option>`).join('')||'<option value="">暂未识别到周期函数</option>';
  if($('periodFunction').dataset.options!==options){const previous=$('periodFunction').value;$('periodFunction').innerHTML=options;if(periodic.some(f=>String(f.id)===previous))$('periodFunction').value=previous;$('periodFunction').dataset.options=options;}
  $('applyPeriod').disabled=!periodic.length;
  const selected=periodic.find(f=>String(f.id)===$('periodFunction').value);$('periodHint').textContent=selected?`以 T = ${formatMath(selected.period)} 设置 x 的起点与跨度；y 范围独立输入。`:'请先输入 sin(x)、cos(x)、tan(x) 等周期函数。';
  const many=features.functions.length>=2;$('intersectionPanel').hidden=!many;
  if(many){const options=features.functions.map(f=>`<option value="${f.id}">y = ${escapeXML(f.row.expr)}</option>`).join('');for(const id of ['intersectionFirst','intersectionSecond']){if($(id).dataset.options!==options){$(id).innerHTML=options;$(id).dataset.options=options;}}$('intersectionFirst').value=features.pair[0];$('intersectionSecond').value=features.pair[1];const result=features.intersection;$('intersectionResults').innerHTML=result.coincident?'<p class="analysis-empty">两条曲线在当前范围内数值重合，不逐点标注。</p>':result.points.length?`<div class="intersection-points">${result.points.map((p,i)=>`<span>P${i+1} ≈ (${formatNumber(p.x)}, ${formatNumber(p.y)})</span>`).join('')}</div>${result.capped?'<p class="control-hint">交点较多，最多显示 100 个；请缩小坐标范围。</p>':''}`:'<p class="analysis-empty">当前可视范围内暂未找到交点。</p>';}
}
$('piTicks').onchange=()=>{state.axisUnit=$('piTicks').checked?'pi':'number';update();};
document.querySelectorAll('[data-annotation-toggle]').forEach(input=>input.onchange=()=>{state.annotations[input.dataset.annotationToggle]=input.checked;update();});
for(const id of ['intersectionFirst','intersectionSecond'])$(id).onchange=()=>{let a=Number($('intersectionFirst').value),b=Number($('intersectionSecond').value);if(a===b){const other=currentFeatures().functions.find(f=>f.id!==a)?.id;if(id==='intersectionFirst')b=other;else a=other;}state.annotations.pair=[a,b];update();};
document.querySelectorAll('[data-range-mode]').forEach(button=>button.onclick=()=>{rangeMode=button.dataset.rangeMode;document.querySelectorAll('[data-range-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));document.querySelectorAll('[data-range-panel]').forEach(panel=>panel.hidden=panel.dataset.rangePanel!==rangeMode);$('rangeError').textContent='';syncView();});
$('applyPeriod').onclick=()=>{try{const info=currentFeatures().functions.find(f=>String(f.id)===$('periodFunction').value);if(!info?.period)throw Error('请先选择已识别的周期函数');const start=Number($('periodStart').value),count=Number($('periodCount').value);if($('periodStart').value===''||!Number.isFinite(start)||!Number.isFinite(count)||count<=0||count>100)throw Error('周期数需要大于 0 且不超过 100');const view={xmin:start*info.period,xmax:(start+count)*info.period,ymin:scalar($('periodYmin').value),ymax:scalar($('periodYmax').value)};if(!goodView(view))throw Error('请检查范围：下限小于上限，坐标绝对值不超过 1000 万');state.axisUnit='pi';$('piTicks').checked=true;setView(view);$('rangeError').textContent='';}catch(e){$('rangeError').textContent=e.message;}};
$('periodFunction').onchange=()=>{propertyKey='';renderProperties(currentFeatures());};
const bounds=[['xmin','x 最小值'],['xmax','x 最大值'],['ymin','y 最小值'],['ymax','y 最大值']];
$('viewSliders').innerHTML=bounds.map(([key,label])=>`<label class="view-slider"><span>${label}<output data-view-output="${key}"></output></span><input type="range" data-view-slider="${key}" aria-label="滑块调节 ${label}"></label>`).join('');
function syncSliders(){for(const [key]of bounds){const axis=key[0],lo=state.view[axis+'min'],hi=state.view[axis+'max'],input=document.querySelector(`[data-view-slider="${key}"]`);if(!input)continue;const active=document.activeElement?.hasAttribute('data-view-slider');if(!active){input.min=Math.max(-1e7,(lo+hi)/2-(hi-lo)*2);input.max=Math.min(1e7,(lo+hi)/2+(hi-lo)*2);input.step=Math.max(1e-9,(hi-lo)/1000);}if(document.activeElement!==input)input.value=state.view[key];document.querySelector(`[data-view-output="${key}"]`).textContent=formatNumber(state.view[key]);}}
$('viewSliders').addEventListener('input',event=>{const key=event.target.dataset.viewSlider;if(!key)return;const value=Number(event.target.value),axis=key[0],view={...state.view},gap=Math.max(1e-6,(view[axis+'max']-view[axis+'min'])/1000);view[key]=key.endsWith('min')?Math.min(value,view[axis+'max']-gap):Math.max(value,view[axis+'min']+gap);if(setView(view))event.target.value=view[key];});
syncSettings();
new ResizeObserver(()=>{if(!frame)frame=requestAnimationFrame(draw);}).observe(stage);
renderRows();syncView();update();if(loadMessage)toast(loadMessage);
