// node cap.mjs outdir fps part parts   |   node cap.mjs outdir 1.5,3,7.2   (test frames)
import {spawn} from 'node:child_process';import {writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';
const [out,a,part,parts]=process.argv.slice(2),PAGE=process.env.PAGE||'film.html';mkdirSync(out,{recursive:true});
const c=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+mkdtempSync(tmpdir()+'/cap'),'--allow-file-access-from-files','--hide-scrollbars','about:blank'],{stdio:['ignore','ignore','pipe']});
const url=await new Promise(r=>{let b='';c.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\/\/\S+/);if(m)r(m[0])})});
const tg=(await (await fetch(`http://127.0.0.1:${new URL(url).port}/json`)).json()).find(x=>x.type=='page');
const ws=new WebSocket(tg.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const p={};
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)p[m.id](m.result||m.error);else if(m.method=='Runtime.exceptionThrown')console.log('PAGE ERROR',m.params.exceptionDetails.exception?.description)};
const s=(method,params={})=>new Promise(a=>{p[++id]=a;ws.send(JSON.stringify({id,method,params}))});
try{await s('Runtime.enable');await s('Emulation.setDeviceMetricsOverride',{width:+(process.env.W||886),height:1920,deviceScaleFactor:process.env.W?1.5:2,mobile:false});await s('Page.navigate',{url:'file://'+process.cwd()+'/'+PAGE+(process.env.Q||'')});
let ok=0;for(let i=0;i<500&&!ok;i++){await new Promise(r=>setTimeout(r,100));ok=(await s('Runtime.evaluate',{expression:'window.ready===true'})).result?.value}if(!ok)throw Error('page not ready');
const shot=async(t,n)=>{const r=await s('Runtime.evaluate',{expression:`render(${t})`});if(r.exceptionDetails)throw Error(t+' '+r.exceptionDetails.exception.description);const g=await s('Page.captureScreenshot',{format:'jpeg',quality:95});writeFileSync(`${out}/${n}.jpg`,Buffer.from(g.data,'base64'))};
const t0=Date.now();let n=0;if(!parts){for(const t of a.split(',')){await shot(+t,'t'+(+t).toFixed(2).padStart(5,'0'));n++}}
else{const E=(await s('Runtime.evaluate',{expression:'END'})).result.value,N=Math.round(E*a);for(let i=+part;i<N;i+=+parts){await shot(i/a,String(i).padStart(5,'0'));n++}}
console.log(n,'frames',((Date.now()-t0)/n).toFixed(0),'ms each')}catch(e){console.log('FAIL',e.message);process.exitCode=1}finally{c.kill()}process.exit()
