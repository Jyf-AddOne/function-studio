export function periodView(T,count,previous,{autoY=true,fn=null,params={},domain=[-Infinity,Infinity]}={}){
  if(!Number.isFinite(T)||T<=0)throw Error('请先选择已识别的周期函数');
  if(!Number.isFinite(count)||count<.1||count>100)throw Error('周期数需要在 0.1 到 100 之间');
  const half=T*count/2;if(half<5e-7||half>1e7)throw Error('当前周期和周期数超出可显示范围');
  const view={xmin:-half,xmax:half,ymin:previous.ymin,ymax:previous.ymax};
  if(autoY&&fn){const values=[],samples=Math.max(360,Math.min(2160,Math.ceil(count*180)));for(let i=0;i<samples;i++){const x=-half+(i+.5)*2*half/samples;if(x<domain[0]||x>domain[1])continue;const y=fn(x,params);if(Number.isFinite(y)&&Math.abs(y)<1e7)values.push(y);}if(values.length>10){values.sort((a,b)=>a-b);const lo=values[Math.floor((values.length-1)*.02)],hi=values[Math.ceil((values.length-1)*.98)],pad=Math.max((hi-lo)*.15,1e-6);view.ymin=Math.max(-1e7,lo-pad);view.ymax=Math.min(1e7,hi+pad);}}
  return view;
}
