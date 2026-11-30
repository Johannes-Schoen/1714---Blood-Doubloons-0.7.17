// Browser-Polyfill fuer colyseus.js unter file:///
window.global = window.global || window;
window.process = window.process || {
  env: { NODE_ENV: "production", WS_NO_BUFFER_UTIL: "true", WS_NO_UTF_8_VALIDATE: "true" },
  browser: true
};
window.Buffer = window.Buffer || {
  from: function(a) { return typeof a === "string" ? new TextEncoder().encode(a) : new Uint8Array(a || 0); },
  alloc: function(n) { return new Uint8Array(n || 0); },
  allocUnsafe: function(n) { return new Uint8Array(n || 0); },
  isBuffer: function(b) { return b instanceof Uint8Array; }
};