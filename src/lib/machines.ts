export type DeviceKind = "aircon" | "rice" | "coffee" | "imported";

export type Control = {
  id: string;
  label: string;
  icon?: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
};

export type TaskStep = {
  controlId: string;
  instruction: string;
  location: string;
  display?: string;
  effect?: Partial<MachineState>;
};

export type MachineState = {
  power: boolean;
  mode: string;
  temperature: number;
  fan: string;
  quiet: boolean;
  turbo: boolean;
  swing: boolean;
  program: string;
  timerHours: number;
  started: boolean;
  strength: string;
  milk: boolean;
};

export type MachineTask = {
  id: string;
  title: string;
  target: string;
  reason: string;
  queryHints: string[];
  steps: TaskStep[];
  pathMode?: "deterministic" | "observe-required" | "recorded";
  observation?: string;
  targetState?: Partial<MachineState>;
};

export type Machine = {
  id: string;
  kind: DeviceKind;
  name: string;
  room: string;
  icon: string;
  model: string;
  controls: Control[];
  tasks: MachineTask[];
  photoUrl?: string;
  imported?: boolean;
};

const acControls: Control[] = [
  { id: "power", label: "开/关", icon: "⏻", x: 18, y: 35 },
  { id: "mode", label: "模式", icon: "◉", x: 64, y: 35 },
  { id: "temp-up", label: "温度＋", icon: "+", x: 18, y: 50 },
  { id: "temp-down", label: "温度－", icon: "−", x: 64, y: 50 },
  { id: "fan", label: "风速", icon: "〰", x: 18, y: 65 },
  { id: "swing", label: "摆风", icon: "↕", x: 64, y: 65 },
  { id: "quiet", label: "静音", icon: "◔", x: 18, y: 81 },
  { id: "turbo", label: "强力", icon: "⚡", x: 64, y: 81 },
];

const riceControls: Control[] = [
  { id: "rice", label: "煮饭", icon: "🍚", x: 13, y: 28 },
  { id: "quick", label: "快煮", icon: "⚡", x: 38, y: 28 },
  { id: "porridge", label: "杂粮粥", icon: "🌾", x: 63, y: 28 },
  { id: "soup", label: "煲汤", icon: "🥣", x: 13, y: 58 },
  { id: "timer", label: "预约", icon: "◷", x: 38, y: 58 },
  { id: "cancel", label: "保温/取消", icon: "↺", x: 63, y: 58 },
  { id: "start", label: "开始", icon: "▶", x: 38, y: 83, w: 38 },
];

const coffeeControls: Control[] = [
  { id: "power", label: "电源", icon: "⏻", x: 17, y: 23 },
  { id: "espresso", label: "浓缩", icon: "☕", x: 60, y: 23 },
  { id: "milk", label: "奶泡", icon: "◒", x: 17, y: 52 },
  { id: "strength", label: "浓度", icon: "●●", x: 60, y: 52 },
  { id: "clean", label: "清洁", icon: "✦", x: 17, y: 80 },
  { id: "start", label: "开始", icon: "▶", x: 60, y: 80 },
];

export const presetMachines: Machine[] = [
  {
    id: "living-ac",
    kind: "aircon",
    name: "客厅空调",
    room: "客厅",
    icon: "❄️",
    model: "通用空调遥控器",
    controls: acControls,
    tasks: [
      {
        id: "quiet-cool",
        title: "凉快一点，但别太吵",
        target: "制冷 26°C · 自动风 · 静音",
        reason: "先归位，再设温度和静音；不管它现在是什么状态都不会走偏。",
        queryHints: ["凉快", "不吵", "安静", "静音", "睡觉"],
        pathMode: "observe-required",
        observation: "先看一眼屏幕：没亮就开机；已经亮着就从模式开始。看到雪花或静音标记时按条件停下。",
        targetState: { power: true, mode: "制冷", temperature: 26, quiet: true, turbo: false },
        steps: [
          { controlId: "power", instruction: "如果屏幕没亮，先按 开/关；亮着就不用按", location: "遥控器屏幕下方左侧", display: "ON", effect: { power: true } },
          { controlId: "mode", instruction: "按 模式，看到雪花就停下", location: "遥控器屏幕下方右侧", display: "❄ 制冷", effect: { mode: "制冷" } },
          { controlId: "temp-down", instruction: "按 温度－，直到屏幕显示 26°C", location: "遥控器中部右侧的减号键", display: "26°C", effect: { temperature: 26 } },
          { controlId: "quiet", instruction: "没有静音标记才按 静音；已经有就保持", location: "遥控器底部左侧", display: "26°C  静音", effect: { quiet: true, turbo: false } },
        ],
      },
      {
        id: "fast-cool",
        title: "尽快凉下来",
        target: "制冷 20°C · 强力风",
        reason: "先切到制冷，再降温并打开强力；静音会自动退出。",
        queryHints: ["最凉", "很热", "快点", "强力", "降温"],
        pathMode: "observe-required",
        observation: "先看屏幕是否亮着，并在雪花、20°C、强力标记出现时停下。",
        targetState: { power: true, mode: "制冷", temperature: 20, turbo: true, quiet: false },
        steps: [
          { controlId: "power", instruction: "如果屏幕没亮，先按 开/关；亮着就不用按", location: "遥控器屏幕下方左侧", display: "ON", effect: { power: true } },
          { controlId: "mode", instruction: "按 模式，看到雪花就停下", location: "遥控器屏幕下方右侧", display: "❄ 制冷", effect: { mode: "制冷" } },
          { controlId: "temp-down", instruction: "按住 温度－，直到屏幕显示 20°C", location: "遥控器中部右侧的减号键", display: "20°C", effect: { temperature: 20 } },
          { controlId: "turbo", instruction: "没有强力标记才按 强力；静音会自动退出", location: "遥控器底部右侧", display: "20°C  强力", effect: { turbo: true, quiet: false } },
        ],
      },
    ],
  },
  {
    id: "kitchen-rice",
    kind: "rice",
    name: "厨房电饭煲",
    room: "厨房",
    icon: "🍚",
    model: "七键电饭煲",
    controls: riceControls,
    tasks: [
      {
        id: "rice-hour",
        title: "蒸一锅饭，一小时后开饭",
        target: "煮饭 · 预约 1 小时 · 开始",
        reason: "先取消旧程序，再明确选择煮饭和预约时间，避免从煲汤状态直接启动。",
        queryHints: ["煮饭", "米饭", "一小时", "开饭"],
        pathMode: "deterministic",
        targetState: { program: "煮饭", timerHours: 1, started: true },
        steps: [
          { controlId: "cancel", instruction: "先按 取消，把之前的程序清掉", location: "面板右下方", display: "待机", effect: { program: "待机", timerHours: 0, started: false } },
          { controlId: "rice", instruction: "再按 煮饭，确认当前做的是米饭", location: "面板左上方", display: "煮饭", effect: { program: "煮饭" } },
          { controlId: "timer", instruction: "按 预约，把时间设为 1 小时", location: "面板中下方", display: "预约 1:00", effect: { timerHours: 1 } },
          { controlId: "start", instruction: "最后按 开始，看到灯亮就可以走了", location: "面板最下方的大键", display: "煮饭 · 已开始", effect: { started: true } },
        ],
      },
      {
        id: "porridge",
        title: "煮一锅杂粮粥",
        target: "杂粮粥 · 开始",
        reason: "先清空旧程序，再选杂粮粥；不会误落到煲汤档。",
        queryHints: ["粥", "杂粮", "早餐"],
        pathMode: "deterministic",
        targetState: { program: "杂粮粥", started: true },
        steps: [
          { controlId: "cancel", instruction: "先按 取消，回到待机", location: "面板右下方", display: "待机", effect: { program: "待机", timerHours: 0, started: false } },
          { controlId: "porridge", instruction: "按 杂粮粥，屏幕会显示粥档", location: "面板右上方", display: "杂粮粥", effect: { program: "杂粮粥" } },
          { controlId: "start", instruction: "按 开始，等它自己煮好", location: "面板最下方的大键", display: "杂粮粥 · 已开始", effect: { started: true } },
        ],
      },
      {
        id: "one-person-rice",
        title: "一个人的饭",
        target: "½ 杯米 · 水位 0.7 · 煮饭",
        reason: "一个成年人先用半杯米，水到内胆约 0.7 刻度；饭量偏大再加四分之一杯。",
        queryHints: ["一个人", "一人", "半杯", "少量", "自己吃"],
        pathMode: "deterministic",
        targetState: { program: "煮饭", started: true },
        steps: [
          { controlId: "cancel", instruction: "放好半杯米和对应水量后，先按 取消归位", location: "面板右下方", display: "待机", effect: { program: "待机", timerHours: 0, started: false } },
          { controlId: "rice", instruction: "按 煮饭，确认不是粥或汤", location: "面板左上方", display: "煮饭", effect: { program: "煮饭" } },
          { controlId: "start", instruction: "按 开始，看到煮饭灯亮就完成", location: "面板最下方的大键", display: "煮饭 · 已开始", effect: { started: true } },
        ],
      },
      {
        id: "braise-beef",
        title: "炖牛筋，但没有牛筋档",
        target: "煲汤档 · 2 小时",
        reason: "这台机器没有牛筋专档；煲汤档的持续加热最接近慢炖，先焯水会更稳。",
        queryHints: ["牛筋", "慢炖", "炖肉", "排骨", "没有档"],
        pathMode: "deterministic",
        targetState: { program: "煲汤", timerHours: 2, started: true },
        steps: [
          { controlId: "cancel", instruction: "先按 取消，把旧程序清掉", location: "面板右下方", display: "待机", effect: { program: "待机", timerHours: 0, started: false } },
          { controlId: "soup", instruction: "按 煲汤，使用最接近慢炖的持续加热", location: "面板左下方", display: "煲汤", effect: { program: "煲汤" } },
          { controlId: "timer", instruction: "按 预约/时间，设到 2 小时", location: "面板中下方", display: "煲汤 · 2:00", effect: { timerHours: 2 } },
          { controlId: "start", instruction: "最后按 开始", location: "面板最下方的大键", display: "煲汤 · 已开始", effect: { started: true } },
        ],
      },
    ],
  },
  {
    id: "office-coffee",
    kind: "coffee",
    name: "办公室咖啡机",
    room: "办公室",
    icon: "☕",
    model: "六键意式咖啡机",
    controls: coffeeControls,
    tasks: [
      {
        id: "latte",
        title: "做一杯温和的拿铁",
        target: "浓缩 · 奶泡 · 开始",
        reason: "一份浓缩配一份奶泡，默认用上次记住的温和浓度。",
        queryHints: ["拿铁", "咖啡", "奶", "温和"],
        pathMode: "observe-required",
        observation: "先确认屏幕是否亮着；亮着就从浓缩开始，没亮再按电源。",
        targetState: { power: true, program: "拿铁", milk: true, started: true },
        steps: [
          { controlId: "power", instruction: "屏幕没亮才按 电源；亮着就保持", location: "面板左上方", display: "预热中", effect: { power: true } },
          { controlId: "espresso", instruction: "按 浓缩，选择一份咖啡", location: "面板右上方", display: "浓缩 ×1", effect: { program: "浓缩" } },
          { controlId: "milk", instruction: "按 奶泡，加入一份热奶泡", location: "面板左侧中间", display: "浓缩 + 奶泡", effect: { milk: true, program: "拿铁" } },
          { controlId: "start", instruction: "按 开始，把杯子留在出液口下", location: "面板右下方", display: "制作中…", effect: { started: true } },
        ],
      },
    ],
  },
];

export const scanTemplates: Record<Exclude<DeviceKind, "imported">, Control[]> = {
  aircon: acControls,
  rice: riceControls,
  coffee: coffeeControls,
};

export function pickTask(machine: Machine, query: string): MachineTask | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return machine.tasks[0] ?? null;
  let best: { task: MachineTask; score: number } | null = null;
  for (const task of machine.tasks) {
    const score = task.queryHints.reduce(
      (sum, hint) => sum + (normalized.includes(hint.toLowerCase()) ? hint.length : 0),
      0,
    );
    if (!best || score > best.score) best = { task, score };
  }
  return best?.score ? best.task : machine.tasks[0] ?? null;
}
