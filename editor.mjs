// Pure text operations for the on-screen math keyboard.
const templates=new Set(['sin','cos','tan','asin','acos','atan','sqrt','abs','ln','log','exp','floor','ceil']);
const beforeAtom=c=>/[0-9xabc eπΠ)]/.test(c||'')&&c!==' ';
const afterAtom=c=>/[0-9xabceπΠ(]/.test(c||'');
export function editExpression(value,start,end,key){
  start=Math.max(0,Math.min(value.length,start??value.length));end=Math.max(start,Math.min(value.length,end??start));
  if(key==='left'||key==='right'||key==='home'||key==='end'){const pos=key==='home'?0:key==='end'?value.length:key==='left'?Math.max(0,start-Number(start===end)):Math.min(value.length,end+Number(start===end));return{value,start:pos,end:pos};}
  if(key==='clear')return{value:'',start:0,end:0};
  if(key==='backspace'){if(start===end){if(start>0&&value[start-1]==='('&&value[start]===')'){start--;end++;}else start=Math.max(0,start-1);}return{value:value.slice(0,start)+value.slice(end),start,end:start};}
  const selected=value.slice(start,end),before=value[start-1],after=value[end];let insertion=key,offset=key.length,selectionEnd=null,atom=false;
  if(templates.has(key)){insertion=`${key}(${selected})`;offset=key.length+1;selectionEnd=selected?insertion.length-1:offset;atom=true;}
  else if(key==='('){insertion=`(${selected})`;offset=1;selectionEnd=selected?insertion.length-1:offset;atom=true;}
  else if(key===')'&&!selected&&after===')')return{value,start:start+1,end:start+1};
  else if(key==='square'||key==='power'){
    const base=selected?`(${selected})`:beforeAtom(before)?'':'x';insertion=base+(key==='square'?'^2':'^()');offset=insertion.length-(key==='power'?1:0);atom=!!base;
  }else if(key==='fraction'){insertion=selected?`(${selected})/()`:'()/()';offset=selected?insertion.length-1:1;atom=true;}
  else if(['x','π','Π','e','a','b','c'].includes(key)){insertion=key==='Π'?'π':key;offset=insertion.length;atom=true;}
  let prefix='';if(atom&&beforeAtom(before))prefix='*';
  if(/^\d$/.test(key)&&/[xabceπΠ)]/.test(before||''))prefix='*';
  const suffix=atom&&afterAtom(after)?'*':'';const text=prefix+insertion+suffix;
  return{value:value.slice(0,start)+text+value.slice(end),start:start+prefix.length+offset,end:start+prefix.length+(selectionEnd??offset)};
}
