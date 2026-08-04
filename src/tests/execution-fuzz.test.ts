import { describe, expect, it } from "vitest";
import {
  createExecutionSession,
  pressControl,
  stateMatchesTarget,
  type ExecutionSession,
} from "../lib/execution-engine";
import { presetMachines, type MachineState } from "../lib/machines";
import { applyPreferenceToTask } from "../lib/preference-engine";

function mulberry32(seed: number) {
  return () => {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInitial(seed: number): Partial<MachineState> {
  const random = mulberry32(seed);
  const modes = ["送风", "制冷", "除湿", "制热"];
  const programs = ["待机", "煮饭", "快煮", "杂粮粥", "煲汤"];
  return {
    power: random() > 0.5,
    mode: modes[Math.floor(random() * modes.length)],
    temperature: 16 + Math.floor(random() * 15),
    fan: ["自动", "低", "中", "高"][Math.floor(random() * 4)],
    quiet: random() > 0.5,
    turbo: random() > 0.5,
    swing: random() > 0.5,
    program: programs[Math.floor(random() * programs.length)],
    timerHours: Math.floor(random() * 13),
    started: random() > 0.5,
    strength: ["温和", "标准", "浓郁"][Math.floor(random() * 3)],
    milk: random() > 0.5,
  };
}

describe("guided execution fuzz", () => {
  for (const machine of presetMachines) {
    for (const task of machine.tasks) {
      it(`${machine.name} / ${task.title}: 120 random initial states and wrong presses`, () => {
        for (let seed = 1; seed <= 120; seed += 1) {
          const random = mulberry32(seed * 7919);
          let session: ExecutionSession = createExecutionSession(randomInitial(seed));

          for (let stepIndex = 0; stepIndex < task.steps.length; stepIndex += 1) {
            const expected = task.steps[stepIndex].controlId;
            const wrongControls = machine.controls.filter((control) => control.id !== expected);
            const wrongCount = seed % 4;

            for (let wrong = 0; wrong < wrongCount && wrongControls.length; wrong += 1) {
              const control = wrongControls[Math.floor(random() * wrongControls.length)];
              const beforeStep = session.stepIndex;
              const result = pressControl(session, machine, task, control.id);
              expect(result.correct).toBe(false);
              expect(result.session.stepIndex).toBe(beforeStep);
              session = result.session;
            }

            const result = pressControl(session, machine, task, expected);
            expect(result.correct).toBe(true);
            expect(result.session.stepIndex).toBe(stepIndex + 1);
            session = result.session;
          }

          expect(session.complete).toBe(true);
          expect(stateMatchesTarget(session.state, task)).toBe(true);
        }
      });
    }
  }
});

describe("machine data integrity", () => {
  it("all task action ids exist on their machine", () => {
    for (const machine of presetMachines) {
      const controlIds = new Set(machine.controls.map((control) => control.id));
      for (const task of machine.tasks) {
        for (const step of task.steps) expect(controlIds.has(step.controlId)).toBe(true);
      }
    }
  });

  it("all controls stay inside the normalized panel and preset layouts do not collide", () => {
    for (const machine of presetMachines) {
      for (const control of machine.controls) {
        expect(control.x).toBeGreaterThanOrEqual(5);
        expect(control.x).toBeLessThanOrEqual(95);
        expect(control.y).toBeGreaterThanOrEqual(7);
        expect(control.y).toBeLessThanOrEqual(93);
      }
      for (let index = 0; index < machine.controls.length; index += 1) {
        for (let other = index + 1; other < machine.controls.length; other += 1) {
          const a = machine.controls[index];
          const b = machine.controls[other];
          const overlaps = Math.abs(a.x - b.x) < 17 && Math.abs(a.y - b.y) < 12;
          expect(overlaps, `${machine.name}: ${a.label} overlaps ${b.label}`).toBe(false);
        }
      }
    }
  });

  it("toggle and cycle devices are never labelled deterministic", () => {
    for (const machine of presetMachines.filter((item) => item.kind === "aircon" || item.kind === "coffee")) {
      for (const task of machine.tasks) {
        expect(task.pathMode).toBe("observe-required");
        expect(task.observation?.length).toBeGreaterThan(8);
      }
    }
  });
});

describe("preference feedback loop", () => {
  const aircon = presetMachines.find((machine) => machine.kind === "aircon")!;
  const quietTask = aircon.tasks.find((task) => task.id === "quiet-cool")!;
  const rice = presetMachines.find((machine) => machine.kind === "rice")!;

  it("keeps 26°C after a positive temperature result", () => {
    const next = applyPreferenceToTask(quietTask, aircon, "正好");
    expect(next.target).toContain("26°C");
    expect(next.reason).toContain("上次觉得正好的 26°C");
  });

  it("lowers the next target after the user says it was hot", () => {
    const next = applyPreferenceToTask(quietTask, aircon, "有点热");
    expect(next.target).toContain("25°C");
    expect(next.targetState?.temperature).toBe(25);
    expect(next.steps.some((step) => step.instruction.includes("25°C"))).toBe(true);
  });

  it("raises the next target after the user says it was cold", () => {
    const next = applyPreferenceToTask(quietTask, aircon, "有点冷");
    expect(next.target).toContain("27°C");
    expect(next.targetState?.temperature).toBe(27);
  });

  it("turns rice feedback into a concrete quantity adjustment", () => {
    const next = applyPreferenceToTask(rice.tasks[0], rice, "煮多了");
    expect(next.reason).toContain("少放约 ¼ 杯米");
  });
});
