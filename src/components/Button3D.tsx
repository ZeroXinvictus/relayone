"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "neutral" | "mint" | "danger";
type Size = "sm" | "md" | "lg";

type Button3DProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

const sizeMap: Record<Size, string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-3.5 py-2 text-xs sm:text-sm",
  lg: "px-4 py-2.5 text-sm"
};

export function Button3D({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...rest
}: Button3DProps) {
  return (
    <button
      type={rest.type || "button"}
      className={`btn-3d btn-3d-${variant} ${sizeMap[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
