"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import clsx from "clsx";
import { useRef } from "react";
import styles from "./sidebar-layout.module.css";

export function MobileSidebarBackdrop() {
  const { isMobile, isMobileOpen, toggleHeaderSidebar } = useSidebar();

  const touchStartXRef = useRef<number>(0);
  const touchEndXRef = useRef<number>(0);

  if (!isMobile) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.targetTouches[0].clientX;
    touchEndXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    const swipeDistance = touchStartXRef.current - touchEndXRef.current;
    const minSwipeDistance = 40;

    if (swipeDistance > minSwipeDistance) {
      toggleHeaderSidebar();
    }
  };

  return (
    <div
      className={clsx(styles.backdrop, isMobileOpen && styles.backdrop_active)}
      onClick={toggleHeaderSidebar}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    />
  );
}
