"""Bounded one-sender/14-receiver WebRTC media fan-out; not a 15-way CRM mesh E2E.
One Chromium page, 28 RTCPeerConnection endpoints, synthetic 160x90/2fps and quiet tone.
No physical devices, service credentials, external sites, TURN or recordings.
"""
import argparse
import json
import os
import platform
import re
import subprocess
from playwright.sync_api import sync_playwright

JS = r'''async (count) => {
  const pairs = [], elements = [];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const canvas = document.createElement('canvas');
  canvas.width=160; canvas.height=90;
  const paint = canvas.getContext('2d');
  let frame=0; const draw=()=>{paint.fillStyle=(frame++%2===0?'#006688':'#772255');paint.fillRect(0,0,160,90);};
  draw(); const timer=setInterval(draw,500);
  const stream=canvas.captureStream(2);
  const audio=new AudioContext(), oscillator=audio.createOscillator(), gain=audio.createGain(), destination=audio.createMediaStreamDestination();
  oscillator.frequency.value=440; gain.gain.value=0.01; oscillator.connect(gain);gain.connect(destination);oscillator.start();await audio.resume();
  stream.addTrack(destination.stream.getAudioTracks()[0]);
  let cancelled=false;
  const deadline=Date.now()+45000;
  const check=()=>{if(cancelled||Date.now()>deadline)throw Error('fan-out timeout');};
  const timeout=setTimeout(()=>{cancelled=true;for(const [a,b] of pairs){a.close();b.close();}},45000);
  try {
    for(let i=0;i<count;i++) {
      check();
      const a=new RTCPeerConnection({iceServers:[]}), b=new RTCPeerConnection({iceServers:[]});
      pairs.push([a,b]);
      const video=document.createElement('video');video.muted=true;video.playsInline=true;video.autoplay=true;video.width=80;video.height=45;document.body.appendChild(video);elements.push(video);
      b.ontrack=e=>{if(e.streams[0])video.srcObject=e.streams[0];video.play().catch(()=>{});};
      const pendingA=[],pendingB=[];
      const send=(other,pending,e)=>{if(!e.candidate)return;if(other.remoteDescription)other.addIceCandidate(e.candidate).catch(()=>{});else pending.push(e.candidate);};
      a.onicecandidate=e=>send(b,pendingB,e);b.onicecandidate=e=>send(a,pendingA,e);
      stream.getTracks().forEach(t=>a.addTrack(t,stream));
      await a.setLocalDescription(await a.createOffer());
      await b.setRemoteDescription(a.localDescription);for(const candidate of pendingB.splice(0))await b.addIceCandidate(candidate);
      await b.setLocalDescription(await b.createAnswer());
      await a.setRemoteDescription(b.localDescription);for(const candidate of pendingA.splice(0))await a.addIceCandidate(candidate);
    }
    let rows=[];
    for (;;) {
      check();
      rows=await Promise.all(pairs.map(async ([a,b],index)=>{
        const stats=await b.getStats();let audioBytes=0,framesDecoded=0,videoBytes=0;let selected=null;
        for(const row of stats.values()){
          if(row.type==='inbound-rtp'&&row.kind==='audio')audioBytes+=row.bytesReceived||0;
          if(row.type==='inbound-rtp'&&row.kind==='video'){framesDecoded+=row.framesDecoded||0;videoBytes+=row.bytesReceived||0;}
          if(row.type==='transport'&&row.selectedCandidatePairId)selected=stats.get(row.selectedCandidatePairId);
        }
        return {receiver:index+1,connected:a.connectionState==='connected'&&b.connectionState==='connected',audioBytes,videoBytes,framesDecoded,localOnly:!!selected&&stats.get(selected.localCandidateId)?.candidateType==='host'&&stats.get(selected.remoteCandidateId)?.candidateType==='host'};
      }));
      if(rows.every(r=>r.connected&&r.audioBytes>0&&r.videoBytes>0&&r.framesDecoded>=2&&r.localOnly))return rows;
      await wait(500);
    }
  } finally {clearTimeout(timeout);clearInterval(timer);for(const [a,b] of pairs){a.close();b.close();}stream.getTracks().forEach(t=>t.stop());oscillator.stop();await audio.close();elements.forEach(el=>{el.srcObject=null;el.remove();});}
}'''


def main():
    p=argparse.ArgumentParser();p.add_argument('--receivers',type=int,default=14,choices=range(1,15));args=p.parse_args()
    if platform.system()=='Darwin':
        output=subprocess.check_output(['memory_pressure','-Q'],text=True)
        match=re.search(r'System-wide memory free percentage: (\d+)%',output)
        if not match or int(match.group(1))<35:
            raise SystemExit('SKIP: insufficient memory headroom for bounded WebRTC test')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),headless=True,args=['--disable-background-networking','--mute-audio','--autoplay-policy=no-user-gesture-required'])
        try:
            page=browser.new_page(viewport={'width':960,'height':540})
            page.route('**/*',lambda route:route.abort())
            rows=page.evaluate(JS,args.receivers)
            assert len(rows)==args.receivers
            assert all(row['connected'] and row['audioBytes']>0 and row['videoBytes']>0 and row['framesDecoded']>=2 and row['localOnly'] for row in rows),rows
            print(json.dumps({'scenario':'synthetic_media_fanout_not_full_mesh','senders':1,'receivers':len(rows),'endpoint_objects':len(rows)*2,'min_audio_bytes':min(x['audioBytes'] for x in rows),'min_video_bytes':min(x['videoBytes'] for x in rows),'min_frames_decoded':min(x['framesDecoded'] for x in rows),'all_host_candidates':True},ensure_ascii=False))
        finally:
            browser.close()

if __name__=='__main__':main()
