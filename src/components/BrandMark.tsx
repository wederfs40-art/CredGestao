import React from "react";

interface BrandMarkProps {
  logoDataUrl?: string;
  inverse?: boolean;
  size?: number;
  label?: string;
}

export default function BrandMark({
  logoDataUrl,
  inverse = false,
  size = 42,
  label = "CG",
}: BrandMarkProps) {
  if (logoDataUrl) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.32),
          background: "#ffffff",
          border: "1px solid var(--border-subtle)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          flexShrink: 0,
          padding: 4,
          boxShadow: "0 4px 12px rgba(20, 20, 24, 0.08)",
        }}
      >
        <img
          src={logoDataUrl}
          alt="Logo"
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </div>
    );
  }

  return (
    <div
      className={`brand-mark ${inverse ? "inverse" : ""}`}
      style={size !== 42 ? { width: size, height: size, fontSize: Math.round(size * 0.38) } : undefined}
    >
      {label}
    </div>
  );
}
