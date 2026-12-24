import { IconAlertTriangle, IconShieldCheck } from "@tabler/icons-react";
import { useState } from "react";

import { useConfigStore } from "@/state/configStore";
import { Button } from "@/ui/common/Button";
import { Modal } from "@/ui/common/Dialog";
import { Switch } from "@/ui/common/Switch";
import { useToast } from "@/ui/common/toast";

export interface AntiDetectionControlProps {
  disabled?: boolean;
}

/** 反刷课检测开关与结构化风险确认对话框 */
export function AntiDetectionControl({ disabled = false }: AntiDetectionControlProps) {
  const antiDetection = useConfigStore((state) => state.config.anti_detection);
  const updateSettings = useConfigStore((state) => state.updateSettings);
  const toast = useToast();
  const [riskOpen, setRiskOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const handleChange = (checked: boolean): void => {
    if (checked) {
      setAccepted(false);
      setRiskOpen(true);
      return;
    }
    if (!updateSettings({ anti_detection: false })) {
      toast.push({ title: "设置没有写入，请刷新页面后重试", tone: "error" });
      return;
    }
    toast.push({ title: "已关闭反刷课检测", tone: "info" });
  };

  const confirmEnable = (): void => {
    if (!updateSettings({ anti_detection: true })) {
      setRiskOpen(false);
      toast.push({ title: "设置没有写入，请刷新页面后重试", tone: "error" });
      return;
    }
    setRiskOpen(false);
    toast.push({ title: "已开启反刷课检测", tone: "warning" });
  };

  return (
    <>
      <div className={`uc-anti-row ${antiDetection ? "is-enabled" : ""}`}>
        <Switch
          checked={antiDetection}
          onCheckedChange={handleChange}
          disabled={disabled}
          label="反刷课检测"
          description={
            antiDetection
              ? "已开启：每本教材分三步执行零时长预报与完整时长写回"
              : "可选实验机制：分阶段尝试短路平台刷课检测"
          }
          badge={
            <span className="uc-badge uc-badge--experimental">实验</span>
          }
        />
      </div>

      <Modal
        open={riskOpen}
        onClose={() => {
          setRiskOpen(false);
        }}
        title="开启反刷课检测？"
        description="开启前请了解分阶段上报流程与潜在中断风险。"
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRiskOpen(false);
              }}
            >
              保持关闭
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={!accepted}
              onClick={confirmEnable}
            >
              确认开启
            </Button>
          </>
        }
      >
        <div className="uc-risk">
          <div className="uc-risk__flow">
            <div className="uc-risk__step">
              <span className="uc-mono">01</span>
              <strong>零时长预报</strong>
              <small>先以 0 时长完成教材上报</small>
            </div>
            <div className="uc-risk__step">
              <span className="uc-mono">02</span>
              <strong>触发检测</strong>
              <small>调用 information 接口 (120s)</small>
            </div>
            <div className="uc-risk__step">
              <span className="uc-mono">03</span>
              <strong>时长写回</strong>
              <small>补全并同步完整学习时长</small>
            </div>
          </div>

          <div className="uc-risk__banner">
            <IconAlertTriangle size={17} />
            <span>此机制基于平台前端行为观察，不保证长期持续有效。</span>
          </div>

          <ul className="uc-risk__list">
            <li>
              <strong>网络中断风险：</strong>第一阶段上报时若遇网络故障且重试耗尽，已上报小节进度可能丢失。
            </li>
            <li>
              <strong>中途停止风险：</strong>若第一阶段结束后中止任务，课件将停留在 0 时长但已完成状态，容易被人工核查发现。
            </li>
          </ul>

          <label className="uc-risk__check">
            <input
              type="checkbox"
              className="uc-checkbox"
              checked={accepted}
              onChange={(event) => {
                setAccepted(event.currentTarget.checked);
              }}
            />
            <span>
              <IconShieldCheck size={14} className="uc-risk__check-icon" />
              我已了解上述分阶段机制与中断风险，确认开启。
            </span>
          </label>
        </div>
      </Modal>
    </>
  );
}
