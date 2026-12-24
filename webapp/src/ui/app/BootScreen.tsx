import { IconCheck } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";

import { LogoMark } from "@/ui/common/Logo";

export type BootPhase = "assets" | "session" | "ready";

export interface BootScreenProps {
  /** 0 到 100 的加载进度 */
  progress: number;
  label: string;
  phase: BootPhase;
}

const BOOT_STEPS: ReadonlyArray<{ key: BootPhase; label: string }> = [
  { key: "assets", label: "加载资源" },
  { key: "session", label: "验证登录" },
  { key: "ready", label: "进入工作台" },
];

/** 启动加载屏: 与 index.html 静态首屏像素同构并共享固定视口锚点，实现零位移交接与景深淡出 */
export function BootScreen({ progress, label, phase }: BootScreenProps) {
  const reduced = useReducedMotion();
  const clamped = Math.min(100, Math.max(0, progress));
  const currentIdx = BOOT_STEPS.findIndex((s) => s.key === phase);

  // React 启动屏首帧渲染后，交叉淡出并移除静态首屏节点
  useEffect(() => {
    const staticBoot = document.getElementById("uc-static-boot");
    if (staticBoot === null) {
      return undefined;
    }
    const raf = window.requestAnimationFrame(() => {
      staticBoot.classList.add("is-fading");
    });
    const timer = window.setTimeout(() => {
      staticBoot.remove();
    }, 180);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <motion.div
      className="uc-boot"
      initial={{ opacity: 1 }}
      exit={
        reduced
          ? { opacity: 0 }
          : { opacity: 0, scale: 1.03, filter: "blur(10px)" }
      }
      transition={{ duration: reduced ? 0 : 0.42, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="uc-boot__aurora" aria-hidden="true" />
      <div className="uc-boot__grid" aria-hidden="true" />

      <div className="uc-boot__stage">
        <div className="uc-boot__mark">
          <span className="uc-boot__glow" aria-hidden="true" />
          <span className="uc-boot__orbit uc-boot__orbit--outer" aria-hidden="true" />
          <span className="uc-boot__orbit uc-boot__orbit--inner" aria-hidden="true" />
          <div className="uc-boot__logo-wrap">
            <LogoMark size={58} />
          </div>
        </div>

        <h1 className="uc-boot__name">
          UCourse<span>Auto</span>
        </h1>
        <p className="uc-boot__tagline">优学院 自动化学习工作台</p>

        <div className="uc-boot__meter">
          <div
            className="uc-boot__track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clamped)}
            aria-label="应用初始化进度"
          >
            <span
              className="uc-boot__fill"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <div className="uc-boot__status-row">
            <span>{label}</span>
            <span className="uc-mono">{Math.round(clamped)}%</span>
          </div>
        </div>

        <ol className="uc-boot__steps" aria-label="启动检查步骤">
          {BOOT_STEPS.map((step, idx) => {
            const done = idx < currentIdx || (phase === "ready" && idx === currentIdx);
            const active = idx === currentIdx && phase !== "ready";
            return (
              <li
                key={step.key}
                className={`uc-boot__step ${done ? "is-done" : active ? "is-active" : ""}`}
              >
                <span className="uc-boot__step-dot">
                  {done ? <IconCheck size={10} stroke={3} /> : null}
                </span>
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </motion.div>
  );
}
