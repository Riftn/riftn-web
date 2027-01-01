import "@testing-library/jest-dom/vitest";

// setupFiles runs for every test file, including any that opt out of jsdom
// with `@vitest-environment node` — pure-logic suites do, because jsdom's
// stand-in Blob is missing arrayBuffer(). Without this guard the shim below
// throws on `window` before such a file collects a single test.
if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}

// The error log is the live one, so a test run that logs an error would file
// it next to the ones real people hit. Tests that check the sending itself
// put their own fetch here.
const realFetch = globalThis.fetch;
if (realFetch) {
  globalThis.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/functions/v1/client-logs")) return Promise.resolve(new Response("{}", { status: 200 }));
    return realFetch(input, init);
  };
}
