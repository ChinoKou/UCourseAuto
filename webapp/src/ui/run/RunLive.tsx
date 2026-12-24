import {
  IconAlertTriangle,
  IconCheck,
  IconCircleCheck,
  IconClock,
  IconInfoCircle,
  IconPlayerStop,
  IconShieldCheck,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useState } from "react";

import { formatDurationCompact } from "@/logic/courseware/estimate";
import type { CoursewareSummary } from "@/logic/courseware/statistics";
import type {
  AntiDetectionStage,
  CooldownState,
  RunActivityEvent,
  RunProgress,
} from "@/schema/domain/progress";
import { AnimatedNumber } from "@/ui/common/AnimatedNumber";
import { Button } from "@/ui/common/Button";

interface AntiStageItem {
  value: AntiDetectionStage;
  stepNumber: string;
  label: string;
}

const ANTI_STAGES: ReadonlyArray<AntiStageItem> = [
  { value: "zeroDuration", stepNumber: "01", label: "零时长预报" },
  { value: "trigger", stepNumber: "02", label: "触发检测" },
  { value: "realDuration", stepNumber: "03", label: "写回时长" },
];

const percentOf = (value: number, total: number): number =>
  total === 0 ? 0 : Math.round((value / total) * 100);

const formatClock = (timestamp: number): string => {
  const date = new Date(timestamp);
  const pad = (v: number): string => String(v).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const formatElapsed = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

export interface RunLiveProps {
  progress: RunProgress;
  summary: CoursewareSummary;
  antiStage: AntiDetectionStage | null;
  stopRequested: boolean;
  startedAt: number | null;
  cooldown: CooldownState | null;
  activityLog: ReadonlyArray<RunActivityEvent>;
  estimatedTotalSeconds: number;
  onRequestStop: () => void;
}

/** 实时运行仪表盘: 双轨流光 SVG 能量环、动态波纹进度条、跃动节点卡与弹簧推入活动时间线 */
export function RunLive({
  progress,
  summary,
  antiStage,
  stopRequested,
  startedAt,
  cooldown,
  activityLog,
  estimatedTotalSeconds,
  onRequestStop,
}: RunLiveProps) {
  const gradId = useId();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(
      () => {
        setNowMs(Date.now());
      },
      cooldown !== null ? 100 : 1000,
    );
    return () => {
      window.clearInterval(interval);
    };
  }, [cooldown]);

  const overallPercent = percentOf(summary.completedPages, summary.pageCount);
  const elapsedSeconds =
    startedAt === null ? 0 : Math.max(0, (nowMs - startedAt) / 1000);
  const remainingEta =
    overallPercent >= 100
      ? 0
      : overallPercent >= 8 && elapsedSeconds > 2
        ? Math.max(1, Math.round((elapsedSeconds / overallPercent) * (100 - overallPercent)))
        : Math.max(1, Math.round(estimatedTotalSeconds - elapsedSeconds));

  const cooldownRemaining =
    cooldown === null
      ? 0
      : Math.max(0, cooldown.totalSeconds - (nowMs - cooldown.startedAtMs) / 1000);
  const cooldownProgress =
    cooldown === null || cooldown.totalSeconds <= 0
      ? 0
      : Math.min(100, ((nowMs - cooldown.startedAtMs) / (cooldown.totalSeconds * 1000)) * 100);

  const stageIndex = ANTI_STAGES.findIndex((stage) => stage.value === antiStage);
  const breadcrumb =
    [progress.courseName, progress.textbookName, progress.chapterName]
      .filter((part) => part.trim() !== "")
      .join(" › ") || "准备课件队列…";

  const ringRadius = 31;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - overallPercent / 100);

  return (
    <div className="uc-live">
      {/* 精密双轨 SVG 能量进度环仪表卡 */}
      <div className="uc-live__hero">
        <div className="uc-live__hero-row">
          <div className="uc-live__ring-box" aria-hidden="true">
            <span className="uc-live__ring-radar" />
            <svg width={76} height={76} viewBox="0 0 76 76" className="uc-live__ring-svg">
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="var(--accent)" />
                  <stop offset="100%" stopColor="var(--info)" />
                </linearGradient>
              </defs>
              <circle
                cx={38}
                cy={38}
                r={ringRadius}
                fill="none"
                stroke="var(--surface-muted)"
                strokeWidth={5}
              />
              <motion.circle
                cx={38}
                cy={38}
                r={ringRadius}
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                initial={false}
                animate={{ strokeDashoffset: ringOffset }}
                transition={{ type: "spring", stiffness: 140, damping: 24 }}
                transform="rotate(-90 38 38)"
              />
            </svg>
            <div className="uc-live__ring-center uc-mono">
              <AnimatedNumber value={overallPercent} />
              <small>%</small>
            </div>
          </div>

          <div className="uc-live__hero-info">
            <div className="uc-live__hero-top">
              <strong className="uc-live__pages-big uc-mono">
                {summary.completedPages}
                <span> / {summary.pageCount} 页</span>
              </strong>
              <span className="uc-live__wakelock">
                <IconShieldCheck size={13} />
                防休眠
              </span>
            </div>

            <div className="uc-live__timers">
              <div className="uc-live__timer">
                <span>已用时</span>
                <strong className="uc-mono">{formatElapsed(elapsedSeconds)}</strong>
              </div>
              <div className="uc-live__timer">
                <span>预计剩余</span>
                <strong className="uc-mono">
                  {remainingEta > 0 ? formatDurationCompact(remainingEta) : "即将完成"}
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="uc-live__track">
          <span
            className="uc-live__track-fill"
            style={{ transform: `scaleX(${Math.max(0.02, overallPercent / 100)})` }}
          />
        </div>

        <div className="uc-live__meta-row">
          <span className="uc-mono">
            课程 {progress.courseIndex}/{progress.courseTotal || summary.courseCount}
          </span>
          <span className="uc-mono">已完成 {progress.completedSections} 节</span>
        </div>
      </div>

      {/* 当前处理节点卡片: 跃动脉冲指示器 + 弹簧节点切换 */}
      <div className="uc-live__current">
        <div className="uc-live__current-head">
          <span className="uc-live__eq" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="uc-live__crumb" title={breadcrumb}>
            {breadcrumb}
          </span>
        </div>

        <motion.div
          key={`${progress.sectionName}-${progress.pageName}`}
          className="uc-live__node"
          initial={{ opacity: 0.45, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="uc-live__node-head">
            <strong className="uc-live__section-name">
              {progress.sectionName || "正在初始化队列…"}
            </strong>
            {progress.sectionTotal > 0 && (
              <span className="uc-tag uc-mono">
                节 {progress.sectionIndex}/{progress.sectionTotal}
              </span>
            )}
          </div>
          <div className="uc-live__page-line">
            <span className="uc-live__page-title">
              {progress.pageName.trim() !== ""
                ? progress.pageName
                : cooldown !== null
                  ? "节间冷却等待中…"
                  : "正在上报小节记录…"}
            </span>
            {progress.pageTotal > 0 && (
              <span className="uc-mono uc-live__page-count">
                {progress.pageIndex}/{progress.pageTotal}
              </span>
            )}
          </div>
        </motion.div>

        {/* 节间冷却流体倒计时 */}
        <AnimatePresence initial={false}>
          {cooldown !== null && (
            <motion.div
              className="uc-live__cooldown"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
            >
              <div className="uc-live__cooldown-head">
                <span>
                  <IconClock size={12} /> 节间冷却中
                </span>
                <span className="uc-mono">{cooldownRemaining.toFixed(1)}s</span>
              </div>
              <div className="uc-live__cooldown-bar">
                <span style={{ width: `${cooldownProgress}%` }} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 反刷课三段步进条 */}
        {antiStage !== null && (
          <div className="uc-live__anti" aria-label="反刷课检测阶段">
            {ANTI_STAGES.map((stage, index) => {
              const isCurrent = stage.value === antiStage;
              const isDone = index < stageIndex;
              return (
                <div
                  key={stage.value}
                  className={`uc-live__anti-step ${
                    isCurrent ? "is-current" : isDone ? "is-done" : ""
                  }`}
                >
                  <span className="uc-live__anti-dot uc-mono">
                    {isDone ? <IconCheck size={10} stroke={3} /> : stage.stepNumber}
                  </span>
                  <span>{stage.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 实时活动时间线: 新条目弹簧滑入 */}
      <div className="uc-live__log-panel">
        <header className="uc-live__log-head">
          <span>实时活动日志</span>
          <span className="uc-mono">{activityLog.length} 条</span>
        </header>
        <div className="uc-live__log-list" role="log" aria-live="polite">
          {activityLog.length === 0 ? (
            <div className="uc-live__log-empty">正在连接平台并准备第一条记录…</div>
          ) : (
            <AnimatePresence initial={false}>
              {activityLog.map((entry) => (
                <motion.div
                  key={entry.id}
                  layout
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 460, damping: 34 }}
                  className={`uc-live__log-item is-${entry.level}`}
                >
                  <span className="uc-live__log-icon">
                    {entry.level === "success" ? (
                      <IconCircleCheck size={13} />
                    ) : entry.level === "warning" || entry.level === "error" ? (
                      <IconAlertTriangle size={13} />
                    ) : (
                      <IconInfoCircle size={13} />
                    )}
                  </span>
                  <div className="uc-live__log-body">
                    <div className="uc-live__log-title">{entry.title}</div>
                    {entry.detail !== undefined && (
                      <div className="uc-live__log-detail">{entry.detail}</div>
                    )}
                  </div>
                  <span className="uc-live__log-time uc-mono">
                    {formatClock(entry.timestamp)}
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* 吸底安全停止按钮 */}
      <div className="uc-live__foot">
        <Button
          variant="danger"
          size="md"
          block
          icon={<IconPlayerStop size={15} fill="currentColor" />}
          disabled={stopRequested}
          onClick={onRequestStop}
        >
          {stopRequested ? "正在当前检查点安全停止…" : "安全停止学习"}
        </Button>
      </div>
    </div>
  );
}
