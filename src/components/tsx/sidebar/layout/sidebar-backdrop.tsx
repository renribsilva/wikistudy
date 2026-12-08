"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import clsx from "clsx";
import { useEffect, useRef } from "react";
import styles from "./sidebar-layout.module.css";

export function MobileSidebarBackdrop() {
  const { isMobile, isMobileOpen, toggleHeaderSidebar } = useSidebar();

  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isMobile || !isMobileOpen) return;

    const minSwipeDistance = 40;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      touchStartXRef.current = e.touches[0].clientX;
      touchEndXRef.current = e.touches[0].clientX;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchStartXRef.current === null || e.touches.length === 0) return;
      touchEndXRef.current = e.touches[0].clientX;
    };

    const handleTouchEnd = () => {
      if (touchStartXRef.current === null || touchEndXRef.current === null) {
        return;
      }

      const swipeDistance = touchStartXRef.current - touchEndXRef.current;

      touchStartXRef.current = null;
      touchEndXRef.current = null;

      if (swipeDistance > minSwipeDistance) {
        toggleHeaderSidebar();
      }
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [isMobile, isMobileOpen, toggleHeaderSidebar]);

  if (!isMobile) return null;

  return (
    <div
      className={clsx(styles.backdrop, isMobileOpen && styles.backdrop_active)}
      onClick={toggleHeaderSidebar}
    />
  );
}
