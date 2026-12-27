import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Per-process database file — must run before any app module reads DB_FILE.
const file = path.join(os.tmpdir(), `codenova-test-${process.pid}-${Date.now()}.db`);
process.env.DB_FILE = file;
try {
  fs.rmSync(file, { force: true });
  fs.rmSync(`${file}-wal`, { force: true });
  fs.rmSync(`${file}-shm`, { force: true });
} catch {
  // best effort
}
