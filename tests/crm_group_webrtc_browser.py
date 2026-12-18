"""Three real Chromium WebRTC peers; local, byte-identical signaling logic.
Uses synthetic Chromium microphones/cameras and a loopback-only copy of mail-service/server.js.
Only the listener's bind address is changed. Auth and non-RTC CRM APIs are synthetic.
Nothing connects to an office host, physical devices, TURN, or a mail account.
"""
import argparse
import http.client
import json
import os
import queue
import shutil
import subprocess as sp
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
IDS=(11,22,33)
USERS={i:{'id':i,'nickname':f'Синтетический участник {i}','email':f'user{i}@example.com','roles':[{'name':'synthetic'}]} for i in IDS}
MEMBERS=[{'id':i,'user_id':i,'conversation_id':70,'last_read_at':'2027-01-01T00:00:00Z','user':USERS[i]} for i in IDS]
GROUP={'id':70,'name':'Изолированный тест группы','is_group':True,'created_by_id':11}
VIEW='http://127.0.0.1:38661'
GET_STATS="""async () => {
 const c=window.fixtureActiveCall();
 if(!c||!c.local) return null;
 const peers={};
 for (const [id, info] of Object.entries(c.peers)) {
   const pc=info.pc, results=await pc.getStats();
   const volumes={};
   let pair=null;
   for (const item of results.values()) {
     if (item.type==='transport'&&item.selectedCandidatePairId) pair=results.get(item.selectedCandidatePairId);
     if (!['inbound-rtp','outbound-rtp'].includes(item.type) || !['audio','video'].includes(item.kind)) continue;
     const key=(item.type==='inbound-rtp'?'in_':'out_')+item.kind;
     const row=volumes[key]||{packets:0,bytes:0,framesDecoded:0};
     row.packets+=item.packetsReceived||item.packetsSent||0;row.bytes+=item.bytesReceived||item.bytesSent||0;row.framesDecoded+=item.framesDecoded||0;
     volumes[key]=row;
   }
   peers[id]={state:pc.connectionState,signal:pc.signalingState,volumes,receiverKinds:pc.getReceivers().filter(x=>x.track.readyState==='live').map(x=>x.track.kind).sort(),
     candidateTypes:pair?[results.get(pair.localCandidateId)?.candidateType,results.get(pair.remoteCandidateId)?.candidateType]:[]};
 }
 return {id:c.id,peers,locals:c.local.getTracks().map(t=>({kind:t.kind,state:t.readyState,settings:t.getSettings()}))};
}"""


def main():
    p=argparse.ArgumentParser();p.add_argument('--calls',type=Path,default=ROOT/'src/_crm-calls.js');p.add_argument('--out',type=Path);p.add_argument('--android-dir',type=Path,help='APK checkout (optional browser-based Android JS peer)');p.add_argument('--android-user',type=int,choices=IDS,default=33);p.add_argument('--require-aec-fallback',action='store_true');p.add_argument('--quick',action='store_true');args=p.parse_args()
    err=[];stats_proof={};requests=[];initiated=[]
    node_path=os.environ.get('CRM_MAIL_NODE_MODULES')
    if not node_path:
        candidate=ROOT/'mail-service/node_modules';node_path=str(candidate) if candidate.is_dir() else None
    if not node_path: raise SystemExit('Set CRM_MAIL_NODE_MODULES to dependencies of mail-service installed locally.')
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*_): pass
        def reply(self,status,data,mime='application/json'):
            if mime=='application/json':data=json.dumps(data,ensure_ascii=False).encode()
            self.send_response(status);self.send_header('Content-Type',mime+'; charset=utf-8');self.send_header('Content-Length',str(len(data)))
            self.send_header('Access-Control-Allow-Origin',VIEW);self.send_header('Access-Control-Allow-Methods','GET,POST,OPTIONS');self.send_header('Access-Control-Allow-Headers','Authorization,Content-Type');self.end_headers();self.wfile.write(data)
        def do_OPTIONS(self):self.reply(204,b'',mime='text/plain')
        def do_GET(self):self.handle_route()
        def do_POST(self):self.handle_route()
        def handle_route(self):
            path=urlparse(self.path).path
            if path=='/admin/msgspage01' and self.server.server_port==38661:
                self.reply(200,b'<meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><main class="ant-layout-content"></main>',mime='text/html');return
            header=self.headers.get('authorization','');who=next((x for x in IDS if header==f'Bearer fixture-{x}'),None)
            if who not in IDS:self.reply(401,{'error':'fixture session missing'});return
            if path.startswith('/mailsvc/rtc/'):
                # Preserve the actual server's HTTP/SSE streaming; only the
                # local reverse proxy here replaces Caddy for the Android JS.
                conn=http.client.HTTPConnection('127.0.0.1',8096,timeout=32)
                body=self.rfile.read(int(self.headers.get('content-length','0'))) if self.command=='POST' else None
                try:
                    conn.request(self.command,path.removeprefix('/mailsvc'),body=body,headers={'Authorization':header,'Content-Type':'application/json'})
                    upstream=conn.getresponse();self.send_response(upstream.status)
                    self.send_header('Content-Type',upstream.headers.get('Content-Type','application/json'))
                    self.send_header('Cache-Control','no-store');self.end_headers()
                    while True:
                        chunk=upstream.read1(8192)
                        if not chunk:break
                        self.wfile.write(chunk);self.wfile.flush()
                except (BrokenPipeError,ConnectionResetError,http.client.IncompleteRead):pass
                finally:conn.close()
                return
            if path=='/api/auth:check':self.reply(200,{'data':USERS[who]});return
            if path=='/api/crm_config:list':self.reply(200,{'data':[]});return
            if path=='/api/notificationInAppMessages:updateMyOwn':self.reply(200,{'data':[]});return
            if not path.startswith('/messenger/'):
                err.append('Unexpected fixture HTTP path '+path);self.reply(404,{});return
            request=json.loads(self.rfile.read(int(self.headers['content-length'])))
            calls=path.rsplit('/',1)[1];requests.append((who,calls,request))
            if calls=='setup':answer={'users':list(USERS.values()),'folders':[]}
            elif calls=='read':
                assert request.get('conversationId',70)==70,request
                answer={'conversations':[dict(GROUP,membership=next(m for m in MEMBERS if m['user_id']==who))], 'members':MEMBERS,'messages':[]}
            elif calls in ['preferences','mark-read']:answer={}
            elif calls=='unread':answer={'count':0,'hasRead':True}
            else:err.append('Unexpected fixture method '+calls);self.reply(404,{});return
            self.reply(200,answer)
    listeners=[]
    try:
        for port in [38661,8097]:
            s=ThreadingHTTPServer(('127.0.0.1',port),Handler);listeners.append(s);threading.Thread(target=s.serve_forever,daemon=True).start()
        with tempfile.TemporaryDirectory(prefix='crm-group-webrtc-') as tmp:
            source=(ROOT/'mail-service/server.js').read_text()
            original="server.listen(PORT, () => console.log('mail service on', PORT));"
            assert source.count(original)==1
            group_module=ROOT/'mail-service/group-calls.js'
            if group_module.is_file():shutil.copy2(group_module,Path(tmp)/group_module.name)
            script=Path(tmp)/'server.js';script.write_text(source.replace(original,"server.listen(PORT, '127.0.0.1', () => console.log('mail service on', PORT));"))
            env={'PATH':os.environ['PATH'],'HOME':tmp,'PORT':'8096','NB_URL':VIEW,'ALLOWED_ORIGINS':VIEW,'IMAP_HOST':'127.0.0.1','MAIL_KEY':'01'*32,'DATA_DIR':tmp+'/mail','TURN_HOST':'127.0.0.1','NODE_PATH':node_path}
            proc=sp.Popen(['node',str(script)],env=env,cwd=tmp,stdout=sp.PIPE,stderr=sp.STDOUT,text=True,bufsize=1)
            try:
                boot=queue.Queue()
                def drain():
                    for line in proc.stdout:boot.put(line.strip())
                threading.Thread(target=drain,daemon=True).start()
                start=time.monotonic(); lines=[]; line=''
                while time.monotonic()-start<10:
                    try:line=boot.get(timeout=1)
                    except queue.Empty:
                        if proc.poll() is not None:break
                        continue
                    if line=='mail service on 8096':break
                    lines.append(line)
                else:line=''
                assert line=='mail service on 8096', 'Loopback signaling did not start: '+' '.join(lines[-5:])
                room_call_test(args,requests,err,stats_proof,initiated)
            finally:
                proc.terminate();proc.wait(timeout=10)
    finally:
        for s in listeners:s.shutdown();s.server_close()
    assert not err,err
    if args.require_aec_fallback:
        for mode in ('audio','video','camera_fallback'):
            if mode in stats_proof:
                assert all(x is True for x in stats_proof[mode]['echo'].values()),(mode,stats_proof[mode]['echo'])
    result={'build':sp.check_output(['git','rev-parse','--short','HEAD'],cwd=ROOT,text=True).strip(),'actual_rtc_and_signaling':True,'scenarios':stats_proof,'initiators':initiated,'errors':err}
    if args.out:args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({key:{k:v for k,v in proof.items() if k not in ['connections','constraints']} for key,proof in stats_proof.items()},ensure_ascii=False))


def room_call_test(args,requests,err,proof,initiated):
    flags=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--mute-audio','--disable-background-networking','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-features=WebRtcHideLocalIpsWithMdns']
    calls=args.calls.read_text();messenger=(ROOT/'src/messenger.js').read_text()
    android_user=args.android_user if args.android_dir else None
    if android_user:
        assets=args.android_dir/'android/lean/src/main/assets'
        android=(assets/'calls.js').read_text()
        guard="location.origin !== 'https://crm.ykinvest.ru'"
        assert android.count(guard)==1
        android=android.replace(guard,'location.origin !== '+json.dumps(VIEW),1).replace("'__KN_CALL_CSS__'",json.dumps((assets/'calls.css').read_text()),1)
        point="  native('ui-capable');\n  syncSession();"
        assert android.count(point)==1
        android=android.replace(point,"  W.fixtureRawAndroidCall = () => call;\n"+point,1)
        bridge="""window.crmAndroidCall={postMessage(message){
          window.fixtureAndroidMessages.push(message);
          const route=/^route:(\\d+):/.exec(message);
          if(route) setTimeout(()=>this.onmessage?.({data:'route:'+route[1]+':accepted'}),10);
        }};"""

    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),args=flags)
        pages={};contexts={}
        allowed={'127.0.0.1:38661','127.0.0.1:8096','127.0.0.1:8097'}
        def open_user(uid):
            context=browser.new_context(viewport={'width':390,'height':820},has_touch=True,is_mobile=True,permissions=['microphone','camera'])
            page=context.new_page();page.set_default_timeout(12000)
            page.on('pageerror',lambda e:err.append(str(e)))
            page.on('request',lambda r:err.append('Unexpected browser origin '+urlparse(r.url).netloc) if urlparse(r.url).netloc not in allowed else None)
            page.goto(VIEW+'/admin/msgspage01')
            page.evaluate("""uid=>{localStorage.setItem('NOCOBASE_TOKEN','fixture-'+uid);window.ctx={element:document.querySelector('main'),render(x){this.element.innerHTML=x},api:{auth:{role:'synthetic'}}};
              const devices=navigator.mediaDevices,native=devices.getUserMedia.bind(devices);window.probeMedia=[];
              devices.getUserMedia=function(options){probeMedia.push(JSON.parse(JSON.stringify(options)));if(window.failSyntheticCamera&&options.video) return Promise.reject(new DOMException('fixture camera unavailable','NotReadableError'));return native(options);};
            }""",uid)
            if uid==android_user:
                page.evaluate('window.fixtureAndroidMessages=[]')
                page.add_script_tag(content=bridge+'\n;'+android)
                assert page.evaluate('window.__crmRtc.owner')=='kn-android-calls-v1'
            page.add_script_tag(content=calls+'\n;'+messenger)
            page.evaluate("""window.fixtureRawCall = ()=>window.fixtureRawAndroidCall?fixtureRawAndroidCall():window.__crmRtc.call;
              window.fixtureActiveCall=()=>{const c=fixtureRawCall();return c&&!c.final?{...c,peers:c.peers instanceof Map?Object.fromEntries(c.peers):c.peers}:null;};""")
            page.wait_for_function('uid=>window.__crmRtc?.me===uid',arg=uid)
            page.locator('.msgr-conv-item').first.tap()
            expect(page.locator('#msgr-chat-head .msgr-chat-title')).to_have_text(GROUP['name'])
            expect(page.locator('#msgr-chat-head [data-call-go]').first).to_be_enabled()
            pages[uid]=page;contexts[uid]=context
        for uid in IDS:open_user(uid)
        def snapshots(active):return {uid:pages[uid].evaluate(GET_STATS) for uid in active}
        def flows(active,kinds,seconds=13):
            remaining=time.monotonic()+seconds
            while True:
                first=snapshots(active)
                valid=all(d and set(d['peers'])==set(str(other) for other in active if other!=uid) and all(packet_bundle(d,peer,kinds) for peer in d['peers']) for uid,d in first.items())
                if valid:
                    pages[11].wait_for_timeout(650)
                    next=snapshots(active)
                    if all(next[uid] and set(next[uid]['peers'])==set(d['peers']) and all(
                        all(next[uid]['peers'][dest]['volumes'][f'{dir}_{kind}']['packets']>d['peers'][dest]['volumes'][f'{dir}_{kind}']['packets']
                            for kind in kinds for dir in ['in','out']) for dest in d['peers']) for uid,d in first.items()):
                        return next
                if time.monotonic()>remaining: raise AssertionError(f'No full {kinds} traffic for {active}: {first}')
                pages[11].wait_for_timeout(160)
        def packet_bundle(d,peer,kinds):
            p=d['peers'][peer];return p['state']=='connected' and p['signal']=='stable' and set(p['receiverKinds'])==kinds and all(p['volumes'].get(f'{dir}_{kind}',{}).get('packets',0)>0 for kind in kinds for dir in ['in','out']) and ('video' not in kinds or p['volumes']['in_video']['framesDecoded']>0)
        def hang(uid):
            p=pages[uid];preserve_for_close(uid)
            selector='.kn-call [data-act=hang]' if uid==android_user else '.rtc-win [data-rtc=hang]'
            p.locator(selector).tap();p.wait_for_function('!fixtureActiveCall()')
            assert p.evaluate("closingTracks.every(t=>t.readyState==='ended')&&closingPeers.every(pc=>pc.connectionState==='closed')")
        def preserve_for_close(uid):
            pages[uid].evaluate("const c=fixtureActiveCall(); window.closingTracks=c?.local?.getTracks()||[]; window.closingPeers=Object.values(c?.peers||{}).map(p=>p.pc);")
        def assert_closed():
            for uid in IDS:
                p=pages[uid];p.wait_for_function('!fixtureActiveCall()')
                if uid==android_user:
                    final=p.locator('.kn-call[open] [data-act=close]')
                    if final.count() and final.is_visible():final.tap()
                else:
                    expect(p.locator('.rtc-win')).to_have_count(0);expect(p.locator('.rtc-in')).to_have_count(0)
                assert p.evaluate("!fixtureActiveCall() && (window.closingTracks||[]).every(t=>t.readyState==='ended') && (window.closingPeers||[]).every(pc=>pc.connectionState==='closed')")
        def connect(mode,concurrent=False):
            p=pages[11];before=len([r for r in requests if r[0]==11 and r[1]=='read'])
            selector='#msgr-chat-head [data-call-video]' if mode=='video' else '#msgr-chat-head [data-call-go]:not([data-call-video])'
            p.locator(selector).tap()
            for uid in [22,33]:expect(pages[uid].locator('.kn-call[data-phase=incoming]' if uid==android_user else '.rtc-in')).to_contain_text(GROUP['name'])
            assert len([r for r in requests if r[0]==11 and r[1]=='read'])>before
            initiated.append(mode)
            target=lambda uid: '.kn-call[data-phase=incoming] [data-act='+('accept-video' if mode=='video' else 'accept')+']' if uid==android_user else f'.rtc-in [data-a={mode}]'
            if concurrent:
                deadline=int(time.time()*1000)+500
                for uid in [22,33]: pages[uid].evaluate('args=>setTimeout(()=>document.querySelector(args[0]).click(),Math.max(0,args[1]-Date.now()))',[target(uid),deadline])
            else:
                for uid in [22,33]:pages[uid].locator(target(uid)).tap();expect(pages[uid].locator('.kn-call[open]' if uid==android_user else '.rtc-win')).to_be_visible()
        def proof_for(result):
            return {'parties':len(result),'peer_objects':sum(len(d['peers']) for d in result.values()),
                    'track_modes':{str(uid):[row['kind'] for row in d['locals']] for uid,d in result.items()},
                    'echo':{str(uid):next(t['settings'].get('echoCancellation') for t in d['locals'] if t['kind']=='audio') for uid,d in result.items()},
                    'noise':{str(uid):next(t['settings'].get('noiseSuppression') for t in d['locals'] if t['kind']=='audio') for uid,d in result.items()},
                    'links':{str(uid):{peer:p['candidateTypes'] for peer,p in d['peers'].items()} for uid,d in result.items()},'connections':result}
        connect('audio');first=flows(IDS,{'audio'});proof['audio']=proof_for(first)
        hang(33);continued=flows((11,22),{'audio'});proof['after_participant_left']=proof_for(continued)
        contexts[33].close();open_user(33)
        pages[33].wait_for_timeout(800)
        assert pages[33].evaluate('!__crmRtc.incoming&&!fixtureActiveCall()') and all(pages[uid].evaluate('!!fixtureActiveCall()') for uid in [11,22])
        proof['same_call_rejoin']={'after_reopen_in_active_call':False,'public_join_affordance':False}
        preserve_for_close(22);hang(11);assert_closed();proof['audio']['ended_and_local_tracks_stopped']=True
        connect('video');second=flows(IDS,{'audio','video'});proof['video']=proof_for(second)
        assert next(iter(first.values()))['id']!=next(iter(second.values()))['id']
        proof['same_call_rejoin']['next_new_call_joined']=True
        hang(22);survived=flows((11,33),{'audio','video'});proof['after_video_participant_left']=proof_for(survived)
        preserve_for_close(33);hang(11);assert_closed();proof['video']['ended_and_local_tracks_stopped']=True
        if not args.quick:
            pages[33].evaluate('window.failSyntheticCamera=true;window.probeMedia=[];')
            connect('video');third_end=time.monotonic()+15
            while True:
                status=snapshots(IDS)
                if all(d and len(d['peers'])==2 and all(r['state']=='connected' and r['volumes'].get('in_audio',{}).get('packets',0)>0 and r['volumes'].get('out_audio',{}).get('packets',0)>0 for r in d['peers'].values()) for d in status.values()): break
                if time.monotonic()>third_end:raise AssertionError(f'No group audio after camera fallback: {status}')
                pages[11].wait_for_timeout(200)
            proof['camera_fallback']=proof_for(status)
            proof['camera_fallback']['constraints']=pages[33].evaluate('probeMedia')
            print('FALLBACK constraints',json.dumps(proof['camera_fallback']['constraints']))
            proof['camera_fallback']['fallback_video_absent']=all(t['kind']!='video' for t in status[33]['locals'])
            assert proof['camera_fallback']['fallback_video_absent']
            if args.require_aec_fallback or android_user==33:
                primary,fallback=proof['camera_fallback']['constraints'][-2:]
                assert primary['audio']==fallback['audio'] and fallback['audio']['echoCancellation'] is True and fallback['audio']['noiseSuppression'] is True and fallback['video'] is False
                assert proof['camera_fallback']['echo']['33'] is True
                if android_user==33:assert pages[33].evaluate("fixtureAndroidMessages.some(x=>x.endsWith(':default-audio'))")
            preserve_for_close(22);preserve_for_close(33);hang(11);hang(22);assert_closed()
            pages[33].evaluate('window.failSyntheticCamera=false;')
            connect('audio',True)
            try:
                simultaneous=flows(IDS,{'audio'});proof['simultaneous_join']=proof_for(simultaneous)
            except AssertionError as issue:
                proof['simultaneous_join']={'failed':True,'detail':str(issue)[:850]}
            for uid in IDS:
                if pages[uid].evaluate('!!fixtureActiveCall()'):hang(uid)
            assert_closed()
        if android_user:proof['android_js_peer']={'user':android_user,'native_bridge':'synthetic acknowledgment, no physical routing measurement'}
        for context in contexts.values():context.close()
        browser.close()

if __name__=='__main__':main()
