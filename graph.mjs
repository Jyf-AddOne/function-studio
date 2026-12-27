import {compile,validateDomain} from './math.mjs';
export const escapeXML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const fmt=n=>Math.abs(n)<1e-10?'0':Number(n.toPrecision(6)).toString();
function stepFor(span,pixels){const raw=span/Math.max(2,pixels/75),p=10**Math.floor(Math.log10(raw)),n=raw/p;return(n<=1?1:n<=2?2:n<=5?5:10)*p;}
export function prepareRows(rows){return rows.map(r=>{try{const fn=compile(r.expr),domain=validateDomain(r.min,r.max);return{...r,fn,domain};}catch(e){return{...r,error:e.message};}});}
export function graphSVG(state,width,height,{transparent=false,title='',legend=false,exporting=false}={}){
  const rows=prepareRows(state.rows).filter(r=>r.visible&&!r.error);
  const v=state.view,margin=exporting?44:28,top=title?58:20,bottom=legend?Math.ceil(rows.length/2)*25+26:30;
  const plot={x:margin,y:top,w:width-margin-20,h:height-top-bottom};
  const sx=x=>plot.x+(x-v.xmin)/(v.xmax-v.xmin)*plot.w,sy=y=>plot.y+(v.ymax-y)/(v.ymax-v.ymin)*plot.h;
  const elements=[],grid=[],labels=[],curves=[];const font='Georgia, Times New Roman, serif';
  if(!transparent)elements.push(`<rect width="${width}" height="${height}" fill="white"/>`);
  if(title)elements.push(`<text x="${width/2}" y="30" text-anchor="middle" font-size="20" fill="#172e34" font-family="sans-serif">${escapeXML(title)}</text>`);
  const xt=stepFor(v.xmax-v.xmin,plot.w),yt=stepFor(v.ymax-v.ymin,plot.h);
  const axisX=Math.max(plot.x,Math.min(plot.x+plot.w,sx(0))),axisY=Math.max(plot.y,Math.min(plot.y+plot.h,sy(0)));
  for(let n=Math.ceil(v.xmin/xt);n<=Math.floor(v.xmax/xt)&&n<Math.ceil(v.xmin/xt)+100;n++){
    const value=n*xt,x=sx(value);
    if(state.grid)grid.push(`<path d="M${x.toFixed(2)},${plot.y}v${plot.h}"/>`);
    if(state.axes&&value!==0){labels.push(`<path d="M${x.toFixed(2)},${axisY-3}v6" stroke="#687b82"/><text x="${x.toFixed(2)}" y="${Math.min(height-8,axisY+19)}" text-anchor="middle">${fmt(value)}</text>`);}
  }
  for(let n=Math.ceil(v.ymin/yt);n<=Math.floor(v.ymax/yt)&&n<Math.ceil(v.ymin/yt)+100;n++){
    const value=n*yt,y=sy(value);
    if(state.grid)grid.push(`<path d="M${plot.x},${y.toFixed(2)}h${plot.w}"/>`);
    if(state.axes&&value!==0)labels.push(`<path d="M${axisX-3},${y.toFixed(2)}h6" stroke="#687b82"/><text x="${axisX-9}" y="${y+5}" text-anchor="end">${fmt(value)}</text>`);
  }
  elements.push(`<g fill="none" stroke="#e8edf0" stroke-width="1">${grid.join('')}</g>`);
  if(state.axes){
    if(v.ymin<=0&&v.ymax>=0)elements.push(`<path d="M${plot.x},${axisY}H${plot.x+plot.w}" stroke="#73848b"/><path d="M${plot.x+plot.w-7},${axisY-4}l7,4 -7,4" fill="none" stroke="#73848b"/><text x="${plot.x+plot.w-5}" y="${Math.max(plot.y+16,axisY-10)}" font-family="${font}" font-size="18" font-style="italic" fill="#43575e">x</text>`);
    if(v.xmin<=0&&v.xmax>=0)elements.push(`<path d="M${axisX},${plot.y+plot.h}V${plot.y}" stroke="#73848b"/><path d="M${axisX-4},${plot.y+7}l4,-7 4,7" fill="none" stroke="#73848b"/><text x="${Math.min(width-16,axisX+12)}" y="${plot.y+10}" font-family="${font}" font-size="18" font-style="italic" fill="#43575e">y</text>`);
    elements.push(`<g fill="#718087" font-family="${font}" font-size="${exporting?15:13}">${labels.join('')}${v.xmin<=0&&v.xmax>=0&&v.ymin<=0&&v.ymax>=0?`<text x="${axisX-13}" y="${axisY+18}">O</text>`:''}</g>`);
  }
  for(const row of rows){
    let path='',last=null;const lo=Math.max(v.xmin,row.domain[0]),hi=Math.min(v.xmax,row.domain[1]);
    const count=Math.max(500,Math.min(5000,Math.ceil(plot.w*2))); const evaluate=x=>row.fn(x,state.params);
    if(lo>=hi)continue;
    for(let i=0;i<=count;i++){
      const x=lo+(hi-lo)*i/count,y=evaluate(x),px=sx(x),py=sy(y);
      if(!Number.isFinite(y)||Math.abs(py)>height*50){last=null;continue;}
      let connect=!!last;
      if(last){const mid=evaluate((x+last.x)/2),midY=sy(mid);if(!Number.isFinite(mid)||Math.abs(py-last.py)>plot.h*1.5||Math.abs(midY-(py+last.py)/2)>8)connect=false;}
      path+=`${connect?'L':'M'}${px.toFixed(2)},${py.toFixed(2)}`;last={x,py};
    }
    curves.push(`<path d="${path}" fill="none" stroke="${/^#[\da-f]{6}$/i.test(row.color)?row.color:'#147d79'}" stroke-width="${state.lineWidth||2.5}" stroke-linejoin="round" stroke-linecap="round" ${row.dashed?'stroke-dasharray="8 6"':''}/>`);
  }
  elements.push(`<defs><clipPath id="plotClip"><rect x="${plot.x}" y="${plot.y}" width="${plot.w}" height="${plot.h}"/></clipPath></defs><g clip-path="url(#plotClip)">${curves.join('')}</g>`);
  if(legend){rows.forEach((row,i)=>{const x=margin+(i%2)*(width-margin-20)/2,y=height-bottom+34+Math.floor(i/2)*25;const expr=row.expr.length>43?row.expr.slice(0,40)+'…':row.expr;elements.push(`<path d="M${x},${y-5}h18" stroke="${/^#[\da-f]{6}$/i.test(row.color)?row.color:'#147d79'}" stroke-width="3"/><text x="${x+27}" y="${y}" fill="#43575e" font-size="14" font-family="sans-serif">${escapeXML('y = '+expr)}</text>`);});}
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="函数图像"><title>函数图像</title>${elements.join('')}</svg>`;
}
