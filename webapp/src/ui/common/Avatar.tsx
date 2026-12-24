import { useState } from "react";

/** 头像: 加载前与失败时平稳展示姓名首字色块，避免空白闪烁 */
export interface AvatarProps {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
}

const hashName = (name: string): number => {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
  }
  return hash;
};

export function Avatar({ name, url, size = 36, className }: AvatarProps) {
  const [prevUrl, setPrevUrl] = useState(url);
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">("loading");

  if (prevUrl !== url) {
    setPrevUrl(url);
    setStatus("loading");
  }

  const trimmed = name.trim();
  const initial = trimmed.length > 0 ? Array.from(trimmed)[0] : "?";
  const tone = hashName(trimmed) % 6;
  const imageUrl = typeof url === "string" ? url.trim() : "";
  const shouldAttempt = imageUrl.length > 0 && status !== "failed";

  return (
    <span
      className={`uc-avatar uc-avatar--tone-${tone} ${shouldAttempt ? "uc-avatar--image" : ""} ${className ?? ""}`}
      style={{
        position: "relative",
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        overflow: "hidden",
      }}
      aria-hidden="true"
    >
      {initial.toUpperCase()}
      {shouldAttempt && (
        <img
          src={imageUrl}
          alt={name}
          onLoad={() => {
            setStatus("loaded");
          }}
          onError={() => {
            setStatus("failed");
          }}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
            opacity: status === "loaded" ? 1 : 0,
          }}
        />
      )}
    </span>
  );
}
