const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const wait=ms=>new Promise(r=>setTimeout(r,ms));

const assert=(ok,what)=>{if(!ok)throw Error(what)};
const launches=[];
const issues=[];
const {createHash, randomBytes}=require('node:crypto');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'flick-benchmark-'));
const out=path.join(root,'downloads');
fs.mkdirSync(out);
const options=Object.fromEntries(process.argv.slice(2).map(arg=>arg.replace(/^--/,'').split('=')));
const sizes=(options.sizes||'1,10,100,500').split(',').map(Number);
const {tuning}=require('../static/js/file-wire.mjs');
const frame=Number(options.frame||tuning.frame), high=Number(options.high||tuning.high), low=Number(options.low||tuning.low);
const sample=randomBytes(1000000);
let posts=0, httpBytes=0, maxBody=0, pagesOpened=[];
let rejections=0;
function fixture(bytes,index=0){
    const name='synthetic-'+index+'.bin', file=path.join(root,name);
    const fd=fs.openSync(file,'w'), hash=createHash('sha256');
    try {
        for(let left=bytes;left>0;left-=sample.length){
            const block=sample.subarray(0,left);
            fs.writeFileSync(fd,block);
            hash.update(block);
        }
    } finally {fs.closeSync(fd)}
    return {file,bytes,name,digest:hash.digest('hex')};
}

async function compare(item){
    const file=path.join(out,item.name);
    for(let i=0;i<400;i++){
        if(fs.statSync(file,{throwIfNoEntry:false})?.size===item.bytes)break;
        await wait(100);
    }
    assert(fs.statSync(file,{throwIfNoEntry:false})?.size===item.bytes,'download size');
    const fd=fs.openSync(file,'r'),hash=createHash('sha256'),buf=Buffer.alloc(sample.length);
    try {
        for(let left=item.bytes;left>0;left-=sample.length){
            const len=Math.min(left,sample.length);
            assert(fs.readSync(fd,buf,0,len)===len && buf.subarray(0,len).equals(sample.subarray(0,len)),'byte equality');
            hash.update(buf.subarray(0,len));
        }
    } finally {fs.closeSync(fd)}
    assert(hash.digest('hex')===item.digest,'independent downloaded SHA-256');
    fs.unlinkSync(file);
}

async function page(edge=false){
const tmp=fs.mkdtempSync(path.join(root,'profile-'));
const browser=spawn(edge?'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe':'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-background-networking','--disable-sync','--disable-extensions','--disable-gpu','--no-default-browser-check','--no-first-run','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+tmp,'about:blank'],{stdio:'ignore',windowsHide:true});

  let ws,call;
  browser.on('error',()=>issues.push('browser launch'));
  launches.push(async()=>{if(call&&ws.readyState===1)await call("Browser.close").catch(()=>{});if(ws)ws.close();await wait(300);if(browser.exitCode===null)browser.kill()});
  const p=path.join(tmp,'DevToolsActivePort');
  for(let i=0;i<90&&!fs.existsSync(p);i++)await wait(100);
  const port=parseInt(fs.readFileSync(p,'utf8'),10);
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(pages.find(t=>t.url==='about:blank').webSocketDebuggerUrl);
  await new Promise((yes,no)=>{ws.onopen=yes;ws.onerror=no});
  const pending=new Map(), modules=new Map();let n=0;
  let chooser;
  ws.onmessage=e=>{
    const msg=JSON.parse(e.data);
    if(msg.method==='Page.fileChooserOpened')chooser=msg.params;
    if(msg.method==='Runtime.exceptionThrown')issues.push('page exception line '+msg.params.exceptionDetails.lineNumber);
    if(msg.method==='Network.loadingFailed')issues.push('load failed '+msg.params.type+' '+(modules.get(msg.params.requestId)||'')+' '+msg.params.errorText);
    if(msg.method==='Network.responseReceived'&&msg.params.response.status>=400){
      const res=msg.params.response;
      if(options.stale && res.status===403 && /^\/api\/pairing\/(create|nearby|current)\/$/.test(new URL(res.url).pathname)) rejections++;
      else issues.push('HTTP '+res.status+' '+msg.params.type);
    }
    if(msg.method==='Network.requestWillBeSent'){
      const req=msg.params.request,url=new URL(req.url);
      if(/^\/static\/[\w/.-]+\.m?js$/.test(url.pathname)) modules.set(msg.params.requestId,url.pathname);
      if(url.protocol.startsWith('http') && url.hostname!=='127.0.0.1')issues.push('external HTTP');
      if(req.method==='POST'){
        modules.set(msg.params.requestId,url.pathname.includes('/signaling/')?'signaling':'pairing');
        posts++;
        const body=req.postData||'';
        const bytes=Buffer.byteLength(body);
        httpBytes+=bytes;
        maxBody=Math.max(maxBody,bytes);
        if(!url.pathname.startsWith('/api/pairing/') || !body.startsWith('{') || /synthetic-|TRANSFER|THROW|FLIGHT|FILE_END|octet-stream/.test(body) || bytes>65536)issues.push('unexpected HTTP body');
      }else if(req.hasPostData)issues.push('unexpected request data');
    }
    if(pending.has(msg.id)){const cb=pending.get(msg.id);pending.delete(msg.id);cb(msg)}
  };
  call=(method,params={})=>new Promise((yes,no)=>{const id=++n;const timer=setTimeout(()=>no(Error('timeout '+method)),8500);pending.set(id,r=>{clearTimeout(timer);r.error?no(Error(method)):yes(r.result)});ws.send(JSON.stringify({method,params,id}))});
  const read=async expression=>{const res=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(res.exceptionDetails)throw Error('page script line '+res.exceptionDetails.lineNumber);return res.result.value};
  const until=async(expr,label)=>{for(let i=0;i<325;i++){if(await read(expr))return;await wait(70)}throw Error(label)};
  await call('Runtime.enable');await call('Network.enable');await call('Page.enable');

  await call('Performance.enable');
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:out});
  const metrics=async()=>Object.fromEntries((await call('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  async function browse(files){
      chooser=null;
      await call('Page.setInterceptFileChooserDialog',{enabled:true});
      await call('Runtime.evaluate',{expression:"document.querySelector('#browse').click()",userGesture:true});
      for(let i=0;i<50 && !chooser;i++)await wait(20);
      assert(chooser?.mode==='selectMultiple' && chooser.backendNodeId,'Browse files opens the multiple file picker');
      await call('DOM.setFileInputFiles',{backendNodeId:chooser.backendNodeId,files});
  }
  const client={read,until,call,metrics,browse};
  pagesOpened.push(client);
  return client;
}
const py=`
import os, threading,sys
os.environ['DB_NAME']='test_flick_share_db'
os.environ['ALLOWED_HOSTS']='127.0.0.1'
os.environ['PAIRING_LAN_HOST']='${options.quick?"127.0.0.1":""}'
os.environ['DEBUG']='False'
os.environ['DJANGO_SETTINGS_MODULE']='config.settings'
from django.core.wsgi import get_wsgi_application
from django.contrib.staticfiles.handlers import StaticFilesHandler
from django.db import connection
from wsgiref.simple_server import make_server,WSGIRequestHandler, WSGIServer
from socketserver import ThreadingMixIn
class Threaded(ThreadingMixIn, WSGIServer):
    request_queue_size=64
    daemon_threads=True
django_app=StaticFilesHandler(get_wsgi_application())
def app(env,start):
    if env.get("REQUEST_METHOD")=="POST":
        assert env["PATH_INFO"].startswith("/api/pairing/")
        assert env.get("CONTENT_TYPE","").startswith("application/json")
        assert int(env.get("CONTENT_LENGTH","0"))<=65536
    return django_app(env,start)
assert connection.settings_dict["HOST"] in ["127.0.0.1","localhost"] and connection.settings_dict["NAME"] == "test_flick_share_db"
with connection.cursor() as c:
    c.execute("select current_database()='test_flick_share_db',count(*) from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid()")
    assert c.fetchone()==(True,0)
connection.close()
class Quiet(WSGIRequestHandler):
    def log_message(self,*args): pass
server=make_server("127.0.0.1",0,app,server_class=Threaded,handler_class=Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
print(server.server_port,flush=True)
sys.stdin.readline()
server.shutdown()
server.server_close()
`;
const server=spawn('.\\.venv\\Scripts\\python.exe',['-B','-c',py],{windowsHide:true,stdio:['pipe','pipe','ignore']});
(async()=>{
  assert(sizes.length<=12 && sizes.every(n=>Number.isInteger(n)&&n>=1&&n<=512),'size outside caps');
  const port=await new Promise((resolve,reject)=>{server.stdout.once('data',d=>resolve(Number(d.toString().trim())));server.once('exit',()=>reject(Error('test database preflight or start failed')))});
  assert(Number.isInteger(port)&&port>1024,'test port');
  const base='http://127.0.0.1:'+port;

  const [receiver,sender]=await Promise.all([page(options.receiver==='edge'),page()]);
  console.log('Chrome sender / receiver, versions',...(await Promise.all([sender,receiver].map(async c=>(await c.call('Browser.getVersion')).product))),options.receiver==='edge'?'Edge':'Chrome');
  if(options.suite || options.quick)for(const client of [sender,receiver]){
      await client.call('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:false});
  }
  const harness=`
  if(${!!options.stale} && location.hostname==='127.0.0.1')document.cookie='csrftoken=; Max-Age=0; Path=/';
  window.trace=[];
  const traceEvent=kind=>{
      trace.push([Math.round(performance.now()),kind]);
      if(trace.length>25)trace.shift();
  };
  document.addEventListener('DOMContentLoaded',()=>{
      const el=document.getElementById('connection');
      let last;
      new MutationObserver(()=>{
          if(last!==el.dataset.state) traceEvent(last=el.dataset.state);
      }).observe(el,{attributes:true,attributeFilter:['data-state']});
  });
  window.testInfo={pcs:0,frames:0,payload:0,maxQueue:0,progress:0,invalid:false};
  window.saveRequests=0;
  document.addEventListener('click',event=>{
      if(event.target.matches('a[download]') && event.target.protocol==='blob:')saveRequests++;
  },true);
  window.visual={};
  document.addEventListener('flick:animation',({detail:d})=>{
      visual[d.type]=d;
      if(d.type==='entry' || d.type==='frames' || d.type==='landed'){
          const rect=document.querySelector('.flight-card').getBoundingClientRect();
          if(d.type==='entry') visual.below=rect.top>innerHeight;
          if(d.type==='frames' && !d.entry) visual.above=rect.bottom<0;
          if(d.type==='landed'){
              const target=document.querySelector('.flight-target').getBoundingClientRect();
              visual.centered=Math.abs(rect.x+rect.width/2-target.x-target.width/2)<2 &&
                  Math.abs(rect.y+rect.height/2-target.y-target.height/2)<2;
          }
      }
  });
  const original=RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send=function(value){
      if(typeof value==='string'){
          const msg=JSON.parse(value);
          if(msg.type==='TRANSFER' && ['THROW','THROW_ACK','FLIGHT'].includes(msg.payload.op)){
              if(this.label!=='flickshare-control-v1')testInfo.invalid=true;
              visual[msg.payload.op]=msg.payload.flight;
          }
          traceEvent(msg.type==='TRANSFER'?msg.payload.op:msg.type);
      }
      if(value instanceof ArrayBuffer){
          if(this.label!=='flickshare-file-v1')testInfo.invalid=true;
          testInfo.frames++;
          testInfo.payload+=value.byteLength-48;
          window.binaryChannel=this;
          // Fault injection for one generated sample only. The source hash stays intact.
          if(testInfo.damageNext){
              testInfo.damageNext=false;
              new Uint8Array(value)[48]^=1;
          }
      }
      const result=original.call(this,value);
      if(value instanceof ArrayBuffer) testInfo.maxQueue=Math.max(testInfo.maxQueue,this.bufferedAmount);
      return result;
  };
  const Native=window.RTCPeerConnection;
  window.RTCPeerConnection=class extends Native {
      constructor(...args){
          super(...args); testInfo.pcs++;
          this.addEventListener('connectionstatechange',()=>traceEvent(this.connectionState));
          this.addEventListener('iceconnectionstatechange',()=>traceEvent(this.iceConnectionState));
          this.addEventListener('datachannel',event=>this.watch(event.channel));
      }
      watch(dc){
          dc.addEventListener('close',()=>traceEvent('channel closed'));
          dc.addEventListener('error',()=>traceEvent('channel error'));
          return dc;
      }
      createDataChannel(...args){return this.watch(super.createDataChannel(...args))}
  };
  document.addEventListener('flick:transfer',({detail:d})=>{
      if(d.type==='offered') {testInfo.last=0;testInfo.progress=0;testInfo.complete=null;window.visual={}}
      if(d.type==='progress'){
          if(d.confirmed<testInfo.last || d.confirmed>d.total || d.percent===100) testInfo.invalid=true;
          testInfo.last=d.confirmed;
          if(d.percent>0 && d.percent<100) testInfo.progress++;
      }
      if(d.type==='completed') testInfo.complete=d;
      if(d.type==='verifying') queueMicrotask(()=>{
          if(document.querySelector('#transfer').dataset.state==='VERIFYING' &&
             !document.querySelector('#tx-files button')) testInfo.verificationVisible=true;
      });
      if(d.type==='progress') queueMicrotask(()=>{
          const meter=document.querySelector('#tx-meter progress');
          if(meter.value>0 && meter.value<100 && document.querySelector('#tx-percent').textContent===meter.value+'%')
              testInfo.meterUsed=true;
          if(d.eta>0 && document.querySelector('#tx-eta').textContent!=='—' &&
             document.querySelector('#tx-rate').textContent.endsWith('MB/s'))testInfo.timingVisible=true;
      });
  });
  `;
  for(const client of [receiver,sender]) await client.call('Page.addScriptToEvaluateOnNewDocument',{source:harness});
  if(options.simulate || options.deny) await sender.call('Page.addScriptToEvaluateOnNewDocument',{source:`
      window.promptCount=0;
      Object.defineProperty(window,'DeviceMotionEvent',{configurable:true,value:class {
          static requestPermission(){window.promptCount++;return Promise.resolve('${options.deny?'denied':'granted'}')}
      }});
  `});
  await receiver.call('Page.navigate',{url:base+'/receive/'});
  await sender.call('Page.navigate',{url:base+'/send/'});
  await receiver.until("document.querySelector('#create') && !document.querySelector('#create').disabled","create ready");
  await sender.until("document.querySelector('#join') && !document.querySelector('#join').disabled","join ready");
  const pickerHidden = `document.querySelector('#sender-files').hidden &&
      !document.querySelector('#browse').getClientRects().length &&
      document.querySelector('#browse').disabled && document.querySelector('#picker').disabled &&
      document.querySelector('#send-heading').textContent==='Connect a device'`;
  const canBrowse = `document.querySelector('#browse').getClientRects().length>0 &&
      !document.querySelector('#browse').disabled && !document.querySelector('#picker').disabled &&
      document.querySelector('#send-heading').textContent==='Send files'`;
  assert(await sender.read(pickerHidden+" && !document.querySelector('#sender-setup').hidden"),'connect first');
  await sender.read(`(()=>{
      const dataTransfer=new DataTransfer();
      dataTransfer.items.add(new File(['x'],'sample.txt'));
      document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
  })()`);
  assert(await sender.read("!document.querySelector('#files').childElementCount"),'drop ignored before connection');
  assert(await sender.read("!document.querySelector('#throw-now, #motion-arm, #motion-practice')"),'no extra motion step');
  if(options.simulate || options.deny) assert(await sender.read("promptCount===0"),'no permission on load');
  for(const client of [receiver,sender]) {
    assert(await client.read("(async()=>{const entry=document.querySelector('script[src$=\"/js/pairing.js\"]');const m=await import(new URL('file-wire.mjs',entry.src));Object.assign(m.tuning,"+JSON.stringify({frame,high,low})+");return !!m.limits()})()"),'buffer limits');
  }
  if(options.stale){
      // Only these two new isolated loopback profiles. Simulate a lost CSRF cookie.
      for(const c of [sender,receiver])await c.call('Network.deleteCookies',{name:'csrftoken',url:base+'/'});
  }
  if(options.quick) await receiver.read("document.querySelector('#visible-nearby').click()");
  await receiver.read("document.querySelector('#create').click()");
  await receiver.until("document.querySelector('#digits').textContent.length===6","invitation");
  let digits=await receiver.read("document.querySelector('#digits').textContent");
  assert(/^\d{6}$/.test(digits),'manual digits available');
  await sender.read("document.querySelector('[data-open=connect]').click()");
  assert(await sender.read("document.activeElement.id==='code' && document.querySelector('.scanner').hidden && !document.querySelector('video').srcObject"),'code active without camera');
  assert(await sender.read("document.querySelector('#connect').scrollWidth<=document.querySelector('#connect').clientWidth+1"),'dialog width');
  if(options.quick){
      await sender.until("document.querySelectorAll('#nearby-list button').length===1",'nearby listing');
      await sender.read("document.querySelector('#nearby-list button').click()");
  } else {
      await sender.call('Input.insertText',{text:digits});
      await sender.read("document.querySelector('#join').click()");
  }
  digits='';
  await receiver.until("!document.querySelector('#decision').hidden && !document.querySelector('#accept').disabled","approval pending");
  assert(await sender.read(pickerHidden),'no selection before approval');
  assert(await receiver.read("document.querySelector('#digits').textContent===''"),'code consumed');
  if(options.quick) {
      await sender.until("document.querySelector('#pair-details').textContent.includes('Compare')",'comparison');
      const matches=await Promise.all([receiver,sender].map(c=>c.read("document.querySelector('#pair-details').textContent.split(' · ')[1]")));
      assert(matches[0]===matches[1] && /^[A-F0-9]{6}$/.test(matches[0]),'same comparison label');
  }
  const startTime=Date.now(); await receiver.read(options.quick?"document.querySelector('#trust').click()":"document.querySelector('#accept').click()");
  for(const client of [receiver,sender])await client.until("document.querySelector('#pair-badge').textContent==='Devices paired'",'both paired');
  const ready="document.querySelector('#connection').dataset.state==='READY'";

  const both=[sender,receiver];
  const state="document.querySelector('#transfer').dataset.state";
  const click=(client,id)=>client.read("document.getElementById('"+id+"').click()");
  const bothAt=async value=>Promise.all(both.map(c=>c.until(state+"==='"+value+"'",value)));
  for(const client of both)await client.until(ready,'control channel');
  if(options.stale){
      assert(rejections===4,'isolated verification losses');
      console.log('PASS both initial checks, create and nearby recovered from CSRF rejection without reload');
  }
  await sender.until("!document.querySelector('#transfer').hidden","file channel");
  assert(await sender.read(canBrowse+" && document.querySelector('#sender-setup').hidden"),'browse after connection');
  if(options.simulate || options.deny)assert(await sender.read("promptCount===1"),'one browser permission request on pairing');
  for(const c of both) assert(await c.read("!document.querySelector('#link-test').getClientRects().length && !document.querySelector('#motion-metrics') && !document.querySelector('#pair-details').getClientRects().length"),'simple connected screen');
  console.log('Ready ms',Date.now()-startTime,'route',await sender.read("document.querySelector('#link-path').textContent"),{frame,high,low});
  if(!options.quick){
      await click(sender,'link-test');
      await sender.until("document.querySelector('#link-result').textContent.includes('acknowledged')",'control test');
  }
  async function offer(fixtures){
      if(await sender.read("document.querySelector('#files').childElementCount"))await click(sender,'clear');
      const before=await sender.read('testInfo.payload');
      await sender.browse(fixtures.map(f=>f.file));
      assert(await sender.read("document.querySelector('#files').childElementCount==="+fixtures.length),'only new selection');
      if(options.quick){
          await sender.until("document.querySelector('#send-now').getClientRects().length>0",'quick selection ready');
          assert(await sender.read("document.getElementById('tx-send').hidden && testInfo.payload==="+before),'no payload on selection');
          return before;
      }
      await sender.until("!document.getElementById('tx-send').disabled","offer enabled");
      await click(sender,'tx-send');
      await bothAt('OFFER_PENDING');
      assert(await receiver.read("!document.querySelector('#tx-accept').hidden && !document.querySelector('#tx-reject').hidden"),'consent controls');
      assert(await receiver.read("document.querySelectorAll('#tx-files li').length")==fixtures.length,'review list');
      assert(before===await sender.read('testInfo.payload'),'payload before consent');
      return before;
  }
  async function launch(button='send-now'){
      const count=await sender.read('testInfo.payload');
      if(!options.quick){
          await click(receiver,'tx-accept');
          await bothAt('READY_TO_THROW');
      }
      assert(await sender.read('testInfo.payload')===count,'offer acceptance leaked bytes');
      if(button==='simulate'){
          await sender.until("!document.querySelector('#motion-off').hidden",'automatic motion after selection');
          const sample=async()=>sender.read(`(async()=>{
              for(let t=0;t<1280;t+=20){
                  const y=t<640?0:t<720?6.5:t<860?-7:t<940?6.5:0;
                  const e=Object.assign(new Event('devicemotion'),{acceleration:{x:0,y,z:0},interval:20});
                  window.dispatchEvent(e);
                  await new Promise(resolve=>setTimeout(resolve,20));
              }
              return true;
          })()`);
          await sample();
          assert(await sender.read("!!visual.THROW && promptCount===1"),'one shake from selection');
          console.log('PASS one shake after selection without enable, practice, arm or manual send');
          return;
      }
      if(options.deny)assert(await sender.read("promptCount===1 && document.querySelector('#motion-off').hidden"),'denied permission keeps manual send');
      if(button==='static')await sender.read("document.querySelector('[data-pref=reduce]').click()");
      await click(sender,'send-now');
      if(button==='static')await sender.read("document.querySelector('[data-pref=reduce]').click()");
  }
  async function measure(fixtures,reduced=false,button='send-now'){
      const total=fixtures.reduce((sum,item)=>sum+item.bytes,0);
      const before=await offer(fixtures);
      const start=await Promise.all(both.map(c=>c.metrics()));
      const heap=[0,0];
      await launch(button);
      if(options.suite && total>=10000000){
          await sender.until('testInfo.payload>'+before,'streaming before control test');
          await click(sender,'link-test');
          await sender.until("document.querySelector('#link-result').textContent.includes('acknowledged')",'control reply during transfer');
      }
      for(let i=0;i<1800;i++){
          const stats=await Promise.all(both.map(c=>c.metrics()));
          stats.forEach((s,k)=>heap[k]=Math.max(heap[k],s.JSHeapUsedSize));
          const states=await Promise.all(both.map(c=>c.read(state)));
          if(states.every(s=>s==='COMPLETED'))break;
          assert(!states.some(s=>['INTERRUPTED','FAILED','CANCELLED'].includes(s)),'transfer stopped');
          if(i===1799)throw Error('transfer timeout');
          await wait(100);
      }
      const end=await Promise.all(both.map(c=>c.metrics()));
      for(const c of both)await c.until("!!(visual.landed || visual.departed)",'animation finished');
      assert(await sender.read(canBrowse+` && !document.querySelector('#files').childElementCount &&
          !document.querySelector('#picker').files.length && document.querySelector('#clear').disabled &&
          document.querySelector('#tx-send').hidden && !document.querySelector('#send-now').getClientRects().length &&
          document.querySelector('#tx-title').textContent==='Transfer verified'`),'verified and ready to browse again');
      const [a,b]=await Promise.all(both.map(c=>c.read('visual')));
      assert(a.THROW && a.THROW===a.FLIGHT && a.THROW===b.THROW_ACK,'control flight ID');
      if(reduced)assert(a.static && b.static && !a.frames && !b.frames,'reduced motion');
      else {
          assert(a.frames && b.frames && a.departure.side==='up' && b.entry.side==='down' && b.schedule,'flight continuity');
          assert(a.above,'offscreen departure');
          assert(b.below,'opposite entry');
          assert(b.centered,'centered landing');
      }
      console.log('Flight',JSON.stringify({firstMs:a.departure?.lag,startMs:a.initiation?.latency,
          out:a.frames,in:b.frames,late:b.schedule?.late,reduced}));
      const [tx,rx]=await Promise.all(both.map(c=>c.read('testInfo')));
      for(const data of [tx,rx]){
          assert(data.complete?.percent===100 && !data.invalid && data.complete.confirmed===total &&
              data.complete.verified===fixtures.length && data.complete.reconstructed===total,'progress or verification');
      }
      assert(tx.payload-before===total && tx.complete.queued===total && tx.maxQueue<=high,'binary channel and high water');
      assert(tx.pcs===1 && rx.pcs===1,'unexpected reconnection');
      assert(rx.verificationVisible,'verification UI before downloads');
      if(total>=10000000)assert(tx.meterUsed && rx.meterUsed,'actual progress rendered');
      if(total>=100000000)assert(tx.timingVisible && rx.timingVisible,'measured rates and ETA');
      for(const c of both)assert(await c.read("document.documentElement.scrollWidth<=innerWidth+1"),'horizontal overflow');
      if(options.quick)assert(await receiver.read("document.querySelector('#tx-percent').textContent==='100%' && document.querySelector('#tx-accept').hidden && document.querySelector('#tx-retry:not([open])')!==null"),'automatic receipt');
      else assert(await receiver.read("document.querySelector('#tx-percent').textContent==='100%' && document.querySelectorAll('#tx-files button').length==="+fixtures.length),'download controls');
      for(const [i,f] of fixtures.entries()){
          if(!options.quick)await receiver.read("document.querySelectorAll('#tx-files button')["+i+"].click()");
          await compare(f);
      }
      const round=n=>Math.round(n*1000)/1000;
      console.log(JSON.stringify({bytes:total,files:fixtures.length,seconds:round(tx.complete.elapsed),
          confirmedMBs:round(tx.complete.average/1e6),rxMBs:round(rx.complete.average/1e6),
          peakRxMBs:round(rx.complete.peak/1e6)||null,verifyMs:round(rx.complete.verifyMs),
          heapMB:heap.map(n=>round(n/1e6)),taskSec:end.map((m,k)=>round(m.TaskDuration-start[k].TaskDuration)),
          highObserved:tx.maxQueue,progress:[tx.progress,rx.progress],exact:true,sha256:true}));
      if(options.quick)return;
      await click(receiver,'tx-again');
      await receiver.until(state+"==='IDLE'",'reset downloads');
  }
  if(options.suite){
      await sender.read("(()=>{const dt=new DataTransfer();dt.items.add(new File(['x'],'<svg onload=alert(1)>.txt'));const input=document.querySelector('#picker');input.files=dt.files;input.dispatchEvent(new Event('change'))})()");
      await sender.until("!document.getElementById('tx-send').disabled",'selection');
      await click(sender,'tx-send');
      await bothAt('OFFER_PENDING');
      assert(await receiver.read("!document.querySelector('#tx-files svg') && !document.querySelector('#tx-files bdi').textContent.includes('<')"),'safe incoming text');
      await click(receiver,'tx-reject');
      await bothAt('REJECTED');
      const files=[fixture(10000000)];
      let start=await offer(files);
      await click(receiver,'tx-reject');
      await bothAt('REJECTED');
      assert(await sender.read('testInfo.payload')===start,'payload after reject');
      await offer(files);
      await click(receiver,'tx-accept');
      await bothAt('READY_TO_THROW');
      await click(receiver,'tx-cancel');
      await bothAt('CANCELLED');
      assert(await sender.read('testInfo.payload')===start,'consent withdrawal sent data');
      for(const client of both){
          start=await offer(files);
          await launch();
          await sender.until('testInfo.payload>'+start,'payload started');
          await click(client,'tx-cancel');
          await bothAt('CANCELLED');
          assert(await receiver.read("!document.querySelector('#tx-files button')"),'cancelled download');
      }
      console.log('PASS reject, sender and receiver cancellation');
      await offer([fixture(65536,3)]);
      await sender.read('testInfo.damageNext=true');
      await launch();
      await bothAt('FAILED');
      assert(await receiver.read("!document.querySelector('#tx-files button') && document.querySelector('#tx-info').textContent.includes('SHA-256')"),'corruption rejected');
      console.log('PASS changed one payload byte in a generated sample, no download offered');
      await measure([fixture(0),fixture(131073,1),fixture(1000000,2)]);
      for(const c of both)await c.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await measure([fixture(120000,5)],true);
      for(const c of both)await c.call('Emulation.setEmulatedMedia',{features:[]});
  }
  if(options.simulate){
      await measure([fixture(90000,6)],false,'simulate');
      await measure([fixture(45000,8)],false,'simulate');
  }
  if(options.plain)await measure([fixture(100000,7)],true,'static');
  if(options.quick && options.bundle){
      await measure([fixture(0,21),fixture(131073,22),fixture(1000000,23)]);
      assert(await receiver.read("document.querySelectorAll('#tx-copies button').length>=3"),'download fallback');
      console.log('PASS automatic bundle and recovery copies');
  }
  if(options.quick && options.damage){
      const before=await receiver.read("saveRequests");
      const copies=await receiver.read("document.querySelectorAll('#tx-copies button').length");
      assert(before===copies,'earlier automatic saves');
      const corrupt=fixture(65536,29);
      await offer([corrupt]);
      await sender.read("testInfo.damageNext=true");
      await launch();
      await bothAt('FAILED');
      const retained=await receiver.read("document.querySelectorAll('#tx-copies button').length");
      const after=await receiver.read("saveRequests");
      console.log('Integrity check counts',{before,after,copies,retained});
      // Chrome can remove unrelated temporary entries from the download folder.
      assert(after===before,'unexpected save request');
      assert(!fs.existsSync(path.join(out,corrupt.name)),'unexpected corrupted file on disk');
      for(const entry of fs.readdirSync(out).filter(name=>name.endsWith('.bin'))){
          const stats=fs.statSync(path.join(out,entry),{throwIfNoEntry:false});
          assert(stats?.size!==corrupt.bytes,'unexpected corrupted duplicate on disk');
      }
      assert(retained===copies,'lost a recovery link');
      console.log('PASS automatic receipt blocked corrupt bytes and preserved earlier recovery links');
  }
  for(const [i,n] of sizes.entries()){
      await measure([fixture(n*1e6,i+10)],!!options.static,options.static?'static':'send-now');
  }
  if(options.suite){
      const start=await offer([fixture(10000000)]);
      await launch();
      await sender.until('testInfo.payload>'+start,'before disconnect');
      await sender.read('window.binaryChannel.close()');
      await bothAt('INTERRUPTED');
      assert(await receiver.read("!document.querySelector('#tx-files button')"),'interrupted download');
      console.log('PASS interrupted real file channel');
  }
  console.log('HTTP inspection',{posts,httpBytes,maxBody,issues:issues.length});
  assert(!issues.length,'network or script errors');
  await click(sender,'disconnect');
  await sender.until(pickerHidden,'picker hidden after disconnect');
  console.log('PASS connection before browsing, real file chooser, empty selection after verification and hiding on disconnect');
  console.log('PASS independent byte comparison, SHA-256, bounded binary channel and isolated HTTP');
})().catch(async e=>{
  for(const p of pagesOpened){
      try{console.log('Page states',await p.read("[document.querySelector('#connection')?.dataset.state,document.querySelector('#transfer')?.dataset.state,window.testInfo?.frames,window.trace]"))}catch{}
  }
  console.log('CHECK FAILED',e.code||(/^[a-zA-Z0-9 .-]+$/.test(e.message)?e.message:'test environment'),issues.slice(0,3));
  process.exitCode=1;
}).finally(async()=>{
    server.stdin.end();
    await Promise.all(launches.map(fn=>fn()));
    const base=fs.realpathSync(os.tmpdir()), target=fs.realpathSync(root);
    if(path.dirname(target)===base && /^flick-benchmark-[a-zA-Z0-9]{6}$/.test(path.basename(target))){
        try { fs.rmSync(target,{recursive:true,maxRetries:5,retryDelay:250}); }
        catch { console.log('Temporary browser profile cleanup incomplete'); process.exitCode=1; }
    }
});
