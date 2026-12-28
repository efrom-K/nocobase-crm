'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const source = fs.readFileSync(path.join(__dirname, '../src/_crm-calls.js'), 'utf8');
const capture = source.slice(source.indexOf('  const getMedia ='), source.indexOf('  const iceServers ='));
function browser(getUserMedia) {
  const messages = [];
  const getMedia = vm.runInNewContext(capture + '\ngetMedia', {
    W:{ navigator:{} }, PC:function () {}, MD:{ getUserMedia },
    rtcToast(value) { messages.push(value); }, location:{ protocol:'https:' }
  });
  return { getMedia, messages };
}
test('audio and video both request WebRTC echo cancellation and noise suppression', async () => {
  for (const video of [false,true]) {
    const { getMedia } = browser(async (params) => {
      assert.equal(params.audio.echoCancellation,true);
      assert.equal(params.audio.noiseSuppression,true);
      assert.equal(Object.keys(params.audio).length,2);
      assert.equal(Object.isFrozen(params.audio),true);
      assert.equal(!!params.video,video);
      return {audio:true,video};
    });
    assert.deepEqual(await getMedia(video),{audio:true,video});
  }
});
test('camera failure retries once, without video, with unchanged explicit audio constraints', async () => {
  const calls = [];
  const { getMedia, messages } = browser(async (params) => {
    calls.push(params);
    if (params.video) throw Object.assign(new Error('camera cannot start'),{name:'NotReadableError'});
    return {audio:true};
  });
  assert.deepEqual(await getMedia(true),{audio:true});
  assert.equal(calls.length,2);
  assert.equal(calls[0].audio,calls[1].audio);
  assert.equal(calls[1].audio.echoCancellation,true);
  assert.equal(calls[1].audio.noiseSuppression,true);
  assert.equal(calls[1].video,false);
  assert.match(messages[0],/без видео/);
});

test('large mesh camera requests reduced resolution and frame rate without disabling audio constraints',async()=>{
 const {getMedia}=browser(async p=>p);const p=await getMedia(true,true);
 assert.equal(p.video.width.ideal,640);assert.equal(p.video.width.max,640);assert.equal(p.video.height.ideal,360);assert.equal(p.video.height.max,360);assert.equal(p.video.frameRate.max,15);
 assert.equal(p.audio.echoCancellation,true);assert.equal(p.audio.noiseSuppression,true);
});

test('large mesh sender bitrate hints are best-effort, never change small groups or audio',async()=>{
 const content=source.slice(source.indexOf('  const limitLargeMeshVideo ='),source.indexOf('  const peer ='));
 const limit=vm.runInNewContext(content+'\nlimitLargeMeshVideo');let applied=0;
 const make=(kind)=>({track:{kind},getParameters:()=>({encodings:[{}]}),setParameters:async p=>{assert.equal(p.encodings[0].maxBitrate,250000);assert.equal(p.encodings[0].maxFramerate,15);applied++;}});
 const pc={getSenders:()=>[make('video'),make('audio'),{...make('video'),setParameters:async()=>{throw Error('unsupported');}}]};
 await limit(pc,7);assert.equal(applied,0);await limit(pc,15);assert.equal(applied,1);
});
