import fs from 'node:fs';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { loadChessData } from '../engine/chess';
import { readRecord } from '../engine/record';
import { buildMatchReview, briefFromReview, type LocalHistoryMatchItem } from '../engine/review';
import { cacheName, type listCareerRecords } from './career-index';

const { files, root, cacheDir, reset } = workerData as {
  files: ReturnType<typeof listCareerRecords>;
  root: string;
  cacheDir: string;
  reset: boolean;
};
const cacheFile = path.join(cacheDir, cacheName);
type Cache = Record<string, { sig: string; item: LocalHistoryMatchItem }>;
let cache: Cache = {};
if (!reset)
  try {
    cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) || {};
  } catch {
    /* first launch */
  }
const fresh: Cache = {};
const rows: LocalHistoryMatchItem[] = [];
const queue = files.filter(({ file, size, mtimeMs }) => {
  const hit = cache[file];
  if (
    !hit ||
    hit.sig !== mtimeMs + ':' + size ||
    hit.item?.file !== file ||
    !Array.isArray(hit.item.bondDetails) ||
    !Array.isArray(hit.item.lineup)
  )
    return true;
  fresh[file] = hit;
  rows.push(hit.item);
  return false;
});
let done = rows.length;
const send = (final = false) => parentPort!.postMessage({ rows, done, final });
function checkpoint() {
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile + '.tmp', JSON.stringify(fresh));
    fs.renameSync(cacheFile + '.tmp', cacheFile);
  } catch {
    /* read-only user directory: keep the in-memory result */
  }
}
if (queue.length) {
  if (done) send();
  const chess = loadChessData(root);
  for (const { file, size, mtimeMs } of queue) {
    try {
      const rec = readRecord(file);
      if (!rec.frames.length) throw new Error('empty');
      const rev = buildMatchReview(rec, chess);
      if (!rev.rounds.length) throw new Error('missing rounds');
      const brief = briefFromReview(rev);
      const item = { ...brief, sameBuild: false };
      rows.push(item);
      fresh[file] = { sig: mtimeMs + ':' + size, item };
    } catch {
      /* damaged files stay available in the sidebar for management */
    }
    done++;
    if (done === 1 || done % 5 === 0) {
      checkpoint();
      send();
    }
  }
}
if (queue.length || Object.keys(cache).length !== rows.length || reset) checkpoint();
send(true);
