import '@testing-library/jest-dom/vitest'

// Polyfill ResizeObserver for jsdom (used by the list window)
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    constructor(_callback: ResizeObserverCallback) {}
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// Polyfill Element.prototype.scrollIntoView for jsdom (used by the list); files that
// opt into the node environment have no Element.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView === 'undefined') {
  Element.prototype.scrollIntoView = function () {}
}

// Node >= 25 ships an experimental global Web Storage whose `localStorage`
// getter returns undefined without --localstorage-file. In the jsdom project
// `window === globalThis`, so that getter shadows jsdom's real Storage.
// Redefine both from the JSDOM instance Vitest exposes on globalThis.
const jsdomInstance = (globalThis as { jsdom?: { window: Window } }).jsdom
if (jsdomInstance?.window) {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(globalThis, name, {
      value: jsdomInstance.window[name],
      configurable: true,
      writable: true,
    })
  }
}
