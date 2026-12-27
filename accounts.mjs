import { key, digest, openDB, atomic } from "./db.mjs";
const db = openDB();
const rotate = process.argv[2];
if (rotate && !["1", "2"].includes(rotate))
  throw Error("只接受账户编号 1 或 2");
for (const id of [1, 2]) {
  if (
    rotate
      ? +rotate !== id
      : db.prepare("select id from users where id=?").get(id)
  )
    continue;
  let secret = key();
  atomic(db, () => {
    db.prepare("delete from passwords where uid=?").run(id);
    db.prepare(
      "insert into users(id,secret,name) values(?,?,?) on conflict(id) do update set secret=excluded.secret",
    ).run(id, digest(secret), id === 1 ? "青禾" : "南风");
    db.prepare("delete from sessions where uid=?").run(id);
  });
  console.log(
    "账户",
    id,
    "一次性邀请码（仅显示一次，请保存在密码管理器）",
    secret,
  );
}
db.close();
