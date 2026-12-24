import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
  IconPlayerPlay,
  IconRefresh,
  IconRotateClockwise,
  IconShieldCheck,
  IconX,
} from "@tabler/icons-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useId, useMemo, useState } from "react";

import { createErrorDetail, type AppErrorDetail } from "@/error/report";
import {
  estimateRunQueue,
  formatDurationCompact,
  formatDurationRange,
} from "@/logic/courseware/estimate";
import { summarizeCourseware } from "@/logic/courseware/statistics";
import { collectPageIds } from "@/logic/courseware/tree";
import { selectActiveUser, useConfigStore } from "@/state/configStore";
import { useRunStore } from "@/state/runStore";
import { AnimatedNumber } from "@/ui/common/AnimatedNumber";
import { Button } from "@/ui/common/Button";
import { ConfirmDialog } from "@/ui/common/Dialog";
import { ErrorOverlay } from "@/ui/common/ErrorOverlay";
import { RunLive } from "@/ui/run/RunLive";
import { resolveRunStatus } from "@/ui/run/runStatus";
import { RunSettings } from "@/ui/run/RunSettings";
import { useRunControl } from "@/ui/run/useRunControl";

export interface RunConsoleProps {
  onCloseSheet?: () => void;
  onSettingsValidityChange?: (valid: boolean) => void;
}

const formatLogClock = (timestamp: number): string => {
  const date = new Date(timestamp);
  const pad = (v: number): string => String(v).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

/** 右侧执行控制与观测面板: 队列预估、平铺参数、实时仪表盘日志与失败项精准重试 */
export function RunConsole({
  onCloseSheet,
  onSettingsValidityChange,
}: RunConsoleProps) {
  const titleId = useId();
  const activeUser = useConfigStore(selectActiveUser);
  const studyTime = useConfigStore((state) => state.config.study_time);
  const sleepTime = useConfigStore((state) => state.config.sleep_time);
  const antiDetection = useConfigStore((state) => state.config.anti_detection);

  const phase = useRunStore((state) => state.phase);
  const progress = useRunStore((state) => state.progress);
  const antiStage = useRunStore((state) => state.antiDetectionStage);
  const stopRequested = useRunStore((state) => state.stopRequested);
  const errorMessage = useRunStore((state) => state.errorMessage);
  const errorDetail = useRunStore((state) => state.errorDetail);
  const runSummary = useRunStore((state) => state.runSummary);
  const selectedPageIds = useRunStore((state) => state.selectedPageIds);
  const targetPageIds = useRunStore((state) => state.targetPageIds);
  const startedAt = useRunStore((state) => state.startedAt);
  const endedAt = useRunStore((state) => state.endedAt);
  const cooldown = useRunStore((state) => state.cooldown);
  const activityLog = useRunStore((state) => state.activityLog);
  const failedSections = useRunStore((state) => state.failedSections);

  const { preparing, startError, start } = useRunControl();
  const [stopOpen, setStopOpen] = useState(false);
  const [settingsValid, setSettingsValid] = useState(true);
  const [errorReport, setErrorReport] = useState<AppErrorDetail | null>(null);

  const handleSettingsValidityChange = useCallback(
    (valid: boolean): void => {
      setSettingsValid(valid);
      onSettingsValidityChange?.(valid);
    },
    [onSettingsValidityChange],
  );

  if (activeUser === null) {
    throw new Error("执行面板需要活跃账号");
  }

  const runBusy = phase === "running" || phase === "stopping";
  const currentScopeIds = targetPageIds.size > 0 ? targetPageIds : selectedPageIds;

  const globalSummary = useMemo(
    () => summarizeCourseware(activeUser.courses),
    [activeUser.courses],
  );
  const scopeSummary = useMemo(
    () => summarizeCourseware(activeUser.courses, currentScopeIds),
    [activeUser.courses, currentScopeIds],
  );
  const incompleteIds = useMemo(
    () => collectPageIds(activeUser.courses, true),
    [activeUser.courses],
  );

  // 未手动勾选时，预估面板以“全部待完成页”展示一键启动后的规模
  const effectivePreviewIds = useMemo(
    () => (selectedPageIds.size > 0 ? selectedPageIds : new Set(incompleteIds)),
    [selectedPageIds, incompleteIds],
  );
  const queueEstimate = useMemo(
    () =>
      estimateRunQueue(
        activeUser.courses,
        runBusy ? currentScopeIds : effectivePreviewIds,
        studyTime,
        sleepTime,
        antiDetection,
      ),
    [
      activeUser.courses,
      runBusy,
      currentScopeIds,
      effectivePreviewIds,
      studyTime,
      sleepTime,
      antiDetection,
    ],
  );

  const hasCourses = globalSummary.pageCount > 0;
  const hasUnfinishedTargets = scopeSummary.remainingPages > 0;
  const hasSkippedSections =
    runSummary !== null &&
    (runSummary.skippedSections > 0 || runSummary.failedUploads > 0);
  const isPartial = !stopRequested && (hasUnfinishedTargets || hasSkippedSections);

  const status = resolveRunStatus({
    phase,
    preparing,
    stopRequested,
    isPartial,
  });

  const handlePrimaryLaunch = (): void => {
    if (!settingsValid || preparing) {
      return;
    }
    if (selectedPageIds.size > 0) {
      void start();
      return;
    }
    if (incompleteIds.length > 0) {
      void start(new Set(incompleteIds));
    }
  };

  const handleRetryFailed = (): void => {
    const retryIds = failedSections.flatMap((section) => section.pageIds);
    if (retryIds.length === 0) {
      return;
    }
    void start(new Set(retryIds));
  };

  const openRunError = (): void => {
    setErrorReport(
      errorDetail ??
        createErrorDetail({
          title: "学习任务异常中断",
          message: errorMessage ?? "执行过程中遇到异常响应，请查看错误详情。",
        }),
    );
  };

  const elapsedSec =
    startedAt !== null && endedAt !== null
      ? Math.max(1, Math.round((endedAt - startedAt) / 1000))
      : null;

  const videoPct =
    queueEstimate.totalPages > 0
      ? (queueEstimate.videoPages / queueEstimate.totalPages) * 100
      : 0;
  const questionPct =
    queueEstimate.totalPages > 0
      ? (queueEstimate.questionPages / queueEstimate.totalPages) * 100
      : 0;
  const docPct =
    queueEstimate.totalPages > 0
      ? ((queueEstimate.documentPages + queueEstimate.otherPages) /
          queueEstimate.totalPages) *
        100
      : 0;

  return (
    <aside className="uc-inspector" aria-labelledby={titleId}>
      <div className="uc-inspector__ambient" aria-hidden="true" />
      <header className="uc-inspector__head">
        <div className="uc-inspector__title-group">
          <h2 id={titleId}>执行控制</h2>
        </div>
        <div className="uc-inspector__head-right">
          <span
            className={`uc-status-pill ${
              status.tone === "live"
                ? "is-live"
                : status.tone === "warning"
                  ? "is-warning"
                  : ""
            }`}
          >
            <span className="uc-status-pill__dot" />
            {status.label}
          </span>
          {onCloseSheet !== undefined && (
            <button
              type="button"
              className="uc-icon-btn uc-icon-btn--sm"
              aria-label="关闭控制面板"
              onClick={onCloseSheet}
            >
              <IconX size={16} />
            </button>
          )}
        </div>
      </header>

      <div className="uc-inspector__body">
        <AnimatePresence mode="wait" initial={false}>
        {/* 待命态: 队列构成与耗时预估 + 平铺参数 */}
        {phase === "idle" && hasCourses && (
          <motion.div
            key="idle"
            className="uc-inspector__idle"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <section className="uc-queue-card" aria-label="本次执行队列预估">
              <div className="uc-queue-card__top">
                <div>
                  <span className="uc-queue-card__kicker">
                    {selectedPageIds.size > 0 ? "已选执行范围" : "待完成队列预览"}
                  </span>
                  <strong className="uc-queue-card__headline">
                    {queueEstimate.totalPages > 0 ? (
                      <>
                        <AnimatedNumber value={queueEstimate.totalPages} /> 个页面 ·{" "}
                        <AnimatedNumber value={queueEstimate.sectionCount} /> 个小节
                      </>
                    ) : (
                      "当前全部页面已完成"
                    )}
                  </strong>
                </div>
                {antiDetection && (
                  <span className="uc-badge uc-badge--warning">反刷课开启</span>
                )}
              </div>

              {queueEstimate.totalPages > 0 && (
                <>
                  <div className="uc-queue-mix" aria-hidden="true">
                    {videoPct > 0 && (
                      <span className="is-video" style={{ width: `${videoPct}%` }} />
                    )}
                    {questionPct > 0 && (
                      <span className="is-question" style={{ width: `${questionPct}%` }} />
                    )}
                    {docPct > 0 && (
                      <span className="is-doc" style={{ width: `${docPct}%` }} />
                    )}
                  </div>

                  <div className="uc-queue-legend">
                    <span>
                      <i className="is-video" />
                      视频 <b className="uc-mono">{queueEstimate.videoPages}</b>
                    </span>
                    <span>
                      <i className="is-question" />
                      题目 <b className="uc-mono">{queueEstimate.questionPages}</b>
                    </span>
                    <span>
                      <i className="is-doc" />
                      文档 <b className="uc-mono">{queueEstimate.documentPages + queueEstimate.otherPages}</b>
                    </span>
                  </div>

                  <div className="uc-queue-metrics">
                    <div className="uc-queue-metric">
                      <span>预计运行耗时</span>
                      <strong className="uc-mono">
                        约 {formatDurationCompact(queueEstimate.estimatedRunSeconds)}
                      </strong>
                    </div>
                    <div className="uc-queue-metric">
                      <span>上报累计时长</span>
                      <strong className="uc-mono">
                        {formatDurationRange(
                          queueEstimate.reportedMinSeconds,
                          queueEstimate.reportedMaxSeconds,
                        )}
                      </strong>
                    </div>
                  </div>
                </>
              )}

              {startError !== null && (
                <div className="uc-alert uc-alert--danger" role="alert">
                  <IconAlertTriangle size={15} />
                  <span>{startError}</span>
                </div>
              )}
            </section>

            <RunSettings
              disabled={runBusy || preparing}
              onValidityChange={handleSettingsValidityChange}
            />
          </motion.div>
        )}

        {/* 运行态 */}
        {runBusy && (
          <motion.div
            key="live"
            className="uc-inspector__stage"
            initial={{ opacity: 0, scale: 0.985, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.985, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <RunLive
              progress={progress}
              summary={scopeSummary}
              antiStage={antiStage}
              stopRequested={stopRequested}
              startedAt={startedAt}
              cooldown={cooldown}
              activityLog={activityLog}
              estimatedTotalSeconds={queueEstimate.estimatedRunSeconds}
              onRequestStop={() => {
                setStopOpen(true);
              }}
            />
          </motion.div>
        )}

        {/* 完成复盘态 */}
        {phase === "finished" && !runBusy && (
          <motion.div
            key="finished"
            className="uc-finish-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <div
              className={`uc-finish-banner ${
                isPartial ? "is-warning" : "is-success"
              }`}
            >
              <span className="uc-finish-banner__icon">
                {isPartial ? (
                  <IconAlertCircle size={22} />
                ) : (
                  <IconCircleCheck size={22} />
                )}
              </span>
              <div>
                <strong>
                  {stopRequested
                    ? "任务已安全停止"
                    : isPartial
                      ? "本轮结束，存在未完成小节"
                      : "本轮学习任务全部完成"}
                </strong>
                <p>
                  {elapsedSec !== null ? `本次用时 ${formatDurationCompact(elapsedSec)} · ` : ""}
                  完成 {progress.completedSections} 个小节，范围进度 {scopeSummary.completedPages}/
                  {scopeSummary.pageCount} 页。
                </p>
              </div>
            </div>

            <div className="uc-finish-stats">
              <div>
                <span>完成小节</span>
                <strong className="uc-mono">{progress.completedSections}</strong>
              </div>
              <div>
                <span>完成页面</span>
                <strong className="uc-mono">{scopeSummary.completedPages}</strong>
              </div>
              <div>
                <span>跳过/失败</span>
                <strong className="uc-mono">
                  {(runSummary?.skippedSections ?? 0) + (runSummary?.failedUploads ?? 0)}
                </strong>
              </div>
            </div>

            {failedSections.length > 0 && (
              <section className="uc-failed-list" aria-label="未完成小节清单">
                <header className="uc-failed-list__head">
                  <span>受阻小节 ({failedSections.length})</span>
                  <button
                    type="button"
                    className="uc-text-link"
                    onClick={handleRetryFailed}
                  >
                    仅重试这些小节
                  </button>
                </header>
                <ul>
                  {failedSections.map((item) => (
                    <li key={item.sectionKey}>
                      <div>
                        <strong>{item.sectionName}</strong>
                        <span>
                          {item.courseName} › {item.chapterName}
                        </span>
                      </div>
                      <span className="uc-badge uc-badge--warning">
                        {item.cause === "initialize" ? "初始化受阻" : "上报失败"}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="uc-finish-actions">
              {failedSections.length > 0 && (
                <Button
                  variant="primary"
                  size="md"
                  block
                  icon={<IconRefresh size={15} />}
                  onClick={handleRetryFailed}
                >
                  仅重试 {failedSections.length} 个失败小节
                </Button>
              )}
              <Button
                variant={failedSections.length > 0 ? "secondary" : "primary"}
                size="md"
                block
                icon={<IconRotateClockwise size={15} />}
                onClick={() => {
                  useRunStore.getState().resetRun();
                }}
              >
                返回就绪状态
              </Button>
            </div>

            {activityLog.length > 0 && (
              <div className="uc-live__log-panel uc-finish-log">
                <header className="uc-live__log-head">
                  <span>本轮执行记录</span>
                  <span className="uc-mono">{activityLog.length} 条</span>
                </header>
                <div className="uc-live__log-list">
                  {activityLog.map((entry) => (
                    <div
                      key={entry.id}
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
                        {formatLogClock(entry.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* 异常中断态 */}
        {phase === "error" && !runBusy && (
          <motion.div
            key="error"
            className="uc-finish-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <div className="uc-finish-banner is-error">
              <span className="uc-finish-banner__icon">
                <IconAlertTriangle size={22} />
              </span>
              <div>
                <strong>执行遇到异常中断</strong>
                <p>{errorMessage ?? "平台返回了异常响应，请查看完整错误详情。"}</p>
              </div>
            </div>

            <div className="uc-finish-actions">
              <Button
                variant="primary"
                size="md"
                block
                icon={<IconRefresh size={15} />}
                onClick={handlePrimaryLaunch}
              >
                重新尝试启动
              </Button>
              <Button
                variant="secondary"
                size="md"
                block
                onClick={openRunError}
              >
                查看完整错误详情
              </Button>
              <Button
                variant="ghost"
                size="md"
                block
                onClick={() => {
                  useRunStore.getState().resetRun();
                }}
              >
                复位面板
              </Button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* 待命态吸底主启动区: 专属流光能量启动按钮 */}
      {phase === "idle" && hasCourses && (
        <footer className="uc-inspector__foot">
          <Button
            variant="primary"
            size="lg"
            block
            className="uc-launch-btn"
            loading={preparing}
            disabled={
              !settingsValid ||
              (selectedPageIds.size === 0 && incompleteIds.length === 0)
            }
            icon={<IconPlayerPlay size={16} fill="currentColor" stroke={0} />}
            onClick={handlePrimaryLaunch}
          >
            {preparing
              ? "正在准备执行…"
              : selectedPageIds.size > 0
                ? `开始学习 · ${selectedPageIds.size} 页`
                : incompleteIds.length > 0
                  ? `一键选待刷并开始 · ${incompleteIds.length} 页`
                  : "所有页面均已完成"}
          </Button>
          <div className="uc-inspector__foot-note">
            <IconShieldCheck size={13} />
            <span>运行中自动启用防休眠，随时可于小节检查点安全停止</span>
          </div>
        </footer>
      )}

      <ConfirmDialog
        open={stopOpen && runBusy}
        onClose={() => {
          setStopOpen(false);
        }}
        onConfirm={() => {
          useRunStore.getState().requestStop();
          setStopOpen(false);
        }}
        title="确认停止当前任务？"
        danger
        confirmText="确认停止"
      >
        系统将在当前检查点平稳停止，已成功上报的小节进度都会保留在平台与本地记录中。
      </ConfirmDialog>

      <ErrorOverlay
        report={errorReport}
        headline="学习任务异常中断"
        onClose={() => {
          setErrorReport(null);
        }}
      />
    </aside>
  );
}
