import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
export const key = () => randomBytes(24).toString("base64url");
export const digest = (v) => createHash("sha256").update(v).digest("hex");
export function openDB(demo = false) {
  const dir = process.env.DATA_DIR || "data";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(
    dir + (demo ? "/demo.sqlite" : "/letters.sqlite"),
  );
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
create table if not exists users(id integer primary key check(id in(1,2)),secret text unique,name text,notify text default 'off',receipts integer default 0);
create table if not exists passwords(uid integer primary key,login text unique not null,salt text not null,verifier text not null);
create table if not exists sessions(token text primary key,uid int,expires int);
create table if not exists letters(id text primary key,author int,title text,body text,pen text,stamp int,parent text,created int,receipt text,opened int);
create table if not exists marks(uid int,lid text,star int default 0,alarm int default 0,primary key(uid,lid));
create table if not exists notices(seq integer primary key autoincrement,uid integer not null,lid text not null,kind text not null,created integer not null);
create index if not exists notice_user on notices(uid,seq);
create table if not exists jobs(id integer primary key,uid int,kind text,attempts int default 0,due int);
`);
  if (demo && !db.prepare("select * from users").get()) {
    db.exec("insert into users(id,name) values(1,'林川'),(2,'远舟')");
    const samples = [
      [
        2,
        "在湖边等一场日落",
        "林川，\n\n傍晚经过湖边，看到有人把一把旧椅子搬到岸上。那人摊开书，隔一会儿就抬头看一眼水面。我也找了个地方坐下。\n\n本来只想等五分钟，后来连最后一班船靠岸都看完了。水面从银白一点点变成了铜色。\n\n把那一刻的湖水寄给你。",
        0,
      ],
      [
        1,
        "写在灯塔熄灭之前",
        "远舟，\n\n那晚沿着堤岸一直走，灯塔的光每隔几秒就从肩膀越过。突然想起，你上次问我，假如能住在一本书里，我会选哪一本。\n\n我大概会选一本旧航海日志。",
        1,
      ],
      [
        2,
        "山茶花开的日子",
        "今天在旧书里翻到一张车票，背面只有一句铅笔字，山茶花开了。\n\n那就回去看看吧。",
        2,
      ],
      [
        1,
        "那座桥的另一边",
        "早春刚到的时候，我们可以去桥的另一边看看。那里有一家只在周末开门的旧书铺。",
        3,
      ],
      [2, "松林里的风", "窗外起风了。希望你那边也有一个凉爽的傍晚。", 0],
    ];
    samples.forEach(([a, t, b, s], i) =>
      db
        .prepare("insert into letters values(?,?,?,?,?,?,?,?,?,?)")
        .run(
          "example" + i,
          a,
          t,
          b,
          a === 1 ? "林川" : "远舟",
          s,
          "",
          Date.now() - (i * 3 + 1) * 86400000,
          i ? "展信甚喜" : "",
          i ? 1 : 0,
        ),
    );
  }
  return db;
}
export function atomic(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    let result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
