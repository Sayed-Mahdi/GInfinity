"use client";

import { useEffect } from "react";

export function PhoneScaleLock() {
  useEffect(() => {
    const isPhone = () =>
      window.matchMedia("(pointer: coarse)").matches &&
      window.innerWidth <= 900;

    const stopGesture = (event: Event) => {
      if (isPhone() && event.cancelable) {
        event.preventDefault();
      }
    };

    const stopPinch = (event: TouchEvent) => {
      if (
        isPhone() &&
        event.touches.length > 1 &&
        event.cancelable
      ) {
        event.preventDefault();
      }
    };

    const options: AddEventListenerOptions = {
      passive: false,
      capture: true
    };

    const gestures = [
      "gesturestart",
      "gesturechange",
      "gestureend"
    ];

    for (const name of gestures) {
      document.addEventListener(name, stopGesture, options);
    }

    document.addEventListener("touchstart", stopPinch, options);
    document.addEventListener("touchmove", stopPinch, options);

    return () => {
      for (const name of gestures) {
        document.removeEventListener(name, stopGesture, options);
      }

      document.removeEventListener("touchstart", stopPinch, options);
      document.removeEventListener("touchmove", stopPinch, options);
    };
  }, []);

  return null;
}
