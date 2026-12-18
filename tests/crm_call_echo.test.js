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
