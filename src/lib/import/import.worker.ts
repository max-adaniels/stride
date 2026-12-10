/// <reference lib="webworker" />
import { createFetchImportClient } from "./client";
import { createImportController, type WorkerIn, type WorkerOut } from "./worker-controller";

const controller = createImportController(
  (m: WorkerOut) => self.postMessage(m),
  // Workers can fail to resolve relative URLs (for example blob-based workers), so pass the site origin.
  createFetchImportClient(self.location.origin),
);

self.onmessage = (event: MessageEvent<WorkerIn>) => {
  void controller.onMessage(event.data);
};
