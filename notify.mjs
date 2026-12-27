import nodemailer from "nodemailer";
const E = process.env;
export function channels(uid) {
  return [
    "off",
    ...(E.PUSHPLUS_TOKEN && E["PUSH_" + uid] ? ["wechat"] : []),
    ...(E.SMTP_HOST && E.SMTP_USER && E.SMTP_PASS && E["EMAIL_" + uid]
      ? ["mail"]
      : []),
  ];
}
export function enqueue(db, uid, kind, lid) {
  db.prepare("insert into notices(uid,lid,kind,created) values(?,?,?,?)").run(
    uid,
    lid,
    kind,
    Date.now(),
  );
  const u = db.prepare("select * from users where id=?").get(uid);
  if (u.notify !== "off" && (kind !== "receipt" || u.receipts))
    db.prepare("insert into jobs(uid,kind,due)values(?,?,?)").run(
      uid,
      kind,
      Date.now(),
    );
}
export async function deliver(channel, uid, kind) {
  const title =
    "Epistola · " +
    {
      letter: "有一封新来信",
      receipt: "收到一枚回执",
      bookmark: "翻翻夹过书签的信吧",
      test: "试投成功",
    }[kind];
  const text = "空闲时，回到书桌看看吧。 " + E.ORIGIN;
  if (channel === "wechat") {
    const to = E["PUSH_" + uid];
    const r = await fetch("https://www.pushplus.plus/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        token: E.PUSHPLUS_TOKEN,
        title,
        content: text,
        template: "txt",
        channel: "wechat",
        ...(to === "self" ? {} : { to }),
      }),
    });
    if (!r.ok || (await r.json()).code !== 200) throw Error("推送未受理");
  } else if (channel === "mail") {
    const mail = nodemailer.createTransport({
      host: E.SMTP_HOST,
      port: 465,
      secure: true,
      auth: { user: E.SMTP_USER, pass: E.SMTP_PASS },
      connectionTimeout: 12000,
      socketTimeout: 20000,
    });
    await mail.sendMail({
      from: E.SMTP_USER,
      to: E["EMAIL_" + uid],
      subject: title,
      text,
    });
  } else throw Error("未配置");
}
export function releaseScheduled(db) {
  const now = Date.now();
  for (const s of db
    .prepare(
      "select sc.lid, sc.deliver_at, l.author from schedules sc join letters l on l.id=sc.lid where sc.delivered=0 and sc.deliver_at<=?",
    )
    .all(now)) {
    db.exec("begin immediate");
    try {
      if (
        db
          .prepare(
            "update schedules set delivered=1 where lid=? and delivered=0",
          )
          .run(s.lid).changes
      ) {
        db.prepare("update letters set created=? where id=?").run(
          s.deliver_at,
          s.lid,
        );
        enqueue(db, 3 - s.author, "letter", s.lid);
      }
      db.exec("commit");
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  }
}
export async function tick(db, send = deliver) {
  releaseScheduled(db);
  for (const m of db
    .prepare("select * from marks where alarm>0 and alarm<=?")
    .all(Date.now())) {
    db.exec("begin immediate");
    try {
      if (
        db
          .prepare(
            "update marks set alarm=-alarm where uid=? and lid=? and alarm=?",
          )
          .run(m.uid, m.lid, m.alarm).changes
      )
        enqueue(db, m.uid, "bookmark", m.lid);
      db.exec("commit");
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  }
  for (const j of db
    .prepare(
      "select jobs.*,notify,receipts from jobs join users on users.id=jobs.uid where due<=? and attempts<5 limit 10",
    )
    .all(Date.now())) {
    try {
      if (j.notify !== "off" && (j.kind !== "receipt" || j.receipts))
        await send(j.notify, j.uid, j.kind);
      db.prepare("delete from jobs where id=?").run(j.id);
    } catch {
      db.prepare("update jobs set attempts=attempts+1,due=? where id=?").run(
        Date.now() + 60000 * 4 ** j.attempts,
        j.id,
      );
    }
  }
}
