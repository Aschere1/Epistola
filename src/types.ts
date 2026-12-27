export type DraftPhoto = {
  data: string;
  caption?: string;
};

export type LetterPhoto = {
  id: string;
  caption: string;
};

export type Excerpt = {
  id: string;
  lid: string;
  quote: string;
  note: string;
  created: number;
};

export type Draft = {
  face?: string;
  ruled?: number;
  music?: string;
  paper?: string;
  wax?: string;
  deliverAt?: number;
  photos?: DraftPhoto[];
  id: string;
  title: string;
  body: string;
  pen: string;
  stamp: number;
  parent: string;
  created: number;
};

export type Letter = Omit<Draft, "photos"> & {
  author: number;
  receipt: string;
  seen: number | null;
  star: number;
  alarm: number;
  pendingDelivery?: boolean;
  photos?: LetterPhoto[];
  bodyLength?: number;
  bodyLoaded?: boolean;
  snippet?: string;
};

export type User = {
  login?: string;
  id: number;
  name: string;
  notify: string;
  receipts: number;
};

export type Notice = {
  seq: number;
  lid: string;
  kind: "letter" | "receipt" | "bookmark";
  created: number;
};

export type Profile = {
  reading?: string;
  listening?: string;
  thinking?: string;
  weather?: string;
  avatar: string;
  signature: string;
  bio: string;
  mood: string;
  share: number;
  online: boolean | null;
};

export type State = {
  drafts?: { id: string; revision: number; value: Draft | null }[];
  excerpts?: Excerpt[];
  profile: Profile;
  friend: Profile;
  notices?: Notice[];
  demo: boolean;
  user?: User;
  partner: string;
  letters: Letter[];
  channels: string[];
  failed: number;
  csrf?: string;
};

export type LoggedInState = State & { user: User };

export type Props = {
  state: LoggedInState;
  page: string;
  say: (s: string) => void;
  act: (a: string, p: object, msg?: string) => Promise<boolean>;
};

export const noticeName = {
  letter: "新信抵达",
  receipt: "收到回执",
  bookmark: "书签提醒",
};

export const recent = [
  ["reading", "最近在读"],
  ["listening", "最近在听"],
  ["thinking", "最近在想"],
  ["weather", "窗外天气"],
] as const;

export const names = ["湖畔", "灯塔", "山茶", "石桥"];

export const papers = [
  ["classic", "象牙笺"],
  ["lake", "松间"],
  ["rose", "山茶"],
  ["night", "月蓝"],
  ["honey", "旧金"],
  ["blank", "素白"],
];

export const music: Record<string, string> = {
  shore: "湖岸慢笺",
  meadow: "晨光牧野",
  stroll: "午后杂货铺",
  porch: "暮色小径",
  rain: "春雨茶室",
  snow: "冬夜炉火",
};

export const faces = [
  ["song", "原版宋体"],
  ["pen", "龙藏手书"],
  ["brush", "马善政毛笔"],
];

export const samples = [
  { id: "olea", title: "橄榄手札", latin: "Olea", defaultWax: "olive" },
  {
    id: "camellia",
    title: "山茶花笺",
    latin: "Camellia",
    defaultWax: "camellia",
  },
  { id: "marina", title: "远海来信", latin: "Marina", defaultWax: "compass" },
  { id: "nocturne", title: "星夜观测", latin: "Nocturne", defaultWax: "moon" },
  { id: "wisteria", title: "紫藤庭院", latin: "Wisteria", defaultWax: "fleur" },
  { id: "alpine", title: "雪松木屋", latin: "Alpine", defaultWax: "snow" },
] as const;

export const waxSeals = [
  {
    id: "fleur",
    label: "古典花饰",
    bg: "#8c2b21",
    rim: "#b74e3d",
    ink: "#f7dfb9",
  },
  {
    id: "olive",
    label: "橄榄枝",
    bg: "#4a5d3b",
    rim: "#6d8358",
    ink: "#ece2bf",
  },
  {
    id: "camellia",
    label: "山茶花",
    bg: "#a0363b",
    rim: "#c6585b",
    ink: "#fbe7d4",
  },
  {
    id: "moon",
    label: "新月星辉",
    bg: "#293556",
    rim: "#465884",
    ink: "#f2d68d",
  },
  {
    id: "snow",
    label: "冬日雪花",
    bg: "#761f28",
    rim: "#9d3a43",
    ink: "#f7ece2",
  },
  {
    id: "compass",
    label: "航海罗盘",
    bg: "#8a662b",
    rim: "#b58b43",
    ink: "#fff2d0",
  },
] as const;

export function resolveWax(paper?: string, wax?: string): string {
  if (wax && waxSeals.some((w) => w.id === wax)) return wax;
  const match = samples.find((s) => s.id === paper);
  return match ? match.defaultWax : "fleur";
}

export const date = (v: number) =>
  new Date(v).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export const dateTimeShort = (v: number) =>
  new Date(v).toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export const when = (v: number) => new Date(v).toLocaleString("zh-CN");

export const route = () => location.hash.slice(1) || "desk";

export function go(to: string) {
  location.hash = to;
}
