"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "neutral" | "raised" | "accent" | "mint" | "danger";
type Size = "sm" | "md" | "lg";

type Button3DProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

export function Button3D({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...rest
}: Button3DProps) {
  const variantClass = variant === "primary" ? "" : `btn-3d-${variant}`;
  return (
    <button
      type={rest.type || "button"}
      className={`btn3d btn-3d btn3d-${size} ${variantClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
