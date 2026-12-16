// A work queue belongs to one mounted screen and one authenticated scope.
// It shares only exact in-flight reads, never data between mounts or roles.
function crmScreenRuntime(root, identity, invalidate) {
  const entryPath = location.pathname;
  let alive = true, frame = 0;
  let scope = identity();
  const running = new Map(), pending = new Map(), cleanup = [];
  function clear() {
    running.forEach(function(job) { job.abort(); });
    running.clear();
    pending.clear();
    if (frame) clearTimeout(frame);
    frame = 0;
  }
  function stop() {
    if (!alive) return;
    alive = false;
    clear();
    cleanup.splice(0).forEach(function(fn) { fn(); });
  }
  function current() {
    if (!alive) return false;
    if (!root || !root.isConnected || location.pathname !== entryPath) { stop(); return false; }
    const now = identity();
    if (now !== scope) {
      clear(); scope = now;
      invalidate();
    }
    return !!scope && !document.hidden;
  }
  function schedule(key, run) {
    if (!current()) return;
    pending.set(key, run);
    if (!frame) frame = setTimeout(function() {
      frame = 0;
      if (!current()) return;
      const queue = [...pending.values()];
      pending.clear();
      queue.forEach(function(fn) { fn(); });
    }, 16);
  }
  function read(key, load) {
    if (!current()) return Promise.resolve();
    if (running.has(key)) return running.get(key).promise;
    const controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
    let aborted = false;
    const captured = scope;
    const check = function() { return !aborted && current() && scope === captured; };
    const job = {
      abort: function() { aborted = true; if (controller) controller.abort(); },
      promise: Promise.resolve().then(function() {
        if (check()) return load(controller ? controller.signal : undefined, check);
      }).finally(function() { if (running.get(key) === job) running.delete(key); })
    };
    running.set(key, job);
    return job.promise;
  }
  function suspend() { clear(); }
  return { current: current, schedule: schedule, read: read, stop: stop, suspend: suspend, cleanup: function(fn) { cleanup.push(fn); } };
}
