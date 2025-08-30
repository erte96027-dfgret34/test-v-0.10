import React, { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface HolographicPanelProps {
  children: ReactNode;
  className?: string;
  glowing?: boolean;
  scanning?: boolean;
}

export function HolographicPanel({ 
  children, 
  className, 
  glowing = false,
  scanning = false 
}: HolographicPanelProps) {
  return (
    <div 
      className={cn(
        "holographic-panel p-6",
        glowing && "animate-pulse-glow",
        scanning && "animate-border-scan",
        className
      )}
    >
      {children}
    </div>
  );
}
