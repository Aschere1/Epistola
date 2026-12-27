import { Feather } from "lucide-react";
import { names, type Profile } from "../types";

export function Brand() {
  return (
    <a className="brand" href="#desk">
      <Feather size={34} />
      <span>Epistola</span>
    </a>
  );
}

export function Postage({ n }: { n: number }) {
  return <span aria-label={names[n] + "邮票"} className={"stamp s" + n} />;
}

export function Portrait({ p, name }: { p: Profile; name: string }) {
  return p.avatar ? (
    <img alt="头像" className="portrait" src={p.avatar} />
  ) : (
    <span className="portrait">{Array.from(name)[0]}</span>
  );
}
