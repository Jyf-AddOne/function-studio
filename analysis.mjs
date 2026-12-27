import {compile,evaluateAST,validateDomain} from './math.mjs?v=3';
const close=(a,b,tol=1e-9)=>Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));
export function formatNumber(x){if(Math.abs(x)<1e-10)return '0';return Number(x.toPrecision(7)).toString();}
export function formatMath(x){if(Math.abs(x)<1e-10)return '0';for(let d=1;d<=24;d++){const n=Math.round(x/Math.PI*d);if(n!==0&&Math.abs(n)<=100&&close(x,n*Math.PI/d,1e-10))return `${n===1?'':n===-1?'-':n}π${d===1?'':'/'+d}`;}return formatNumber(x);}
function constant(node,p){if(node.type==='variable'&&node.name==='x')return null;if(node.type==='variable')return p[node.name]??0;if(node.type==='number')return node.value;if(node.arg){const a=constant(node.arg,p);if(a===null)return null;return evaluateAST({...node,arg:{type:'number',value:a}},0,p);}const a=constant(node.left,p),b=constant(node.right,p);if(a===null||b===null)return null;return evaluateAST({...node,left:{type:'number',value:a},right:{type:'number',value:b}},0,p);}
function trim(a){while(a.length>1&&Math.abs(a.at(-1))<1e-13)a.pop();return a;}
function multiply(a,b){if(a.length+b.length>11)return null;const out=Array(a.length+b.length-1).fill(0);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[i+j]+=a[i]*b[j];return trim(out);}
function polynomial(n,p){const c=constant(n,p);if(c!==null)return Number.isFinite(c)?[c]:null;if(n.type==='variable')return[0,1];if(n.type==='negate'){const a=polynomial(n.arg,p);return a?.map(x=>-x)??null;}if(n.type!=='binary')return null;const a=polynomial(n.left,p),b=polynomial(n.right,p);if(!a||!b)return null;if(n.op==='+'||n.op==='-'){const out=Array(Math.max(a.length,b.length)).fill(0);for(let i=0;i<out.length;i++)out[i]=(a[i]||0)+(n.op==='+'?1:-1)*(b[i]||0);return trim(out);}if(n.op==='*')return multiply(a,b);if(n.op==='/'&&b.length===1&&b[0]!==0)return a.map(x=>x/b[0]);if(n.op==='^'&&b.length===1&&Number.isInteger(b[0])&&b[0]>=0&&b[0]<=8){let out=[1];for(let i=0;i<b[0];i++){out=multiply(out,a);if(!out)return null;}return out;}return null;}
function shifted(coeff,h){const out=Array(coeff.length).fill(0);for(let n=0;n<coeff.length;n++){let choose=1;for(let k=0;k<=n;k++){out[k]+=coeff[n]*choose*h**(n-k);choose=choose*(n-k)/(k+1);}}return out;}
function affine(n,p){const a=polynomial(n,p);return a&&a.length<=2?{a:a[1]||0,b:a[0]}:null;}
function harmonic(n,p){const c=constant(n,p);if(c!==null)return{w:0,s:0,c:0,d:c};if(n.type==='negate'){const h=harmonic(n.arg,p);return h?{w:h.w,s:-h.s,c:-h.c,d:-h.d}:null;}if(n.type==='call'&&['sin','cos'].includes(n.name)){const a=affine(n.arg,p);if(!a||a.a===0)return null;const w=Math.abs(a.a),sign=Math.sign(a.a);return n.name==='sin'?{w,s:sign*Math.cos(a.b),c:Math.sin(a.b),d:0}:{w,s:-sign*Math.sin(a.b),c:Math.cos(a.b),d:0};}if(n.type!=='binary')return null;if(n.op==='+'||n.op==='-'){const a=harmonic(n.left,p),b=harmonic(n.right,p),sign=n.op==='+'?1:-1;if(!a||!b||(a.w&&b.w&&!close(a.w,b.w)))return null;return{w:a.w||b.w,s:a.s+sign*b.s,c:a.c+sign*b.c,d:a.d+sign*b.d};}if(n.op==='*'||n.op==='/'){const k=constant(n.right,p);if(k!==null&&(n.op!=='/'||k!==0)){const a=harmonic(n.left,p),m=n.op==='*'?k:1/k;return a?{w:a.w,s:a.s*m,c:a.c*m,d:a.d*m}:null;}if(n.op==='*'){const k=constant(n.left,p),a=harmonic(n.right,p);if(k!==null&&a)return{w:a.w,s:a.s*k,c:a.c*k,d:a.d*k};}}return null;}
function commonPeriod(a,b){if(!a)return b;if(!b)return a;for(let d=1;d<=64;d++){const n=Math.round(a/b*d);if(n>0&&close(a/b,n/d,1e-10))return a*d;}return null;}
function periodOf(n,p){
  if(constant(n,p)!==null)return{constant:true,T:null};
  if(n.type==='variable')return{constant:false,T:null};
  if(n.type==='negate')return periodOf(n.arg,p);
  if(n.type==='call'){
    const a=affine(n.arg,p);if(['sin','cos','tan'].includes(n.name)&&a&&a.a!==0)return{constant:false,T:(n.name==='tan'?Math.PI:2*Math.PI)/Math.abs(a.a)};
    const inner=periodOf(n.arg,p);if(n.name==='abs'){const h=harmonic(n.arg,p);if(h&&h.w&&close(h.d,0))return{constant:false,T:Math.PI/h.w};}return{constant:inner.constant,T:inner.T};
  }
  const a=periodOf(n.left,p),b=periodOf(n.right,p);
  if(n.op==='^'){const power=constant(n.right,p),h=harmonic(n.left,p);if(h&&h.w&&close(h.d,0)&&Number.isInteger(power)&&power!==0&&power%2===0)return{constant:false,T:Math.PI/h.w};}
  if((!a.constant&&!a.T)||(!b.constant&&!b.T))return{constant:false,T:null};
  return{constant:a.constant&&b.constant,T:commonPeriod(a.T,b.T)};
}
function parity(n,h,p){
  const poly=polynomial(n,p);
  if(poly){if(poly.length===1)return{k:'constant',v:poly[0]};const a=shifted(poly,h),scale=Math.max(1,...a.map(Math.abs)),zero=x=>Math.abs(x)<1e-9*scale;if(a.every((v,i)=>i%2===0||zero(v)))return{k:'even'};if(a.every((v,i)=>i===0||i%2===1||zero(v)))return{k:'odd',v:a[0]};return null;}
  const wave=harmonic(n,p);if(wave?.w){const oddCoefficient=wave.s*Math.cos(wave.w*h)-wave.c*Math.sin(wave.w*h),evenCoefficient=wave.s*Math.sin(wave.w*h)+wave.c*Math.cos(wave.w*h);if(close(oddCoefficient,0))return{k:'even'};if(close(evenCoefficient,0))return{k:'odd',v:wave.d};}
  if(n.type==='negate'){const a=parity(n.arg,h,p);return a?{...a,v:a.v===undefined?undefined:-a.v}:null;}
  if(n.type==='call'){
    const linear=affine(n.arg,p);
    if(linear&&linear.a!==0&&['sin','cos','tan'].includes(n.name)){
      const q=(linear.a*h+linear.b)/Math.PI,integer=x=>close(x,Math.round(x),1e-9);
      if(n.name==='sin'){if(integer(q))return{k:'odd',v:0};if(integer(q-.5))return{k:'even'};}
      if(n.name==='cos'){if(integer(q))return{k:'even'};if(integer(q-.5))return{k:'odd',v:0};}
      if(n.name==='tan'&&integer(q*2))return{k:'odd',v:0};
    }
    const a=parity(n.arg,h,p);if(!a)return null;if(a.k==='even'||a.k==='constant')return{k:'even'};
    if(a.k==='odd'&&close(a.v,0)){if(['sin','tan','asin','atan'].includes(n.name))return{k:'odd',v:0};if(['cos','abs'].includes(n.name))return{k:'even'};}return null;
  }
  if(n.type!=='binary')return null;
  const a=parity(n.left,h,p),b=parity(n.right,h,p);if(!a||!b)return null;
  const even=q=>q.k==='even'||q.k==='constant',odd=q=>q.k==='odd'&&close(q.v,0);
  if(n.op==='+'||n.op==='-'){const sign=n.op==='+'?1:-1;if(even(a)&&even(b))return{k:'even'};if(a.k==='odd'&&(b.k==='odd'||b.k==='constant'))return{k:'odd',v:a.v+sign*b.v};if(a.k==='constant'&&b.k==='odd')return{k:'odd',v:a.v+sign*b.v};}
  if(n.op==='*'||n.op==='/'){
    if(a.k==='constant'&&b.k==='odd'&&n.op==='*')return{k:'odd',v:a.v*b.v};
    if(b.k==='constant'&&a.k==='odd'&&(n.op==='*'||b.v!==0))return{k:'odd',v:n.op==='*'?a.v*b.v:a.v/b.v};
    if(even(a)&&even(b)||odd(a)&&odd(b))return{k:'even'};
    if(odd(a)&&even(b)||even(a)&&odd(b))return{k:'odd',v:0};
  }
  if(n.op==='^'&&b.k==='constant'){if(even(a))return{k:'even'};if(odd(a)&&Number.isInteger(b.v))return b.v%2===0?{k:'even'}:{k:'odd',v:0};}
  return null;
}
function candidates(ast,p){const found=[0];function walk(n){const poly=polynomial(n,p);if(poly?.length>=3)found.push(-poly.at(-2)/((poly.length-1)*poly.at(-1)));const a=affine(n,p);if(a?.a)found.push(-a.b/a.a);if(n.type==='call'&&['sin','cos','tan'].includes(n.name)){const a=affine(n.arg,p);if(a?.a){found.push(-a.b/a.a,(Math.PI/2-a.b)/a.a);}}if(n.arg)walk(n.arg);if(n.left)walk(n.left);if(n.right)walk(n.right);}walk(ast);const h=harmonic(ast,p);if(h?.w&&Math.hypot(h.s,h.c)>1e-12){const phase=Math.atan2(h.c,h.s);found.unshift(-phase/h.w,(Math.PI/2-phase)/h.w);}return found.filter((x,i,a)=>Number.isFinite(x)&&Math.abs(x)<1e7&&!a.slice(0,i).some(y=>close(x,y)));}
export function analyzeFunction(row,params={}){
  try{
    const fn=compile(row.expr),ast=fn.ast,domain=validateDomain(row.min,row.max),poly=polynomial(ast,params),wave=harmonic(ast,params),isConstant=poly?.length===1||constant(ast,params)!==null||(wave&&wave.s===0&&wave.c===0);
    if(isConstant){const restricted=Number.isFinite(domain[0])||Number.isFinite(domain[1]),bothFinite=Number.isFinite(domain[0])&&Number.isFinite(domain[1]),x=bothFinite?(domain[0]+domain[1])/2:0,y=fn(x,params),symmetric=!restricted||bothFinite;return{id:row.id,constant:true,period:null,axes:symmetric?[{x,step:null}]:[],centers:symmetric?[{x,y,step:null}]:[],restricted,note:restricted?'常函数已限制定义域；不作为全局周期函数。':'常函数没有最小正周期；此处给出对称对象的示例，任意 x = h 均为对称轴，(h, '+formatNumber(y)+') 均为对称中心。'};}
    const period=periodOf(ast,params).T,restricted=Number.isFinite(domain[0])||Number.isFinite(domain[1]),axes=[],centers=[];
    const symmetricDomain=h=>(domain[0]===-Infinity&&domain[1]===Infinity)||(Number.isFinite(domain[0])&&Number.isFinite(domain[1])&&close(domain[0]+domain[1],2*h));
    for(const x of candidates(ast,params)){
      if(!symmetricDomain(x))continue;const q=parity(ast,x,params);if(!q)continue;
      const list=q.k==='even'?axes:q.k==='odd'?centers:null;if(!list)continue;
      const step=period&&!restricted?period/2:null;
      if(list.some(a=>step?close((a.x-x)/step,Math.round((a.x-x)/step)):close(a.x,x)))continue;
      list.push({x,y:q.k==='odd'?q.v:undefined,step});
    }
    return{id:row.id,period:period&&Number.isFinite(period)&&period>0?period:null,axes:axes.slice(0,3),centers:centers.slice(0,3),restricted,constant:false,note:restricted?'定义域已限制：周期指原表达式，限域图像不视为全局周期函数。':''};
  }catch(e){return{id:row.id,error:e.message,period:null,axes:[],centers:[]};}
}
export function findIntersections(first,second,params,view){
  if(!first||!second||first.id===second.id)return{points:[],coincident:false};
  let f,g,d1,d2;try{f=compile(first.expr);g=compile(second.expr);d1=validateDomain(first.min,first.max);d2=validateDomain(second.min,second.max);}catch{return{points:[],coincident:false};}
  const lo=Math.max(view.xmin,d1[0],d2[0]),hi=Math.min(view.xmax,d1[1],d2[1]);if(lo>hi)return{points:[],coincident:false};
  const diff=x=>f(x,params)-g(x,params),points=[],count=1600,dx=(hi-lo)/count;
  let identical=0,finite=0;for(let i=0;i<37;i++){const x=lo+(hi-lo)*(i+.31)/37,a=f(x,params),b=g(x,params);if(Number.isFinite(a)&&Number.isFinite(b)){finite++;if(close(a,b,1e-12))identical++;}}
  if(finite>=30&&identical===finite)return{points:[],coincident:true};
  const accept=x=>{const a=f(x,params),b=g(x,params),scale=Math.max(1,Math.abs(a),Math.abs(b));if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>1e-10*scale||a<view.ymin-1e-8||a>view.ymax+1e-8||points.some(p=>Math.abs(p.x-x)<Math.max(1e-8,(hi-lo)*1e-7)))return;points.push({x,y:(a+b)/2});};
  let prevX=lo,prev=diff(lo),before=NaN;accept(lo);
  for(let i=1;i<=count&&points.length<100;i++){
    const x=i===count?hi:lo+i*dx,value=diff(x);
    if(Number.isFinite(prev)&&Number.isFinite(value)&&Math.sign(prev)!==Math.sign(value)){
      let a=prevX,b=x,fa=prev;for(let j=0;j<55;j++){const m=(a+b)/2,fm=diff(m);if(!Number.isFinite(fm))break;if(Math.sign(fm)===Math.sign(fa)){a=m;fa=fm;}else b=m;}accept((a+b)/2);
    }
    if(i>1&&Number.isFinite(before)&&Number.isFinite(prev)&&Number.isFinite(value)&&Math.abs(prev)<Math.abs(before)&&Math.abs(prev)<Math.abs(value)){
      let a=prevX-dx,b=x;const ratio=(Math.sqrt(5)-1)/2;let c=b-ratio*(b-a),d=a+ratio*(b-a),fc=Math.abs(diff(c)),fd=Math.abs(diff(d));for(let j=0;j<55;j++){if(fc<fd){b=d;d=c;fd=fc;c=b-ratio*(b-a);fc=Math.abs(diff(c));}else{a=c;c=d;fc=fd;d=a+ratio*(b-a);fd=Math.abs(diff(d));}}accept((a+b)/2);
    }
    before=prev;prev=value;prevX=x;
  }
  accept(hi);return{points:points.sort((a,b)=>a.x-b.x),coincident:false,capped:points.length>=100};
}
export function featuresFor(state){const valid=state.rows.filter(r=>r.visible&&r.expr.trim()).filter(r=>{try{compile(r.expr);validateDomain(r.min,r.max);return true;}catch{return false;}});const functions=valid.map(r=>({...analyzeFunction(r,state.params),row:r}));const selected=state.annotations?.pair||[];let first=valid.find(r=>r.id===selected[0])||valid[0],second=valid.find(r=>r.id===selected[1]&&r.id!==first?.id)||valid.find(r=>r.id!==first?.id);return{functions,pair:[first?.id,second?.id],intersection:findIntersections(first,second,state.params,state.view)};}
