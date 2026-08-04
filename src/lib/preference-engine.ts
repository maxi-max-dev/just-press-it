import type { Machine, MachineTask } from "./machines";

export function applyPreferenceToTask(task: MachineTask, machine: Machine, preference?: string): MachineTask {
  if (!preference) return task;
  const clone: MachineTask = {
    ...task,
    targetState: task.targetState ? { ...task.targetState } : undefined,
    steps: task.steps.map((step) => ({ ...step, effect: step.effect ? { ...step.effect } : undefined })),
  };

  if (machine.kind === "aircon" && typeof task.targetState?.temperature === "number") {
    const oldTemperature = task.targetState.temperature;
    const delta = preference === "有点热" ? -1 : preference === "有点冷" ? 1 : 0;
    const temperature = Math.max(16, Math.min(30, oldTemperature + delta));
    clone.targetState = { ...clone.targetState, temperature };
    clone.target = clone.target.replace(`${oldTemperature}°C`, `${temperature}°C`);
    clone.steps = clone.steps.map((step) => ({
      ...step,
      instruction: step.instruction.replace(`${oldTemperature}°C`, `${temperature}°C`),
      display: step.display?.replace(`${oldTemperature}°C`, `${temperature}°C`),
      effect: step.effect?.temperature === oldTemperature ? { ...step.effect, temperature } : step.effect,
    }));
    clone.reason = delta === 0
      ? `沿用你上次觉得正好的 ${temperature}°C。${task.reason}`
      : `上次你说“${preference}”，这次自动调到 ${temperature}°C。${task.reason}`;
  } else if (machine.kind === "rice") {
    clone.reason = preference === "煮多了"
      ? `上次煮多了，这次建议少放约 ¼ 杯米。${task.reason}`
      : preference === "煮少了"
        ? `上次煮少了，这次建议多放约 ¼ 杯米。${task.reason}`
        : `沿用上次刚好的饭量。${task.reason}`;
  } else if (machine.kind === "coffee") {
    clone.reason = `记得你上次说“${preference}”，这次沿用到浓度建议里。${task.reason}`;
  }
  return clone;
}
