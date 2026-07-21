import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

interface ScrapeFailureEntry {
  at: string;
  dateKey: string;
  message: string;
  name: string;
  refresh: boolean;
}

const maxFailureEntries = 200;
const cacheDirectory = path.join(process.cwd(), ".cache");
const failureLogFilePath = path.join(cacheDirectory, "scrape-failures.json");
let failureLog: ScrapeFailureEntry[] = [];
let failureLogLoadPromise = null;
let failureLogSavePromise = Promise.resolve();

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function normalizeFailureEntries(entries: unknown) {
  return Array.isArray(entries)
    ? entries
        .filter(
          (entry) =>
            entry &&
            typeof entry.at === "string" &&
            typeof entry.dateKey === "string" &&
            typeof entry.message === "string" &&
            typeof entry.name === "string" &&
            typeof entry.refresh === "boolean",
        )
        .slice(-maxFailureEntries)
    : [];
}

async function readFailureLogFromDisk() {
  try {
    const contents = await readFile(failureLogFilePath, "utf8");

    if (!contents.trim()) {
      failureLog = [];
      return;
    }

    failureLog = normalizeFailureEntries(JSON.parse(contents));
  } catch (error) {
    if (error.code === "ENOENT") {
      failureLog = [];
      return;
    }

    console.warn(`Scrape failure log load failed: ${error.message}`);
  }
}

async function loadFailureLog({ force = false } = {}) {
  if (force) {
    failureLogLoadPromise = readFailureLogFromDisk();
  } else if (!failureLogLoadPromise) {
    failureLogLoadPromise = readFailureLogFromDisk();
  }

  return failureLogLoadPromise;
}

async function saveFailureLog() {
  failureLogSavePromise = failureLogSavePromise
    .catch(() => {})
    .then(async () => {
      await mkdir(cacheDirectory, { recursive: true });

      const temporaryPath = `${failureLogFilePath}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(failureLog, null, 2)}\n`);
      await rename(temporaryPath, failureLogFilePath);
    })
    .catch((error) => {
      console.warn(`Scrape failure log save failed: ${error.message}`);
    });

  return failureLogSavePromise;
}

export async function recordScrapeFailure({
  dateKey,
  error,
  name,
  refresh,
}: {
  dateKey: string;
  error: unknown;
  name: string;
  refresh: boolean;
}) {
  await loadFailureLog();

  failureLog = [
    ...failureLog,
    {
      at: new Date().toISOString(),
      dateKey,
      message: errorMessage(error),
      name,
      refresh,
    },
  ].slice(-maxFailureEntries);

  await saveFailureLog();
}

export async function getRecentScrapeFailures(limit = 20) {
  await loadFailureLog({ force: true });

  return failureLog.slice(-limit).reverse();
}

export async function getRecentScrapeFailuresFromDisk(limit = 20) {
  await loadFailureLog({ force: true });

  return failureLog.slice(-limit).reverse();
}
