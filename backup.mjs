import { backup, DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  scryptSync,
} from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  unlinkSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
const pass = process.env.BACKUP_KEY,
  dir = process.env.DATA_DIR || "data",
  dest = process.env.BACKUP_DIR || "backups";
if (!pass || pass.length < 32)
  throw Error("BACKUP_KEY 需为独立随机密钥，至少32字符");
const source = process.argv[2];
const derive = (s) => scryptSync(pass, s, 32);
if (source) {
  const target = process.argv[3];
  if (!target || existsSync(target)) throw Error("请指定全新的恢复目录");
  const buf = readFileSync(source);
  const dec = createDecipheriv(
    "aes-256-gcm",
    derive(buf.subarray(0, 16)),
    buf.subarray(16, 28),
  );
  dec.setAuthTag(buf.subarray(28, 44));
  const raw = Buffer.concat([dec.update(buf.subarray(44)), dec.final()]);
  mkdirSync(target, { mode: 0o700 });
  const f = join(target, "letters.sqlite");
  writeFileSync(f, raw, { mode: 0o600, flag: "wx" });
  const db = new DatabaseSync(f);
  if (db.prepare("pragma integrity_check").get().integrity_check !== "ok")
    throw Error("恢复检查失败");
  db.exec("delete from sessions; delete from jobs");
  console.log(
    "恢复成功，已清除旧会话和待发通知。信件数",
    db.prepare("select count(*) n from letters").get().n,
  );
  db.close();
} else {
  const db = new DatabaseSync(join(dir, "letters.sqlite"), { readOnly: true });
  mkdirSync(dest, { mode: 0o700, recursive: true });
  const tmp = join(dir, ".snapshot-" + randomBytes(12).toString("hex"));
  try {
    await backup(db, tmp);
    const salt = randomBytes(16),
      iv = randomBytes(12);
    const enc = createCipheriv("aes-256-gcm", derive(salt), iv);
    const payload = Buffer.concat([enc.update(readFileSync(tmp)), enc.final()]);
    const out = join(dest, "epistola-" + Date.now() + ".enc");
    writeFileSync(out, Buffer.concat([salt, iv, enc.getAuthTag(), payload]), {
      mode: 0o600,
      flag: "wx",
    });
    console.log(out);
  } finally {
    db.close();
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}
