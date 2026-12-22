import { useEffect } from 'react';

const DRAG_THRESHOLD_PX = 6;

// Enables buttery left-click vertical drag-to-scroll (with subtle momentum) on any scrollable container
// while keeping normal clicks and interactive controls (buttons/inputs/sliders) 100% unaffected.
export default function useDragScroll(ref, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;

    let isDown = false;
    let didDrag = false;
    let startY = 0;
    let startScrollTop = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocity = 0;
    let momentumRaf = null;

    const stopMomentum = () => {
      if (momentumRaf) {
        cancelAnimationFrame(momentumRaf);
        momentumRaf = null;
      }
    };

    const onDragStart = (e) => {
      // Prevent Chromium ghost-image dragging on album covers while drag-scrolling
      if (e.target && e.target.tagName === 'IMG') {
        e.preventDefault();
      }
    };

    const onMouseDown = (e) => {
      if (e.button !== 0) return;
      if (e.target?.closest?.('input, textarea, select, button, a')) return;
      // Ignore if clicking directly on native scrollbar
      const rect = el.getBoundingClientRect();
      if (e.clientX >= rect.right - 10) return;

      stopMomentum();
      isDown = true;
      didDrag = false;
      startY = e.clientY;
      lastY = e.clientY;
      lastTime = performance.now();
      startScrollTop = el.scrollTop;
      velocity = 0;
    };

    const onMouseMove = (e) => {
      if (!isDown) return;
      const dy = e.clientY - startY;

      if (!didDrag && Math.abs(dy) >= DRAG_THRESHOLD_PX) {
        didDrag = true;
        el.classList.add('is-dragging-scroll');
      }

      if (didDrag) {
        e.preventDefault();
        const now = performance.now();
        const dt = Math.max(1, now - lastTime);
        const step = e.clientY - lastY;
        velocity = (step / dt) * 16; // px per ~60fps frame
        lastY = e.clientY;
        lastTime = now;

        el.scrollTop = startScrollTop - dy;
      }
    };

    const finishDrag = () => {
      if (!isDown) return;
      isDown = false;

      if (didDrag) {
        el.classList.remove('is-dragging-scroll');

        // Swallow the trailing click event caused by mouseup after dragging
        const suppressClick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        };
        window.addEventListener('click', suppressClick, { capture: true, once: true });
        setTimeout(() => {
          window.removeEventListener('click', suppressClick, { capture: true });
        }, 120);

        // Gentle inertial momentum glide
        if (Math.abs(velocity) > 1.2) {
          let v = Math.max(-36, Math.min(36, velocity));
          const stepMomentum = () => {
            v *= 0.91;
            if (Math.abs(v) < 0.35) {
              momentumRaf = null;
              return;
            }
            el.scrollTop -= v;
            momentumRaf = requestAnimationFrame(stepMomentum);
          };
          momentumRaf = requestAnimationFrame(stepMomentum);
        }
      }
      didDrag = false;
    };

    const onWheel = () => stopMomentum();

    el.addEventListener('dragstart', onDragStart);
    el.addEventListener('mousedown', onMouseDown);
    el.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', finishDrag);
    window.addEventListener('blur', finishDrag);

    return () => {
      stopMomentum();
      el.classList.remove('is-dragging-scroll');
      el.removeEventListener('dragstart', onDragStart);
      el.removeEventListener('mousedown', onMouseDown);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', finishDrag);
      window.removeEventListener('blur', finishDrag);
    };
  }, [ref, enabled]);
}
