import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
// These small first-party modules have unique top-level declarations. Keeping them
// in one isolated classic script removes the runtime module download dependency.
const modules=['math.mjs','analysis.mjs','graph.mjs','editor.mjs','range.mjs','app.mjs'];
const parts=await Promise.all(modules.map(async name=>{const source=await readFile(new URL(name,import.meta.url),'utf8');return `// ${name}\n`+source.replace(/^import\s+[^\n]+;\s*$/gm,'').replace(/^export\s+/gm,'');}));
const bundle='(function(){\n"use strict";\n'+parts.join('\n\n')+'\n})();';
new Script(bundle,{filename:'function-studio.bundle.js'});
const css=await readFile(new URL('styles.css',import.meta.url),'utf8');
const template=await readFile(new URL('index.source.html',import.meta.url),'utf8');
const version=createHash('sha256').update(bundle).update(css).update(template).digest('hex').slice(0,12);
const bootstrap=`(function(){
var ready=false,notice=document.getElementById('startupNotice'),message=document.getElementById('startupMessage'),reload=document.getElementById('startupReload');
function report(text){if(ready)return;notice.hidden=false;notice.setAttribute('data-state','error');message.textContent=text;}
reload.href=location.pathname+'?v=${version}'+location.hash;
reload.onclick=function(){this.href=location.pathname+'?v=${version}-'+Date.now()+location.hash;};
window.functionStudioReady=function(){ready=true;window.functionStudioIsReady=true;notice.hidden=true;document.body.setAttribute('data-app-state','ready');clearTimeout(timeout);};
window.addEventListener('error',function(){report('绘图工具未能启动，请点击重新加载；如仍失败，请尝试新版 Chrome 或 Edge。');});
window.addEventListener('unhandledrejection',function(){report('绘图工具未能完成加载，请点击重新加载。');});
document.addEventListener('click',function(event){var el=event.target;while(el&&el!==document.body){if(el.tagName==='BUTTON'&&!ready){report('绘图工具尚未准备好，请点击重新加载。');break;}el=el.parentNode;}},true);
if(!Object.hasOwn)Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
if(!Array.prototype.at)Object.defineProperty(Array.prototype,'at',{value:function(index){index=Math.trunc(index)||0;if(index<0)index+=this.length;return this[index];},configurable:true,writable:true});
var timeout=setTimeout(function(){report('加载时间较长，请点击重新加载后再试。');},10000);
})();`;
new Script(bootstrap,{filename:'startup.js'});
const bootHTML='<div id="startupNotice" class="startup-notice" role="status"><span id="startupMessage">正在准备绘图工具…</span><a id="startupReload" href="./?v='+version+'">重新加载</a></div><noscript><div class="startup-notice">浏览器禁用了 JavaScript，请允许本网站运行 JavaScript 后重新加载。</div></noscript><script>'+bootstrap+'</script>';
let html=template;
const styleTag=/<link rel="stylesheet" href="\.\/styles\.css[^\"]*">/;
const scriptTag=/<script type="module" src="\.\/app\.mjs[^\"]*"><\/script>/;
if(!styleTag.test(html)||!scriptTag.test(html))throw Error('Source HTML is missing the expected application entries');
html=html.replace('<body>','<body data-app-state="loading">'+bootHTML).replace(styleTag,()=>'<style>'+css.replace(/<\/style/gi,'<\\/style')+'</style>').replace(scriptTag,()=>'<script>'+bundle.replace(/<\/script/gi,'<\\/script')+'</script>');
html=html.replace('</head>','<meta name="app-version" content="'+version+'"></head>');
await writeFile(new URL('index.html',import.meta.url),html);
console.log(JSON.stringify({version,modules:modules.length,externalApplicationScripts:0,bytes:Buffer.byteLength(html)}));
