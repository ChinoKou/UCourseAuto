import {
  IconBook2,
  IconFileText,
  IconHelpCircle,
} from "@tabler/icons-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

import type { StudyTime } from "@/schema/domain/config";
import { useConfigStore } from "@/state/configStore";
import { AntiDetectionControl } from "@/ui/run/AntiDetectionControl";
import {
  COOLDOWN_STOPS,
  secondsToSliderPos,
  sliderPosToSeconds,
  stepCooldownSeconds,
} from "@/ui/run/cooldownScale";
import {
  clampSleep,
  draftAfterWrite,
  draftFrom,
  isRangeValid,
  isSleepValid,
  MAX_SECONDS,
  parseRange,
  rangeErrors,
  sleepAfterWrite,
  type RangeDraft,
} from "@/ui/run/studyTimeValidation";

type StudyTimeKey = keyof StudyTime;

interface StudyTypeMeta {
  key: StudyTimeKey;
  label: string;
  icon: typeof IconHelpCircle;
}

const STUDY_TYPES: ReadonlyArray<StudyTypeMeta> = [
  { key: "question", label: "题目", icon: IconHelpCircle },
  { key: "document", label: "文档", icon: IconFileText },
  { key: "content", label: "纯文本", icon: IconBook2 },
];

type CooldownTone = "fast" | "normal" | "slow";

interface CooldownPace {
  tone: CooldownTone;
  label: string;
  hint: string;
}

const resolveCooldownPace = (seconds: number): CooldownPace => {
  if (seconds < 0.5) {
    return { tone: "fast", label: "极速", hint: "间隔过短" };
  }
  if (seconds <= 2.0) {
    return { tone: "normal", label: "均衡", hint: "推荐区间" };
  }
  return { tone: "slow", label: "从容", hint: "节奏较慢" };
};

export interface RunSettingsProps {
  disabled: boolean;
  onValidityChange: (valid: boolean) => void;
}

/** 右侧控制台平铺参数区: 非线性连续冷却滑块、紧凑三行时长表单、反刷课开关 */
export function RunSettings({ disabled, onValidityChange }: RunSettingsProps) {
  const sliderId = useId();
  const config = useConfigStore((state) => state.config);
  const updateSettings = useConfigStore((state) => state.updateSettings);

  const [drafts, setDrafts] = useState<Record<StudyTimeKey, RangeDraft>>(() => ({
    question: draftFrom(config.study_time.question),
    document: draftFrom(config.study_time.document),
    content: draftFrom(config.study_time.content),
  }));
  const [sleepDraft, setSleepDraft] = useState(config.sleep_time);
  const sleepDraftRef = useRef(sleepDraft);
  const prevStudyTimeRef = useRef(config.study_time);
  const prevSleepTimeRef = useRef(config.sleep_time);

  useEffect(() => {
    sleepDraftRef.current = sleepDraft;
  }, [sleepDraft]);

  // 响应外部配置更新(如跨标签页同步或重置配置)，同时保留用户尚未提交的编辑草稿
  useEffect(() => {
    const prevStudy = prevStudyTimeRef.current;
    if (prevStudy !== config.study_time) {
      setDrafts((current) => {
        const next = { ...current };
        for (const { key } of STUDY_TYPES) {
          const curCfg = config.study_time[key];
          const prevCfg = prevStudy[key];
          if (curCfg.min !== prevCfg.min || curCfg.max !== prevCfg.max) {
            const parsed = parseRange(current[key]);
            if (
              parsed !== null &&
              parsed.min === prevCfg.min &&
              parsed.max === prevCfg.max
            ) {
              next[key] = draftFrom(curCfg);
            }
          }
        }
        return next;
      });
      prevStudyTimeRef.current = config.study_time;
    }
  }, [config.study_time]);

  useEffect(() => {
    if (prevSleepTimeRef.current !== config.sleep_time) {
      setSleepDraft(config.sleep_time);
      prevSleepTimeRef.current = config.sleep_time;
    }
  }, [config.sleep_time]);

  const pace = resolveCooldownPace(sleepDraft);
  const sliderPos = secondsToSliderPos(sleepDraft);

  const settingsValid =
    isRangeValid(drafts.question) &&
    isRangeValid(drafts.document) &&
    isRangeValid(drafts.content) &&
    isSleepValid(sleepDraft);

  useEffect(() => {
    onValidityChange(settingsValid);
  }, [onValidityChange, settingsValid]);

  useEffect(
    () => () => {
      onValidityChange(true);
    },
    [onValidityChange],
  );

  const updateRange = (key: StudyTimeKey, patch: Partial<RangeDraft>): void => {
    const nextDraft: RangeDraft = { ...drafts[key], ...patch };
    const parsed = parseRange(nextDraft);
    if (parsed === null) {
      setDrafts((current) => ({ ...current, [key]: nextDraft }));
      return;
    }
    const current = config.study_time[key];
    if (parsed.min === current.min && parsed.max === current.max) {
      setDrafts((next) => ({ ...next, [key]: nextDraft }));
      return;
    }
    const written = updateSettings({
      study_time: { ...config.study_time, [key]: parsed },
    });
    setDrafts((next) => ({ ...next, [key]: draftAfterWrite(nextDraft, current, written) }));
  };

  const commitSleep = (value: number): void => {
    const clamped = clampSleep(value);
    if (clamped === config.sleep_time) {
      setSleepDraft(clamped);
      return;
    }
    const written = updateSettings({ sleep_time: clamped });
    setSleepDraft(sleepAfterWrite(clamped, config.sleep_time, written));
  };

  return (
    <section className="uc-params" aria-label="运行参数设置">
      {/* 节间冷却: 连续调节滑块与区间提示 */}
      <div className={`uc-params__section tone-${pace.tone}`}>
        <div className="uc-params__head">
          <label htmlFor={sliderId} className="uc-params__title">
            节间冷却
          </label>
          <div className="uc-params__value-wrap">
            <span className={`uc-params__tone tone-${pace.tone}`}>
              {pace.label} · {pace.hint}
            </span>
            <strong className="uc-params__sec uc-mono">{sleepDraft.toFixed(1)}s</strong>
          </div>
        </div>

        <div
          className="uc-slider-wrap"
          style={{ "--slider-pos": `${sliderPos}%` } as CSSProperties}
        >
          <input
            id={sliderId}
            type="range"
            className="uc-slider"
            min={0}
            max={100}
            step={0.5}
            value={sliderPos}
            aria-valuetext={`${sleepDraft.toFixed(1)} 秒 (${pace.label}，${pace.hint})`}
            disabled={disabled}
            onChange={(event) => {
              const next = sliderPosToSeconds(Number(event.currentTarget.value));
              sleepDraftRef.current = next;
              setSleepDraft(next);
            }}
            onKeyDown={(event) => {
              if (disabled) return;
              if (event.key === "ArrowRight" || event.key === "ArrowUp") {
                event.preventDefault();
                const next = stepCooldownSeconds(sleepDraftRef.current, 1);
                sleepDraftRef.current = next;
                setSleepDraft(next);
                commitSleep(next);
              } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
                event.preventDefault();
                const next = stepCooldownSeconds(sleepDraftRef.current, -1);
                sleepDraftRef.current = next;
                setSleepDraft(next);
                commitSleep(next);
              } else if (event.key === "Home") {
                event.preventDefault();
                sleepDraftRef.current = 0;
                setSleepDraft(0);
                commitSleep(0);
              } else if (event.key === "End") {
                event.preventDefault();
                sleepDraftRef.current = 10;
                setSleepDraft(10);
                commitSleep(10);
              }
            }}
            onPointerUp={() => {
              commitSleep(sleepDraftRef.current);
            }}
            onBlur={() => {
              commitSleep(sleepDraftRef.current);
            }}
          />
          <div className="uc-slider-ticks" aria-hidden="true">
            {COOLDOWN_STOPS.map((stop) => (
              <span key={stop.label} className="uc-mono">
                {stop.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 逐题型上报时长: 紧凑三行表格 */}
      <div className="uc-params__section">
        <div className="uc-params__head">
          <span className="uc-params__title">上报学习时长</span>
          <span className="uc-params__sub">区间随机 · 秒</span>
        </div>

        <div className="uc-duration-table">
          {STUDY_TYPES.map((typeMeta) => {
            const key = typeMeta.key;
            const Icon = typeMeta.icon;
            const errors = rangeErrors(drafts[key]);
            const hasError = errors.min !== null || errors.max !== null;

            return (
              <div
                key={key}
                className={`uc-duration-row ${hasError ? "has-error" : ""}`}
              >
                <div className="uc-duration-row__main">
                  <span className="uc-duration-row__label">
                    <Icon size={15} />
                    <span>{typeMeta.label}</span>
                  </span>
                  <div className="uc-duration-row__range">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_SECONDS}
                      value={drafts[key].min}
                      aria-label={`${typeMeta.label}最短秒数`}
                      aria-invalid={errors.min !== null}
                      disabled={disabled}
                      onChange={(event) => {
                        updateRange(key, { min: event.currentTarget.value });
                      }}
                    />
                    <span className="uc-duration-row__dash" aria-hidden="true">
                      –
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_SECONDS}
                      value={drafts[key].max}
                      aria-label={`${typeMeta.label}最长秒数`}
                      aria-invalid={errors.max !== null}
                      disabled={disabled}
                      onChange={(event) => {
                        updateRange(key, { max: event.currentTarget.value });
                      }}
                    />
                    <span className="uc-duration-row__unit">秒</span>
                  </div>
                </div>
                {hasError && (
                  <p className="uc-duration-row__error" role="alert">
                    {errors.min ?? errors.max}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 反刷课检测 */}
      <div className="uc-params__section">
        <AntiDetectionControl disabled={disabled} />
      </div>
    </section>
  );
}
