// Execute the actual entry for a URL. Observe the module request without creating a GPU.
const vm = require('node:vm');
const entry = require('node:fs').readFileSync('js/hd2d-entry.mjs','utf8')
  .replace('import.meta.url', 'location.href').replace('import(', 'loadModule(');
exports.requestsHD2D = (location, DEV_MODE) => {
  const requests = [];
  vm.runInNewContext(entry, { location, window: { DEV_MODE, location },
    loadModule(url) { requests.push(url); return new Promise(() => {}); } });
  return requests.length === 1 && requests[0].split('?')[0] === './hd2d/runtime.mjs';
};
