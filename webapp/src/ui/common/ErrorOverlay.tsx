import { Dialog } from "@base-ui/react/dialog";
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconX,
} from "@tabler/icons-react";
import { useState } from "react";

import {
  buildIssueUrl,
  formatErrorDetail,
  formatRawResponse,
  type AppErrorDetail,
} from "@/error/report";
import { Button } from "@/ui/common/Button";
import {
  causeLabelOf,
  formatErrorTime,
  statusSummaryOf,
  targetKindLabelOf,
} from "@/ui/common/errorPresentation";
import { useToast } from "@/ui/common/toast";

export interface ErrorOverlayProps {
  report: AppErrorDetail | null;
  onClose: () => void;
  /** 面向用户的标题, 缺省使用 report 的 title */
  headline?: string;
}

/** 全局诊断右侧抽屉: 统一字号与视觉语言，呈现接口状态、节点信息与格式化原始响应 */
export function ErrorOverlay({ report, onClose, headline }: ErrorOverlayProps) {
  const toast = useToast();
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copiedRaw, setCopiedRaw] = useState(false);
  const copied = report !== null && copiedId === report.id;

  const open = report !== null;

  const handleCopy = async (): Promise<void> => {
    if (report === null) return;
    try {
      await navigator.clipboard.writeText(formatErrorDetail(report));
      setCopiedId(report.id);
      toast.push({ title: "完整错误日志已复制到剪贴板", tone: "success" });
    } catch (error) {
      toast.push({
        title: "复制日志未能成功",
        description: error instanceof Error ? error.message : String(error),
        tone: "error",
      });
    }
  };

  const handleCopyRaw = async (): Promise<void> => {
    if (report?.raw === undefined || report.raw === "") return;
    try {
      await navigator.clipboard.writeText(formatRawResponse(report.raw));
      setCopiedRaw(true);
      window.setTimeout(() => {
        setCopiedRaw(false);
      }, 2000);
      toast.push({ title: "原始响应文本已复制", tone: "success" });
    } catch (error) {
      toast.push({
        title: "复制原始响应未能成功",
        description: error instanceof Error ? error.message : String(error),
        tone: "error",
      });
    }
  };

  const handleIssue = (): void => {
    if (report === null) return;
    window.open(buildIssueUrl(report), "_blank", "noopener,noreferrer");
  };

  const rawFormatted =
    report?.raw !== undefined && report.raw !== ""
      ? formatRawResponse(report.raw)
      : "";
  const causeLabel = causeLabelOf(report?.cause);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="uc-backdrop uc-backdrop--drawer" />
        <Dialog.Popup className="uc-error-panel">
          <div className="uc-error-panel__ambient" aria-hidden="true" />

          <header className="uc-error-panel__head">
            <span className="uc-error-panel__icon">
              <IconAlertTriangle size={20} stroke={2} />
            </span>

            <div className="uc-error-panel__heading">
              <div className="uc-error-panel__tags">
                <span className="uc-badge uc-badge--danger">
                  {statusSummaryOf(report)}
                </span>
                {causeLabel !== null && (
                  <span className="uc-badge uc-badge--muted">{causeLabel}</span>
                )}
              </div>

              <Dialog.Title className="uc-error-panel__title">
                {headline ?? report?.title ?? "请求诊断详情"}
              </Dialog.Title>

              <Dialog.Description className="uc-error-panel__message">
                {report?.message ?? ""}
              </Dialog.Description>
            </div>

            <Dialog.Close
              className="uc-icon-btn uc-error-panel__close"
              aria-label="关闭诊断面板"
            >
              <IconX size={18} stroke={1.8} />
            </Dialog.Close>
          </header>

          <div className="uc-error-panel__body">
            <div className="uc-error-panel__cards">
              <div className="uc-error-card uc-error-card--full">
                <span className="uc-error-card__label">请求接口地址</span>
                <code className="uc-error-card__value" title={report?.endpoint}>
                  {report?.endpoint ?? "未记录接口地址"}
                </code>
              </div>
              <div className="uc-error-card">
                <span className="uc-error-card__label">
                  所属{targetKindLabelOf(report?.targetKind)}
                </span>
                <span className="uc-error-card__value" title={report?.targetName}>
                  {report?.targetName ?? "未定位具体节点"}
                </span>
              </div>
              <div className="uc-error-card">
                <span className="uc-error-card__label">发生时间</span>
                <span className="uc-error-card__value uc-mono">
                  {report === null ? "" : formatErrorTime(report.time)}
                </span>
              </div>
            </div>

            <section className="uc-error-raw">
              <header className="uc-error-raw__head">
                <div className="uc-error-raw__title-group">
                  <span>原始接口响应</span>
                  {rawFormatted !== "" && (
                    <span className="uc-error-raw__size uc-mono">
                      {rawFormatted.length} 字符
                    </span>
                  )}
                </div>
                {rawFormatted !== "" && (
                  <button
                    type="button"
                    className="uc-text-link uc-error-raw__copy-btn"
                    onClick={() => {
                      void handleCopyRaw();
                    }}
                  >
                    {copiedRaw ? (
                      <>
                        <IconCheck size={13} stroke={2.5} />
                        <span>已复制响应体</span>
                      </>
                    ) : (
                      <>
                        <IconCopy size={13} />
                        <span>复制响应体</span>
                      </>
                    )}
                  </button>
                )}
              </header>
              <pre className="uc-error-raw__body">
                {rawFormatted !== "" ? rawFormatted : "没有记录到原始接口响应文本。"}
              </pre>
            </section>
          </div>

          <footer className="uc-error-panel__foot">
            <span className="uc-error-panel__privacy">
              提交 Issue 或分享日志前，请确认其中不含个人账号或敏感凭据。
            </span>
            <div className="uc-error-panel__actions">
              <Button
                variant="secondary"
                size="sm"
                icon={<IconExternalLink size={15} />}
                onClick={handleIssue}
              >
                创建 GitHub Issue
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={copied ? <IconCheck size={15} stroke={2.5} /> : <IconCopy size={15} />}
                onClick={() => {
                  void handleCopy();
                }}
              >
                {copied ? "已复制完整日志" : "复制完整日志"}
              </Button>
            </div>
          </footer>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
