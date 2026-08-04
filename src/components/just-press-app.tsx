"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  pickTask,
  presetMachines,
  scanTemplates,
  type Control,
  type DeviceKind,
  type Machine,
  type MachineTask,
} from "@/lib/machines";
import {
  createExecutionSession,
  describeWrongConsequence,
  formatMachineDisplay,
  pressControl,
} from "@/lib/execution-engine";
import { applyPreferenceToTask } from "@/lib/preference-engine";

type Screen = "home" | "run" | "feedback" | "scan" | "teach";

const IMPORTED_KEY = "just-press-it:machines:v2";
const PREF_KEY = "just-press-it:preferences:v1";

function readImportedMachines(): Machine[] {
  try {
    const value = localStorage.getItem(IMPORTED_KEY);
    return value ? (JSON.parse(value) as Machine[]) : [];
  } catch {
    return [];
  }
}

function saveImportedMachines(machines: Machine[]) {
  try {
    localStorage.setItem(IMPORTED_KEY, JSON.stringify(machines));
  } catch {
    // The demo still works during this session if private mode blocks storage.
  }
}

function readPreferences(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function playBeep(ok = true) {
  try {
    const AudioContextCtor = window.AudioContext;
    const context = new AudioContextCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = ok ? 880 : 220;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.14);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.16);
    oscillator.addEventListener("ended", () => void context.close());
  } catch {
    // Audio is progressive enhancement.
  }
}

function controlLocation(control: Control) {
  const vertical = control.y < 35 ? "上方" : control.y > 68 ? "下方" : "中间";
  const horizontal = control.x < 36 ? "左侧" : control.x > 64 ? "右侧" : "中间";
  return `面板${vertical}${horizontal}`;
}

export function JustPressApp() {
  const [screen, setScreen] = useState<Screen>("home");
  const [imported, setImported] = useState<Machine[]>([]);
  const [selectedId, setSelectedId] = useState(presetMachines[0].id);
  const [query, setQuery] = useState("");
  const [task, setTask] = useState<MachineTask | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [teachMachineId, setTeachMachineId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [preferences, setPreferences] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setImported(readImportedMachines());
      setPreferences(readPreferences());
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [screen]);

  const machines = useMemo(() => [...presetMachines, ...imported], [imported]);
  const machine = machines.find((item) => item.id === selectedId) ?? machines[0];
  const teachMachine = machines.find((item) => item.id === teachMachineId) ?? machine;

  function persistMachine(next: Machine) {
    const nextImported = imported.some((item) => item.id === next.id)
      ? imported.map((item) => (item.id === next.id ? next : item))
      : [...imported, next];
    setImported(nextImported);
    saveImportedMachines(nextImported);
    setSelectedId(next.id);
  }

  function submitQuery(value = query) {
    const text = value.trim();
    if (!text) return;
    setQuery(text);
    const nextTask = pickTask(machine, text);
    if (!nextTask) {
      setTeachMachineId(machine.id);
      setScreen("teach");
      return;
    }
    setTask(applyPreferenceToTask(nextTask, machine, preferences[machine.id]));
    setPlanOpen(true);
  }

  function startTask() {
    if (!task) return;
    setPlanOpen(false);
    setScreen("run");
  }

  function finishFeedback(value: string) {
    try {
      const current = JSON.parse(localStorage.getItem(PREF_KEY) || "{}") as Record<string, string>;
      const next = { ...current, [machine.id]: value };
      localStorage.setItem(PREF_KEY, JSON.stringify(next));
      setPreferences(next);
    } catch {
      // Keep the flow moving even if persistence is unavailable.
    }
    setToast(`记住了：${value}`);
    setScreen("home");
    setTask(null);
    setQuery("");
    window.setTimeout(() => setToast(""), 2200);
  }

  return (
    <main className="app-root">
      {screen === "home" && (
        <HomeScreen
          machines={machines}
          machine={machine}
          query={query}
          preference={preferences[machine.id]}
          plan={planOpen ? task : null}
          onQuery={setQuery}
          onSubmit={submitQuery}
          onSelect={(id) => {
            setSelectedId(id);
            setPlanOpen(false);
            setTask(null);
          }}
          onStart={startTask}
          onScan={() => setScreen("scan")}
          onTeach={() => {
            setTeachMachineId(machine.id);
            setScreen("teach");
          }}
        />
      )}

      {screen === "run" && task && (
        <RunScreen
          machine={machine}
          task={task}
          onBack={() => setScreen("home")}
          onDone={() => setScreen("feedback")}
        />
      )}

      {screen === "feedback" && (
        <FeedbackScreen machine={machine} onSelect={finishFeedback} />
      )}

      {screen === "scan" && (
        <ScanStudio
          onBack={() => setScreen("home")}
          onSave={(next) => {
            persistMachine(next);
            setTeachMachineId(next.id);
            setScreen("teach");
          }}
        />
      )}

      {screen === "teach" && (
        <TeachStudio
          machine={teachMachine}
          onBack={() => setScreen("home")}
          onSave={(next) => {
            persistMachine(next);
            setToast("这台机器已经学会了");
            setScreen("home");
            window.setTimeout(() => setToast(""), 2200);
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}

function HomeScreen({
  machines,
  machine,
  query,
  preference,
  plan,
  onQuery,
  onSubmit,
  onSelect,
  onStart,
  onScan,
  onTeach,
}: {
  machines: Machine[];
  machine: Machine;
  query: string;
  preference?: string;
  plan: MachineTask | null;
  onQuery: (value: string) => void;
  onSubmit: (value?: string) => void;
  onSelect: (id: string) => void;
  onStart: () => void;
  onScan: () => void;
  onTeach: () => void;
}) {
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSpeechSupported(
        "SpeechRecognition" in window || "webkitSpeechRecognition" in window,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function startSpeech() {
    const speechWindow = window as typeof window & {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecognitionCtor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) return;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "zh-CN";
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const value = event.results[0]?.[0]?.transcript ?? "";
      onQuery(value);
      onSubmit(value);
    };
    recognition.start();
  }

  const suggestions = machine.tasks.slice(0, 2).map((item, index) => ({
    id: item.id,
    label: preference && index === 0 ? `跟上次一样 · ${preference}` : item.title,
    query: item.title,
  }));

  return (
    <div className="page home-page">
      <header className="brand-row">
        <div className="brand-mark">按</div>
        <div>
          <strong>就这么按</strong>
          <span>不用读说明书，也不用猜</span>
        </div>
        <button className="round-action" onClick={onScan} aria-label="扫描机器">
          ＋
        </button>
      </header>

      <section className="hero">
        <div className="active-device-pill">
          <span>{machine.icon}</span>
          <span>{machine.name}</span>
          <i>已选择</i>
        </div>
        <h1>你想让它做什么？</h1>
        <p>直接说结果。剩下的，我带你一下一下按。</p>

        <div className={`command-field ${listening ? "is-listening" : ""}`}>
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSubmit();
            }}
            placeholder={`例如：${suggestions[0]?.query ?? "教它一个新任务"}`}
            aria-label="告诉设备你想做什么"
          />
          {speechSupported && (
            <button className="mic-button" onClick={startSpeech} aria-label="语音输入">
              {listening ? "●" : "⌁"}
            </button>
          )}
          <button className="send-button" onClick={() => onSubmit()} aria-label="提交">
            ↑
          </button>
        </div>

        <div className="suggestion-row">
          {suggestions.map((item) => (
            <button key={item.id} onClick={() => onSubmit(item.query)}>
              {item.label}
            </button>
          ))}
          {!suggestions.length && (
            <button onClick={onTeach}>先教它一个任务</button>
          )}
        </div>

        {plan && <PlanCard task={plan} onStart={onStart} />}
      </section>

      <section className="device-section">
        <div className="section-title">
          <div>
            <span>我的机器</span>
            <small>先选设备，再说需求</small>
          </div>
          <button onClick={onScan}>扫描机器</button>
        </div>
        <div className="device-row">
          {machines.map((item) => (
            <button
              className={`device-card ${item.id === machine.id ? "selected" : ""}`}
              key={item.id}
              onClick={() => onSelect(item.id)}
            >
              <span className="device-icon">{item.icon}</span>
              <strong>{item.name}</strong>
              <small>{item.imported ? "拍照导入" : item.model}</small>
              <i>{item.id === machine.id ? "✓" : ""}</i>
            </button>
          ))}
          <button className="device-card add-card" onClick={onScan}>
            <span className="device-icon">＋</span>
            <strong>添加机器</strong>
            <small>拍下面板就能用</small>
          </button>
        </div>
      </section>
    </div>
  );
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start: () => void;
};

function PlanCard({ task, onStart }: { task: MachineTask; onStart: () => void }) {
  return (
    <article className="plan-card">
      <div className="plan-kicker">我会这样带你按</div>
      <div className="plan-target">
        <div>
          <h2>{task.target}</h2>
          <p>{task.reason}</p>
        </div>
        <span>{task.steps.length} 步</span>
      </div>
      <div className="plan-path">
        {task.steps.map((step, index) => (
          <span key={`${step.controlId}-${index}`}>
            {index + 1}. {step.controlId === "cancel" ? "归位" : step.instruction.split("，")[0].replace("按 ", "")}
          </span>
        ))}
      </div>
      {task.pathMode === "observe-required" && (
        <div className="plan-observation">
          <b>先看一眼，再决定要不要按</b>
          <span>{task.observation}</span>
        </div>
      )}
      <button className="primary-button" data-testid="start-plan" onClick={onStart}>
        就这么按
      </button>
    </article>
  );
}

function RunScreen({
  machine,
  task,
  onBack,
  onDone,
}: {
  machine: Machine;
  task: MachineTask;
  onBack: () => void;
  onDone: () => void;
}) {
  const [session, setSession] = useState(() => createExecutionSession());
  const [help, setHelp] = useState(0);
  const [message, setMessage] = useState("先看发光的位置，再按一下");
  const [screenTick, setScreenTick] = useState(0);
  const step = Math.min(session.stepIndex, task.steps.length - 1);
  const current = task.steps[step];

  function press(control: Control) {
    const result = pressControl(session, machine, task, control.id);
    setSession(result.session);
    setScreenTick((value) => value + 1);
    if (!result.correct) {
      playBeep(false);
      navigator.vibrate?.(35);
      setMessage(describeWrongConsequence(result.session.state, machine, control));
      return;
    }
    playBeep(true);
    navigator.vibrate?.(18);
    setMessage("对，就是这颗");
    if (result.session.complete) {
      window.setTimeout(onDone, 620);
      return;
    }
    window.setTimeout(() => {
      setHelp(0);
      setMessage("下一颗也已经替你指出来了");
    }, 520);
  }

  return (
    <div className="page run-page">
      <header className="run-header">
        <button className="back-button" onClick={onBack} aria-label="返回">
          ‹
        </button>
        <div>
          <strong>{machine.name}</strong>
          <span>{task.title}</span>
        </div>
        <b>{step + 1}/{task.steps.length}</b>
      </header>
      <div className="progress-track">
        <i style={{ width: `${((step + 1) / task.steps.length) * 100}%` }} />
      </div>

      <section className="instruction-block">
        <span>现在只做这一件事</span>
        <h1>{current.instruction}</h1>
        <p>{current.location} · {message}</p>
      </section>

      <MachinePanel
        machine={machine}
        expectedId={current.controlId}
        help={help}
        display={formatMachineDisplay(session.state, machine)}
        screenTick={screenTick}
        onPress={press}
      />

      <button
        className="help-button"
        onClick={() => setHelp((value) => Math.min(3, value + 1))}
      >
        <span>?</span>
        {help === 0 ? "找不到这个键" : help === 1 ? current.location : help === 2 ? "已经替你放大了" : "看闪烁的那一颗"}
      </button>
    </div>
  );
}

function MachinePanel({
  machine,
  expectedId,
  help = 0,
  display = "待机",
  screenTick = 0,
  onPress,
  teaching = false,
}: {
  machine: Machine;
  expectedId?: string;
  help?: number;
  display?: string;
  screenTick?: number;
  onPress: (control: Control) => void;
  teaching?: boolean;
}) {
  const isPhoto = Boolean(machine.photoUrl);
  return (
    <div className={`machine-stage ${help >= 2 ? "zoom-help" : ""}`}>
      <div className={`machine-shell ${machine.kind} ${isPhoto ? "photo-shell" : ""}`}>
        {/* Local data URLs are intentionally rendered directly in this offline-first demo. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {isPhoto && <img src={machine.photoUrl} alt={`${machine.name} 面板`} />}
        {!isPhoto && (
          <div className={`machine-display tick-${screenTick % 2}`}>
            <small>{machine.kind === "aircon" ? "ROOM" : machine.name}</small>
            <strong>{display}</strong>
            <i>{display === "待机" ? "— —" : "●  已接收"}</i>
          </div>
        )}
        <div className="control-layer">
          {machine.controls.map((control) => {
            const expected = control.id === expectedId;
            return (
              <button
                key={control.id}
                data-testid={`control-${control.id}`}
                className={`machine-control ${expected ? "expected" : ""} ${expected && help >= 3 ? "pulse" : ""}`}
                style={{
                  left: `${control.x}%`,
                  top: `${control.y}%`,
                  width: `${control.w ?? 29}%`,
                  minHeight: `${control.h ?? 14}%`,
                }}
                onClick={() => onPress(control)}
              >
                {expected && !teaching && <em>按这里</em>}
                <span>{control.icon ?? "●"}</span>
                <b>{control.label}</b>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function FeedbackScreen({ machine, onSelect }: { machine: Machine; onSelect: (value: string) => void }) {
  const choices = machine.kind === "rice"
    ? ["刚刚好", "煮多了", "煮少了"]
    : machine.kind === "coffee"
      ? ["刚刚好", "太浓了", "太淡了"]
      : ["正好", "有点热", "有点冷"];
  return (
    <div className="page feedback-page">
      <div className="done-orbit">✓</div>
      <span>{machine.name} 已经按好了</span>
      <h1>{machine.kind === "rice" ? "份量正好吗？" : machine.kind === "coffee" ? "味道正好吗？" : "温度正好吗？"}</h1>
      <p>只问这一句。下次我会直接按你喜欢的来。</p>
      <div className="feedback-buttons">
        {choices.map((choice) => (
          <button key={choice} onClick={() => onSelect(choice)}>{choice}</button>
        ))}
      </div>
      <small>偏好只保存在这台设备上</small>
    </div>
  );
}

function ScanStudio({ onBack, onSave }: { onBack: () => void; onSave: (machine: Machine) => void }) {
  const [phase, setPhase] = useState<"capture" | "review">("capture");
  const [kind, setKind] = useState<Exclude<DeviceKind, "imported">>("aircon");
  const [name, setName] = useState("我的遥控器");
  const [photoUrl, setPhotoUrl] = useState<string | undefined>();
  const [controls, setControls] = useState<Control[]>(scanTemplates.aircon.map((item) => ({ ...item })));
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  function chooseKind(next: Exclude<DeviceKind, "imported">) {
    setKind(next);
    setControls(scanTemplates[next].map((item) => ({ ...item })));
    setName(next === "aircon" ? "我的遥控器" : next === "rice" ? "我的电饭煲" : "我的咖啡机");
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const preview = await imagePreview(file);
    setPhotoUrl(preview);
    window.setTimeout(() => setPhase("review"), 380);
  }

  function updatePointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(5, Math.min(95, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(7, Math.min(93, ((event.clientY - rect.top) / rect.height) * 100));
    setControls((items) => items.map((item) => item.id === dragging ? { ...item, x, y } : item));
  }

  function save() {
    const machine: Machine = {
      id: `imported-${Date.now()}`,
      kind: "imported",
      name: name.trim() || "我的机器",
      room: "刚刚导入",
      icon: kind === "aircon" ? "📟" : kind === "rice" ? "🍚" : "☕",
      model: "照片识别 · 已人工校准",
      controls,
      tasks: [],
      photoUrl,
      imported: true,
    };
    onSave(machine);
  }

  const selectedControl = controls.find((item) => item.id === selected);
  const overlappingIds = useMemo(() => {
    const ids = new Set<string>();
    for (let index = 0; index < controls.length; index += 1) {
      for (let other = index + 1; other < controls.length; other += 1) {
        const a = controls[index];
        const b = controls[other];
        if (Math.abs(a.x - b.x) < 17 && Math.abs(a.y - b.y) < 12) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [controls]);

  if (phase === "capture") {
    return (
      <div className="page studio-page">
        <StudioHeader title="扫描机器" subtitle="拍 — 核 — 用" onBack={onBack} />
        <section className="studio-intro">
          <div className="scan-visual"><span>⌗</span><i /></div>
          <h1>拍下面板或遥控器</h1>
          <p>我会先生成一份可编辑的按钮布局。识别不准，你可以拖动、改名、增删，确认后马上能用。</p>
        </section>
        <div className="kind-row">
          {(["aircon", "rice", "coffee"] as const).map((item) => (
            <button className={kind === item ? "selected" : ""} key={item} onClick={() => chooseKind(item)}>
              {item === "aircon" ? "📟 遥控器" : item === "rice" ? "🍚 电饭煲" : "☕ 咖啡机"}
            </button>
          ))}
        </div>
        <label className="upload-button">
          <input type="file" accept="image/*" capture="environment" onChange={chooseFile} />
          拍照或选择照片
        </label>
        <button className="demo-link" onClick={() => setPhase("review")}>没有照片？先看可编辑演示</button>
        <div className="honesty-note"><b>本地演示说明</b> 当前版本用预置模板生成识别初稿，不会假装已经调用云端视觉模型；接上视觉 API 后，仍走同一个校准界面。</div>
      </div>
    );
  }

  return (
    <div className="page studio-page review-page">
      <StudioHeader title="核对按钮布局" subtitle="拖到正确位置，再改名字" onBack={() => setPhase("capture")} />
      <div className="review-status"><span>已生成 {controls.length} 个操作点</span><b>等待你确认</b></div>
      <div
        className={`calibration-canvas ${photoUrl ? "has-photo" : ""}`}
        ref={canvasRef}
        onPointerMove={updatePointer}
        onPointerUp={() => setDragging(null)}
        onPointerCancel={() => setDragging(null)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoUrl ? <img src={photoUrl} alt="待校准的机器照片" /> : <div className="demo-photo"><span>你的照片会显示在这里</span><strong>{name}</strong></div>}
        {controls.map((control) => (
          <button
            key={control.id}
            className={`hotspot ${selected === control.id ? "selected" : ""} ${overlappingIds.has(control.id) ? "collision" : ""}`}
            style={{ left: `${control.x}%`, top: `${control.y}%` }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setSelected(control.id);
              setDragging(control.id);
            }}
            onClick={() => setSelected(control.id)}
          >
            <span>{control.label}</span>
          </button>
        ))}
      </div>

      <div className="editor-sheet">
        <label>
          机器名称
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {selectedControl ? (
          <div className="control-editor">
            <label>
              这个按钮叫
              <input
                value={selectedControl.label}
                onChange={(event) => setControls((items) => items.map((item) => item.id === selectedControl.id ? { ...item, label: event.target.value } : item))}
              />
            </label>
            <button onClick={() => {
              setControls((items) => items.filter((item) => item.id !== selectedControl.id));
              setSelected(null);
            }}>删除</button>
          </div>
        ) : <p>点一个按钮可以改名；按住并拖动可以校准位置。</p>}
        {overlappingIds.size > 0 && <div className="collision-note">有按钮挤在一起了。把红色按钮拖开，才能保存。</div>}
        <div className="editor-actions">
          <button onClick={() => {
            const id = `key-${Date.now()}`;
            setControls((items) => [...items, { id, label: "新按钮", x: 82, y: 92 }]);
            setSelected(id);
          }}>＋ 添加按钮</button>
          <button className="primary-button" disabled={overlappingIds.size > 0} onClick={save}>布局都对了</button>
        </div>
      </div>
    </div>
  );
}

function TeachStudio({ machine, onBack, onSave }: { machine: Machine; onBack: () => void; onSave: (machine: Machine) => void }) {
  const [title, setTitle] = useState("");
  const [sequence, setSequence] = useState<string[]>([]);

  function add(control: Control) {
    playBeep(true);
    setSequence((items) => [...items, control.id]);
  }

  function save() {
    if (!title.trim() || !sequence.length) return;
    const task: MachineTask = {
      id: `learned-${Date.now()}`,
      title: title.trim(),
      target: title.trim(),
      reason: "这是你刚刚亲手教会它的安全按键顺序。",
      queryHints: title.trim().split(/[，。\s]+/).filter(Boolean),
      steps: sequence.map((controlId, index) => {
        const control = machine.controls.find((item) => item.id === controlId)!;
        return {
          controlId,
          instruction: `${index === 0 ? "先" : index === sequence.length - 1 ? "最后" : "接着"}按 ${control.label}`,
          location: controlLocation(control),
          display: control.label,
        };
      }),
    };
    onSave({ ...machine, tasks: [...machine.tasks, task] });
  }

  return (
    <div className="page studio-page teach-page">
      <StudioHeader title="教它一个任务" subtitle={machine.name} onBack={onBack} />
      <div className="teach-chat">
        <div><span>1</span><p>你希望它学会做什么？</p></div>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：晚上睡觉时开静音" />
        <div><span>2</span><p>按顺序点下面板上的按钮。每点一次，我就记一步。</p></div>
      </div>
      <MachinePanel machine={machine} display={sequence.length ? `已记 ${sequence.length} 步` : "等待教学"} onPress={add} teaching />
      <div className="sequence-card">
        <div className="sequence-head"><strong>已经记住</strong><button onClick={() => setSequence((items) => items.slice(0, -1))}>撤销一步</button></div>
        <div className="sequence-flow">
          {sequence.length ? sequence.map((id, index) => {
            const control = machine.controls.find((item) => item.id === id);
            return <span key={`${id}-${index}`}>{index + 1}. {control?.label}</span>;
          }) : <small>还没有步骤</small>}
        </div>
      </div>
      <button className="primary-button" disabled={!title.trim() || !sequence.length} onClick={save}>完成教学，以后就这么按</button>
    </div>
  );
}

function StudioHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  return (
    <header className="studio-header">
      <button className="back-button" onClick={onBack}>‹</button>
      <div><strong>{title}</strong><span>{subtitle}</span></div>
    </header>
  );
}

async function imagePreview(file: File): Promise<string> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = rawUrl;
    await image.decode();
    const maxWidth = 1100;
    const scale = Math.min(1, maxWidth / image.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}
