import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import screenfull from "screenfull";
import { tinykeys } from "tinykeys";
import { useTheme } from "../contexts/ThemeContext";
import { loadBest, saveBest, type Best } from "./best";
import { createScene } from "./scene";
import { createRun, DT, EVENT, type Disc, type Input, type Run } from "./sim";
import "./game.css";
import "./texts";

type Screen = "ready" | "run" | "paused" | "glide" | "out" | "result";
type Action = "left" | "right" | "schuss";
type Scene = Awaited<ReturnType<typeof createScene>>;

const ACTIONS: [Action, typeof ArrowLeft][] = [
  ["left", ArrowLeft],
  ["schuss", ArrowDown],
  ["right", ArrowRight],
];
const KEYS: Record<string, Action> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "schuss",
  KeyW: "schuss",
  ArrowDown: "schuss", // down the screen is downhill
  KeyS: "schuss",
};

const clock = (s: number) =>
  s < 60
    ? s.toFixed(2)
    : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
const signed = (s: number) => (s < 0 ? "\u2212" : "+") + Math.abs(s).toFixed(2);

export default function Game({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [disc, setDisc] = useState<Disc>("sl");
  const [screen, setScreen] = useState<Screen>("ready");
  const [best, setBest] = useState(() => loadBest("sl"));
  const [result, setResult] = useState<{ time: number; before?: Best }>();
  const [touch, setTouch] = useState(
    () => matchMedia("(pointer: coarse)").matches
  );
  const [native, setNative] = useState(false);
  const [fixed, setFixed] = useState(false); // full screen where the browser has none (iPhone)
  const full = native || fixed;

  const panel = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const split = useRef<HTMLSpanElement>(null);
  const speed = useRef<HTMLSpanElement>(null);
  const gates = useRef<HTMLSpanElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const game = useRef<ReturnType<typeof createGame>>(undefined);
  const fixedRef = useRef(fixed);
  fixedRef.current = fixed;

  /* Loop, run and inputs live outside React; only screen changes render. */
  function createGame() {
    const held = new Map<string, Action>(); // key code or pointer id, in press order
    const runs: Partial<Record<Disc, Run>> = {};
    let run = (runs.sl = createRun("sl"));
    let discipline: Disc = "sl";
    let scene: Scene | undefined;
    let current: Screen = "ready";
    let record = loadBest("sl");
    let frameId = 0;
    let last = 0;
    let rest = 0;
    let ended = 0; // when the run ended
    let flash = 0;
    let disposed = false;
    const input: Input = { dir: 0, schuss: false };

    const show = (next: Screen) => {
      current = next;
      setScreen(next);
    };
    const hud = () => {
      const s = run.state;
      time.current!.textContent = clock(s.phase === "finish" ? s.time : s.t);
      speed.current!.textContent = `${Math.round((s.v + s.boost) * 3.6)} km/h`;
      gates.current!.textContent = `${s.gate}/${run.course.gates.length}`;
    };
    const draw = () => {
      scene?.render(run.prev, run.state, 1, 0);
      hud();
    };
    const stop = () => {
      cancelAnimationFrame(frameId);
      frameId = 0;
    };
    const play = () => {
      stop();
      last = performance.now();
      rest = 0;
      let carry = 0;
      const frame = (now: number) => {
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        carry += dt;
        while (carry >= DT) {
          const events = run.step(input);
          if (events) handle(events);
          carry -= DT;
        }
        scene?.render(run.prev, run.state, carry / DT, dt);
        hud();
        if (flash > 0 && (flash -= dt) <= 0) split.current!.textContent = "";
        if (current === "glide" && (run.state.v === 0 || now - ended > 1200))
          show("result");
        // no loop once nothing moves; a moment longer for snow and poles
        if (run.state.phase !== "run" && run.state.v === 0) rest += dt;
        if (rest > 0.8) frameId = 0;
        else frameId = requestAnimationFrame(frame);
      };
      frameId = requestAnimationFrame(frame);
    };

    function handle(events: number) {
      const s = run.state;
      scene?.onEvents(events, s);
      if (events & EVENT.SPLIT) {
        const value = s.splits[s.split - 1];
        const before = record?.splits[s.split - 1];
        split.current!.textContent = before
          ? signed(value - before)
          : clock(value);
        split.current!.dataset.sign = before
          ? value <= before
            ? "gain"
            : "loss"
          : "";
        flash = 1.5;
      }
      if (events & EVENT.OUT) {
        ended = performance.now();
        show("out");
      }
      if (events & EVENT.FINISH) {
        ended = performance.now();
        setResult({ time: s.time, before: record });
        if (!record || s.time < record.time) {
          record = { time: s.time, splits: [...s.splits] };
          saveBest(discipline, record);
          setBest(record);
        }
        show("glide");
      }
    }

    const reset = () => {
      stop();
      run.reset();
      scene?.setCourse(run.course, discipline);
      split.current!.textContent = "";
      flash = 0;
      show("ready");
      draw();
    };
    const pause = () => {
      held.clear();
      sync();
      if (current === "run") {
        stop();
        show("paused");
      }
    };
    /* Start, resume or restart: whatever the screen asks for. */
    const go = () => {
      if (current === "ready") {
        handle(run.start());
        show("run");
        play();
      } else if (current === "paused") {
        show("run");
        play();
      } else if (current !== "run" && performance.now() - ended > 200) reset();
      stage.current!.focus({ preventScroll: true });
    };

    function sync() {
      let dir: Input["dir"] = 0;
      let schuss = false;
      for (const action of Array.from(held.values())) {
        if (action === "schuss") schuss = true;
        else dir = action === "left" ? -1 : 1;
      }
      input.dir = dir;
      input.schuss = schuss;
      for (const button of Array.from(
        pad.current?.querySelectorAll("button") ?? []
      ))
        button.toggleAttribute(
          "data-pressed",
          Array.from(held.values()).includes(button.dataset.action as Action)
        );
    }
    const press = (source: string, action: Action) => {
      if (held.get(source) === action) return;
      held.delete(source);
      held.set(source, action);
      sync();
      if (action === "schuss" && current === "ready") go();
    };
    const release = (source: string) => {
      if (held.delete(source)) sync();
    };

    // keys count while the slope is in view and a run is on or the focus is in the game,
    // else the page scrolls as usual
    let visible = false;
    const active = () =>
      visible &&
      (current === "run" || panel.current!.contains(document.activeElement));
    const down = (event: KeyboardEvent) => {
      if (!active() && !fixedRef.current) return;
      const onControl =
        event.target instanceof Element && !!event.target.closest("button, a");
      if (event.code === "Space" || event.code === "Enter") {
        if (onControl && current !== "run") return; // the focused button does its own thing
        event.preventDefault();
        if (!event.repeat && current !== "run") go();
        return;
      }
      event.preventDefault();
      if (event.code === "Escape" && fixedRef.current) {
        setFixed(false);
        pause();
      } else if (event.code === "Escape" || event.code === "KeyP") {
        if (event.repeat) return;
        if (current === "run") pause();
        else if (current === "paused") go();
      } else if (KEYS[event.code]) press(event.code, KEYS[event.code]);
    };
    // macOS sends no keyup for keys let go while Cmd is down
    const up = (event: KeyboardEvent) => {
      if (event.key === "Meta") held.clear();
      else held.delete(event.code);
      sync();
    };
    const bind = [...Object.keys(KEYS), "Space", "Enter", "Escape", "KeyP"];
    const unbindDown = tinykeys(
      window,
      Object.fromEntries(bind.map(k => [k, down])),
      { ignore: () => false }
    );
    // not tinykeys: it skips a keyup while Shift or Ctrl is down, and the skier would keep turning
    window.addEventListener("keyup", up);
    const left = (event: FocusEvent) => {
      const to = event.relatedTarget;
      if (!(to instanceof Node) || panel.current!.contains(to)) return;
      pause();
      if (fixedRef.current) stage.current!.focus({ preventScroll: true });
    };
    const root = panel.current!;
    root.addEventListener("focusout", left);

    const hidden = () => document.hidden && pause();
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", hidden);
    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.5;
        if (!visible) pause();
      },
      { threshold: 0.5 }
    );
    seen.observe(stage.current!);
    const resized = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      scene?.resize(width, height);
      if (!frameId) draw();
    });

    const course = run.course;
    createScene(canvas.current!, course, {
      theme: document.documentElement.classList.contains("light")
        ? "light"
        : "dark",
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
      discipline,
    }).then(made => {
      if (disposed) return made.dispose();
      scene = made;
      scene.setCourse(run.course, discipline);
      resized.observe(canvas.current!);
    });
    // for scripted test runs only, removed from the normal build
    if (import.meta.env.VITE_SKI_TEST)
      Object.assign(window, { __ski: () => run });

    return {
      go,
      pause,
      press,
      release,
      setTheme(next: "light" | "dark") {
        scene?.setTheme(next);
        if (!frameId) draw();
      },
      setDisc(next: Disc) {
        stage.current!.focus({ preventScroll: true });
        if (next === discipline) return;
        discipline = next;
        run = runs[next] ??= createRun(next);
        record = loadBest(next);
        setDisc(next);
        setBest(record);
        reset();
      },
      dispose() {
        disposed = true;
        stop();
        unbindDown();
        window.removeEventListener("keyup", up);
        root.removeEventListener("focusout", left);
        window.removeEventListener("blur", pause);
        document.removeEventListener("visibilitychange", hidden);
        seen.disconnect();
        resized.disconnect();
        scene?.dispose();
      },
    };
  }

  useEffect(() => {
    const made = createGame();
    game.current = made;
    stage.current!.focus({ preventScroll: true });
    // once the panel has unfolded, bring it into view
    const scroll = setTimeout(
      () => panel.current?.scrollIntoView({ block: "start" }),
      320
    );
    const change = () => {
      const on = screenfull.element === panel.current;
      setNative(on);
      if (!on) made.pause();
    };
    if (screenfull.isEnabled) screenfull.on("change", change);
    return () => {
      clearTimeout(scroll);
      if (screenfull.isEnabled) screenfull.off("change", change);
      made.dispose();
    };
  }, []);

  useEffect(() => game.current?.setTheme(theme), [theme]);

  useEffect(() => {
    if (!fixed) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
    };
  }, [fixed]);

  const toggleFull = () => {
    if (screenfull.isEnabled)
      screenfull.toggle(panel.current!).catch(() => setFixed(on => !on));
    else setFixed(on => !on);
    stage.current!.focus({ preventScroll: true });
  };
  const close = () => {
    game.current?.pause();
    setFixed(false);
    if (screenfull.isEnabled && screenfull.element) screenfull.exit();
    onClose();
  };

  // one finger per button or sliding from one to the next
  const finger = (event: ReactPointerEvent) => {
    const buttons = Array.from(pad.current!.children) as HTMLElement[];
    const distance = (b: HTMLElement) => {
      const box = b.getBoundingClientRect();
      return Math.max(box.left - event.clientX, event.clientX - box.right, 0);
    };
    const nearest = buttons.reduce((a, b) =>
      distance(b) < distance(a) ? b : a
    );
    game.current?.press(
      `pointer${event.pointerId}`,
      nearest.dataset.action as Action
    );
  };
  const lift = (event: ReactPointerEvent) =>
    game.current?.release(`pointer${event.pointerId}`);

  return (
    <div
      ref={panel}
      className={fixed ? "game game-full" : "game"}
      onPointerDown={event => event.pointerType === "touch" && setTouch(true)}
    >
      <div className="game-bar">
        <div
          className="preview-switch"
          role="group"
          aria-label={t("game.mode")}
        >
          {(["sl", "gs"] as const).map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={disc === value}
              onClick={() => game.current?.setDisc(value)}
            >
              {t(`game.${value}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="game-icon"
          onClick={toggleFull}
          aria-label={t(full ? "game.exitFull" : "game.full")}
          title={t(full ? "game.exitFull" : "game.full")}
        >
          {full ? (
            <Minimize2 size={20} aria-hidden />
          ) : (
            <Maximize2 size={20} aria-hidden />
          )}
        </button>
        <button
          type="button"
          className="game-icon"
          onClick={close}
          aria-label={t("game.close")}
          title={t("game.close")}
        >
          <X size={20} aria-hidden />
        </button>
      </div>

      <div
        ref={stage}
        className="game-stage"
        tabIndex={0}
        aria-label={t("game.stage")}
        role="application"
      >
        <canvas ref={canvas} />
        <div className="game-hud">
          <p>
            <span ref={time} className="game-time" />
            <span ref={split} className="game-split" />
          </p>
          <p className="game-side">
            <span ref={speed} />
            <span>
              {t("game.gates")} <span ref={gates} />
            </span>
          </p>
        </div>

        {screen !== "run" && screen !== "glide" && (
          <div className="game-message" role="status">
            {screen === "ready" && (
              <>
                <p className="game-headline">{t("game.start")}</p>
                {!touch && <p>{t("game.keys")}</p>}
                {best && <p>{t("game.best", { time: clock(best.time) })}</p>}
              </>
            )}
            {screen === "paused" && (
              <p className="game-headline">{t("game.paused")}</p>
            )}
            {screen === "out" && (
              <p className="game-headline">{t("game.out")}</p>
            )}
            {screen === "result" && result && (
              <>
                <p className="game-result">{clock(result.time)}</p>
                <p>
                  {!result.before || result.time < result.before.time
                    ? `${t("game.newBest")} `
                    : ""}
                  {result.before &&
                    t("game.diff", {
                      diff: signed(result.time - result.before.time),
                    })}
                </p>
              </>
            )}
            {screen !== "ready" && (
              <button
                type="button"
                className="button"
                onClick={() => game.current?.go()}
              >
                {t(screen === "paused" ? "game.resume" : "game.again")}
              </button>
            )}
          </div>
        )}

        {touch && (
          <div
            ref={pad}
            className="game-pad"
            onPointerDown={event => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              finger(event);
            }}
            onPointerMove={event =>
              event.currentTarget.hasPointerCapture(event.pointerId) &&
              finger(event)
            }
            onPointerUp={lift}
            onPointerCancel={lift}
            onLostPointerCapture={lift}
            onContextMenu={event => event.preventDefault()}
          >
            {ACTIONS.map(([action, Icon]) => (
              <button
                key={action}
                type="button"
                tabIndex={-1}
                data-action={action}
                aria-label={t(`game.${action}`)}
              >
                <Icon size={32} strokeWidth={2} aria-hidden />
                {action === "schuss" && t("game.schuss")}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
