import { IconDeviceDesktop, IconMoon, IconSun } from "@tabler/icons-react";
import { motion } from "motion/react";

import { useTheme, type ThemePreference } from "@/ui/theme/theme";

const ORDER: ReadonlyArray<ThemePreference> = ["light", "system", "dark"];

const META: Record<ThemePreference, { label: string; Icon: typeof IconSun }> = {
  light: { label: "浅色", Icon: IconSun },
  system: { label: "系统", Icon: IconDeviceDesktop },
  dark: { label: "深色", Icon: IconMoon },
};

export interface ThemeSegmentedProps {
  layoutScope?: string;
}

/** 三态分段外观切换控件: 带物理弹簧滑动滑块 */
export function ThemeSegmented({ layoutScope = "default" }: ThemeSegmentedProps) {
  const theme = useTheme();

  return (
    <div className="uc-theme-segmented" role="radiogroup" aria-label="界面外观">
      {ORDER.map((pref) => {
        const active = theme.preference === pref;
        const { label, Icon } = META[pref];
        return (
          <button
            key={pref}
            type="button"
            role="radio"
            aria-checked={active}
            className={`uc-theme-segmented__btn ${active ? "is-active" : ""}`}
            title={`外观：${label}`}
            aria-label={`切换到${label}外观`}
            onClick={() => {
              theme.setPreference(pref);
            }}
          >
            {active && (
              <motion.span
                layoutId={`uc-theme-pill-${layoutScope}`}
                className="uc-theme-segmented__pill"
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
              />
            )}
            <span className="uc-theme-segmented__icon">
              <Icon size={14} stroke={1.9} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
