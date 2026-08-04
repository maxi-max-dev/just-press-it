import type { Control, Machine, MachineState, MachineTask } from "./machines";

export type ExecutionSession = {
  stepIndex: number;
  state: MachineState;
  wrongPresses: number;
  complete: boolean;
};

export type PressResult = {
  session: ExecutionSession;
  correct: boolean;
  control: Control;
};

export const DEFAULT_MACHINE_STATE: MachineState = {
  power: false,
  mode: "送风",
  temperature: 27,
  fan: "自动",
  quiet: false,
  turbo: false,
  swing: false,
  program: "待机",
  timerHours: 0,
  started: false,
  strength: "温和",
  milk: false,
};

export function createExecutionSession(initial?: Partial<MachineState>): ExecutionSession {
  return {
    stepIndex: 0,
    state: { ...DEFAULT_MACHINE_STATE, ...initial },
    wrongPresses: 0,
    complete: false,
  };
}

function cycle(current: string, values: string[]) {
  const index = values.indexOf(current);
  return values[(index + 1 + values.length) % values.length];
}

export function applyControl(state: MachineState, machine: Machine, controlId: string): MachineState {
  const next = { ...state };

  if (machine.kind === "aircon") {
    if (controlId === "power") next.power = !next.power;
    if (controlId === "mode") next.mode = cycle(next.mode, ["送风", "制冷", "除湿", "制热"]);
    if (controlId === "temp-up") next.temperature = Math.min(30, next.temperature + 1);
    if (controlId === "temp-down") next.temperature = Math.max(16, next.temperature - 1);
    if (controlId === "fan") next.fan = cycle(next.fan, ["自动", "低", "中", "高"]);
    if (controlId === "swing") next.swing = !next.swing;
    if (controlId === "quiet") {
      next.quiet = !next.quiet;
      if (next.quiet) next.turbo = false;
    }
    if (controlId === "turbo") {
      next.turbo = !next.turbo;
      if (next.turbo) next.quiet = false;
    }
  } else if (machine.kind === "rice") {
    if (controlId === "cancel") Object.assign(next, { program: "待机", timerHours: 0, started: false });
    if (controlId === "rice") next.program = "煮饭";
    if (controlId === "quick") next.program = "快煮";
    if (controlId === "porridge") next.program = "杂粮粥";
    if (controlId === "soup") next.program = "煲汤";
    if (controlId === "timer") next.timerHours = next.timerHours >= 12 ? 0 : next.timerHours + 1;
    if (controlId === "start") next.started = true;
  } else if (machine.kind === "coffee") {
    if (controlId === "power") next.power = !next.power;
    if (controlId === "espresso") next.program = "浓缩";
    if (controlId === "milk") next.milk = !next.milk;
    if (controlId === "strength") next.strength = cycle(next.strength, ["温和", "标准", "浓郁"]);
    if (controlId === "clean") next.program = "清洁";
    if (controlId === "start") next.started = true;
  } else {
    next.program = machine.controls.find((control) => control.id === controlId)?.label ?? next.program;
  }

  return next;
}

export function pressControl(
  session: ExecutionSession,
  machine: Machine,
  task: MachineTask,
  controlId: string,
): PressResult {
  const control = machine.controls.find((item) => item.id === controlId);
  if (!control) throw new Error(`Unknown control: ${controlId}`);
  if (session.complete) return { session, correct: false, control };

  const expected = task.steps[session.stepIndex];
  const correct = expected?.controlId === controlId;
  const physicalState = applyControl(session.state, machine, controlId);

  if (!correct) {
    return {
      control,
      correct: false,
      session: {
        ...session,
        state: physicalState,
        wrongPresses: session.wrongPresses + 1,
      },
    };
  }

  const nextIndex = session.stepIndex + 1;
  // Re-apply the confirmed effects of every completed guided step. This is the
  // local simulator's recovery contract: a wrong press has an immediate visible
  // consequence, while the next confirmed instruction repairs the known path.
  const state = task.steps.slice(0, nextIndex).reduce<MachineState>(
    (current, step) => ({ ...current, ...step.effect }),
    physicalState,
  );
  return {
    control,
    correct: true,
    session: {
      ...session,
      state,
      stepIndex: nextIndex,
      complete: nextIndex >= task.steps.length,
    },
  };
}

export function stateMatchesTarget(state: MachineState, task: MachineTask) {
  return Object.entries(task.targetState ?? {}).every(
    ([key, value]) => state[key as keyof MachineState] === value,
  );
}

export function formatMachineDisplay(state: MachineState, machine: Machine) {
  if (machine.kind === "aircon") {
    if (!state.power) return "待机";
    const flags = [state.mode, `${state.temperature}°C`, state.quiet ? "静音" : "", state.turbo ? "强力" : ""];
    return flags.filter(Boolean).join(" · ");
  }
  if (machine.kind === "rice") {
    const timer = state.timerHours ? ` · 预约 ${state.timerHours}h` : "";
    return `${state.program}${timer}${state.started ? " · 已开始" : ""}`;
  }
  if (machine.kind === "coffee") {
    if (!state.power) return "待机";
    return `${state.program}${state.milk ? " + 奶泡" : ""}${state.started ? " · 制作中" : ""}`;
  }
  return state.program;
}

export function describeWrongConsequence(state: MachineState, machine: Machine, control: Control) {
  if (machine.kind === "aircon") {
    if (control.id === "turbo" && state.turbo) return "强力已经打开，静音会被它挤掉";
    if (control.id === "quiet" && state.quiet) return "静音打开了，但这一刻还不是它";
    if (control.id === "power") return state.power ? "空调被打开了，但顺序还没到这里" : "空调被关掉了，下一步会带你恢复";
    return `${control.label}真的生效了；先别慌，继续按发光的键`;
  }
  if (machine.kind === "rice") return `现在切到了${state.program}；按发光的键会把路径带回来`;
  if (machine.kind === "coffee") return `${control.label}已经生效；正确步骤还在发光`;
  return `${control.label}已经按下；继续跟着发光位置走`;
}
