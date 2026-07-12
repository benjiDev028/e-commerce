import { useCallback } from "react";
import { useCartDrawerStore } from "../store/cartDrawerStore";

/**
 * Fly-to-cart animation.
 * Clones the source element and animates it along a bezier arc to the cart icon,
 * then bounces the icon and opens the drawer.
 */
export function useFlyToCart() {
  const { open: openDrawer } = useCartDrawerStore();

  const flyToCart = useCallback((sourceEl, imageSrc) => {
    const trigger = document.querySelector("[data-cart-trigger]");
    if (!trigger || !sourceEl) return;

    const srcRect = sourceEl.getBoundingClientRect();
    const tgtRect = trigger.getBoundingClientRect();

    const SIZE = 60;
    const startX = srcRect.left + srcRect.width / 2 - SIZE / 2;
    const startY = srcRect.top + srcRect.height / 2 - SIZE / 2;

    // Clone
    const clone = document.createElement("div");
    Object.assign(clone.style, {
      position: "fixed",
      zIndex: "9999",
      pointerEvents: "none",
      width: `${SIZE}px`,
      height: `${SIZE}px`,
      borderRadius: "6px",
      overflow: "hidden",
      left: `${startX}px`,
      top: `${startY}px`,
      backgroundColor: "#e7e5e4",
      backgroundSize: "cover",
      backgroundPosition: "center",
      willChange: "transform, opacity",
      ...(imageSrc ? { backgroundImage: `url(${imageSrc})` } : {}),
    });
    document.body.appendChild(clone);

    // Delta: clone center → trigger center
    const dx = tgtRect.left + tgtRect.width / 2 - (startX + SIZE / 2);
    const dy = tgtRect.top + tgtRect.height / 2 - (startY + SIZE / 2);

    // Mid-arc: 45% along the path, 80px above
    const arcX = dx * 0.45;
    const arcY = dy * 0.45 - 80;

    const flight = clone.animate(
      [
        { transform: "translate(0,0) scale(1)",                           opacity: 1, borderRadius: "6px" },
        { transform: `translate(${arcX}px,${arcY}px) scale(0.68)`,       opacity: 1, offset: 0.42, borderRadius: "8px" },
        { transform: `translate(${dx}px,${dy}px) scale(0.12)`,           opacity: 0, borderRadius: "50%" },
      ],
      { duration: 520, easing: "cubic-bezier(.22,.8,.32,1)", fill: "forwards" }
    );

    flight.onfinish = () => {
      clone.remove();

      // Bounce the cart icon
      trigger.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.45)", offset: 0.28 },
          { transform: "scale(0.88)", offset: 0.58 },
          { transform: "scale(1.1)",  offset: 0.78 },
          { transform: "scale(1)" },
        ],
        { duration: 360, easing: "ease-out" }
      );

      // Open drawer after the bounce settles
      setTimeout(openDrawer, 160);
    };
  }, [openDrawer]);

  return { flyToCart };
}
