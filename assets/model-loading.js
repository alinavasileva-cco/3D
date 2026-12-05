// Limit simultaneous downloads of binary assets. A cancelled request has its
// own signal so it can never cancel a different consumer of the same model.
const limit = 3;
let active = 0;
const queue = [];
const pending = new Map();

function drain() {
 while (active < limit && queue.length) {
  const {run, resolve, reject} = queue.shift();
  active++;
  run().then(resolve, reject).finally(() => { active--; drain(); });
 }
}
export function modelBytes(url, {signal, priority = 0} = {}) {
 const key = String(url);
 if (!signal && pending.has(key)) return pending.get(key);
 const promise = new Promise((resolve, reject) => {
  const job = {priority, resolve, reject, async run() {
   signal?.removeEventListener('abort', cancel);
   const response = await fetch(url, {signal});
   if (!response.ok) throw Error(url + ': HTTP ' + response.status);
   return response.arrayBuffer();
  }};
  function cancel() {
   const index = queue.indexOf(job);
   if (index >= 0) queue.splice(index, 1);
   reject(signal.reason);
  }
  if (signal?.aborted) { cancel(); return; }
  signal?.addEventListener('abort', cancel, {once:true});
  queue.push(job);
  queue.sort((a,b) => b.priority - a.priority);
  drain();
 });
 if (!signal) {
  pending.set(key,promise);
  const clear = () => pending.delete(key);
  promise.then(clear,clear);
 }
 return promise;
}
