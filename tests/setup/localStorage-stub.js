// Node.js v22+ implements the WebStorage API natively. Without --localstorage-file,
// globalThis.localStorage throws a SecurityError (Node 22-24) or is undefined
// (Node 25+), and that native global shadows jsdom's. Override it with a safe
// in-memory stub whenever it is unusable; a working localStorage is left alone.

let needsStub = false;
try {
	globalThis.localStorage.getItem('__vitest_probe__');
} catch {
	needsStub = true;
}

if (needsStub) {
	let _store = {};
	Object.defineProperty(globalThis, 'localStorage', {
		configurable: true,
		enumerable: true,
		get() {
			return {
				getItem(k) { return Object.prototype.hasOwnProperty.call(_store, k) ? _store[k] : null; },
				setItem(k, v) { _store[k] = String(v); },
				removeItem(k) { delete _store[k]; },
				clear() { _store = {}; },
				get length() { return Object.keys(_store).length; },
				key(i) { return Object.keys(_store)[i] ?? null; },
			};
		},
	});
}
