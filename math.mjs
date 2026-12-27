// A bounded expression parser. User input is never executed as JavaScript.
const functions = {sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,sqrt:Math.sqrt,abs:Math.abs,ln:Math.log,log:Math.log10,exp:Math.exp,floor:Math.floor,ceil:Math.ceil};
export function parseExpression(source) {
  let text=String(source).trim().replace(/^(?:y|f\(x\))\s*=/i,'').replace(/[πΠ]/g,'pi').replace(/×|·/g,'*').replace(/÷/g,'/').replace(/−|–/g,'-').replace(/²/g,'^2').replace(/³/g,'^3').replace(/（/g,'(').replace(/）/g,')').replace(/\*\*/g,'^');
  if(!text) throw Error('请输入函数表达式');
  if(text.length>250) throw Error('表达式过长，请控制在 250 个字符内');
  const tokens=[]; let i=0;
  while(i<text.length){
    const s=text.slice(i); const whitespace=s.match(/^\s+/); if(whitespace){i+=whitespace[0].length;continue;}
    const n=s.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/); if(n){tokens.push({t:'num',v:Number(n[0])});i+=n[0].length;continue;}
    const name=s.match(/^[a-zA-Z]+/); if(name){const v=name[0].toLowerCase(); if(v==='pi'||Object.hasOwn(functions,v)||['x','a','b','c','e'].includes(v)) tokens.push({t:'name',v}); else if(/^[xabce]+$/.test(v)) for(const char of v) tokens.push({t:'name',v:char}); else throw Error(`无法识别“${name[0]}”，请查看输入帮助`); i+=name[0].length;continue;}
    if('+-*/^()'.includes(s[0])){tokens.push({t:s[0]});i++;continue;}
    throw Error(`不支持符号“${s[0]}”`);
  }
  tokens.push({t:'end'}); let pos=0;
  const peek=()=>tokens[pos]; const take=()=>tokens[pos++];
  function expression(min=0,depth=0){
    if(depth>60) throw Error('括号嵌套过多');
    let token=take(),left;
    if(token.t==='num')left={type:'number',value:token.v};
    else if(token.t==='+'||token.t==='-'){const node=expression(25,depth+1);left=token.t==='-'?{type:'negate',arg:node}:node;}
    else if(token.t==='('){left=expression(0,depth+1);if(take().t!==')')throw Error('缺少右括号 )');}
    else if(token.t==='name'){
      if(Object.hasOwn(functions,token.v)){if(take().t!=='(')throw Error(`${token.v} 后需要括号，例如 ${token.v}(x)`);const node=expression(0,depth+1);if(take().t!==')')throw Error('缺少右括号 )');left={type:'call',name:token.v,arg:node};}
      else if(token.v==='pi')left={type:'number',value:Math.PI};else if(token.v==='e')left={type:'number',value:Math.E};else left={type:'variable',name:token.v};
    }else throw Error('表达式不完整，请检查运算符和括号');
    while(true){
      let op=peek().t;const implicit=op==='num'||op==='name'||op==='(';if(implicit)op='*';
      const bp={'+':10,'-':10,'*':20,'/':20,'^':30}[op];if(bp===undefined||bp<min)break;
      if(!implicit)take();const right=expression(op==='^'?bp:bp+1,depth+1);left={type:'binary',op,left,right};
    }return left;
  }
  const result=expression();if(peek().t!=='end')throw Error('有多余的括号或符号');
  return result;
}
export function evaluateAST(node,x=0,params={}){
  if(node.type==='number')return node.value;
  if(node.type==='variable')return node.name==='x'?x:params[node.name]??0;
  if(node.type==='negate')return -evaluateAST(node.arg,x,params);
  if(node.type==='call')return functions[node.name](evaluateAST(node.arg,x,params));
  const a=evaluateAST(node.left,x,params),b=evaluateAST(node.right,x,params);
  return node.op==='+'?a+b:node.op==='-'?a-b:node.op==='*'?a*b:node.op==='/'?a/b:a**b;
}
export function compile(source){
  const ast=parseExpression(source);
  function build(node){if(node.type==='number')return()=>node.value;if(node.type==='variable')return node.name==='x'?x=>x:(x,p)=>p[node.name]??0;if(node.type==='negate'){const a=build(node.arg);return(x,p)=>-a(x,p);}if(node.type==='call'){const a=build(node.arg);return(x,p)=>functions[node.name](a(x,p));}const a=build(node.left),b=build(node.right);return node.op==='+'?(x,p)=>a(x,p)+b(x,p):node.op==='-'?(x,p)=>a(x,p)-b(x,p):node.op==='*'?(x,p)=>a(x,p)*b(x,p):node.op==='/'?(x,p)=>a(x,p)/b(x,p):(x,p)=>a(x,p)**b(x,p);}
  const fn=build(ast),result=(x,params={})=>fn(x,params);result.ast=ast;return result;
}
export function scalar(source){const ast=parseExpression(source);function hasVariable(n){return n.type==='variable'||(n.arg&&hasVariable(n.arg))||(n.left&&hasVariable(n.left))||(n.right&&hasVariable(n.right));}if(hasVariable(ast))throw Error('坐标范围只接受数字或 pi 表达式');const n=evaluateAST(ast);if(!Number.isFinite(n))throw Error('请输入有限数值');return n;}
export function validateDomain(min,max){
  const a=String(min??'').trim()===''?-Infinity:Number(min),b=String(max??'').trim()===''?Infinity:Number(max);
  if(Number.isNaN(a)||Number.isNaN(b)||a>=b)throw Error('定义域下限必须小于上限');return [a,b];
}
