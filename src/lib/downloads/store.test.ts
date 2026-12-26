import { afterEach, beforeEach, expect, it } from "vitest";
import { MAX_RUNNING, setDownloadRunner, useDownloadStore, type DownloadRunner } from "./store";

interface Job { url: string; signal: AbortSignal; resolve: (bytes: number) => void; reject: (error: unknown) => void }
let jobs: Job[] = [];

const runner: DownloadRunner = (request, { signal, report }) => new Promise((resolve, reject) => {
  report({ state: "saving", received: 1, total: 10 });
  jobs.push({ url: request.url, signal, resolve: (bytes) => resolve({ bytes }), reject });
  signal.addEventListener("abort", () => reject(new DOMException("Download cancelled", "AbortError")), { once: true });
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const states = () => useDownloadStore.getState().items.map((item) => item.state);

beforeEach(() => {
  jobs = [];
  setDownloadRunner(runner);
  useDownloadStore.setState({ items: [], hidden: false });
});
afterEach(() => setDownloadRunner());

it("runs two at once and starts the next when one finishes", async () => {
  const { enqueue } = useDownloadStore.getState();
  enqueue({ url: "a", title: "A" });
  enqueue({ url: "b", title: "B" });
  enqueue({ url: "c", title: "C" });
  await flush();
  expect(MAX_RUNNING).toBe(2);
  expect(jobs.map((job) => job.url)).toEqual(["a", "b"]);
  expect(states()).toEqual(["saving", "saving", "waiting"]);
  jobs[0].resolve(10);
  await flush();
  expect(states()).toEqual(["done", "saving", "saving"]);
  expect(jobs.map((job) => job.url)).toEqual(["a", "b", "c"]);
  expect(useDownloadStore.getState().items[0]).toMatchObject({ bytes: 10 });
});

it("marks a failure with where it got to and retries it", async () => {
  const id = useDownloadStore.getState().enqueue({ url: "a", title: "A" });
  await flush();
  jobs[0].reject(new Error("Connection lost"));
  await flush();
  expect(useDownloadStore.getState().items[0]).toMatchObject({ state: "failed", failedAt: 0.1, error: "Connection lost" });
  useDownloadStore.getState().retry(id);
  await flush();
  expect(jobs).toHaveLength(2);
  expect(useDownloadStore.getState().items[0]).toMatchObject({ state: "saving", failedAt: undefined, error: undefined });
  jobs[1].resolve(5);
  await flush();
  expect(states()).toEqual(["done"]);
});

it("cancel aborts a running download, removes it and frees its slot", async () => {
  const { enqueue } = useDownloadStore.getState();
  const first = enqueue({ url: "a" });
  enqueue({ url: "b" });
  const third = enqueue({ url: "c" });
  await flush();
  useDownloadStore.getState().cancel(first);
  await flush();
  expect(jobs[0].signal.aborted).toBe(true);
  expect(useDownloadStore.getState().items.map((item) => item.id)).not.toContain(first);
  expect(jobs.map((job) => job.url)).toEqual(["a", "b", "c"]);
  useDownloadStore.getState().cancel(third);
  await flush();
  expect(states()).toEqual(["saving"]);
});

it("cancel removes a waiting download without starting it", async () => {
  const { enqueue } = useDownloadStore.getState();
  enqueue({ url: "a" });
  enqueue({ url: "b" });
  const waiting = enqueue({ url: "c" });
  await flush();
  useDownloadStore.getState().cancel(waiting);
  jobs[0].resolve(1);
  await flush();
  expect(jobs.map((job) => job.url)).toEqual(["a", "b"]);
  expect(states()).toEqual(["done", "saving"]);
});

it("close hides the dock and clears finished rows; a new download shows it again", async () => {
  const { enqueue } = useDownloadStore.getState();
  enqueue({ url: "a" });
  await flush();
  jobs[0].resolve(1);
  await flush();
  useDownloadStore.getState().close();
  expect(useDownloadStore.getState()).toMatchObject({ items: [], hidden: true });
  enqueue({ url: "b" });
  expect(useDownloadStore.getState().hidden).toBe(false);
});
