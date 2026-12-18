import type { Page } from '@playwright/test';

export async function installDomCursor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const make = () => {
      if (document.getElementById('v-cursor')) return;
      const dot = document.createElement('div');
      dot.id = 'v-cursor';
      dot.setAttribute('popover', 'manual');
      dot.style.cssText =
        'position:fixed;inset:auto;margin:0;border:0;padding:0;background:none;overflow:visible;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transition:transform 380ms cubic-bezier(.4,0,.2,1);transform:translate(1100px,560px)';
      dot.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M2 2 L2 17 L6.2 13.2 L9 19.5 L11.6 18.3 L8.8 12 L14.5 12 Z" fill="#fff" stroke="#0b0f14" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      document.documentElement.appendChild(dot);
      const raise = () => {
        try {
          dot.hidePopover();
          dot.showPopover();
        } catch {}
      };
      raise();
      window.addEventListener(
        'mousemove',
        (event) => {
          raise();
          void dot.offsetWidth;
          dot.style.transform = `translate(${event.clientX}px,${event.clientY}px)`;
        },
        true
      );
      window.addEventListener(
        'mousedown',
        (event) => {
          const ring = document.createElement('div');
          ring.setAttribute('popover', 'manual');
          ring.style.cssText = `position:fixed;left:${event.clientX - 18}px;top:${event.clientY - 18}px;width:36px;height:36px;border-radius:50%;border:3px solid #5cc8ff;inset:auto;margin:0;padding:0;background:none;overflow:visible;z-index:2147483646;pointer-events:none;transition:transform 420ms ease-out,opacity 420ms ease-out;opacity:.95`;
          document.documentElement.appendChild(ring);
          try {
            ring.showPopover();
          } catch {}
          requestAnimationFrame(() => {
            ring.style.transform = 'scale(1.8)';
            ring.style.opacity = '0';
          });
          setTimeout(() => ring.remove(), 500);
        },
        true
      );
    };
    if (document.documentElement) make();
    else document.addEventListener('DOMContentLoaded', make);
    new MutationObserver(make).observe(document, { childList: true });
  });
}
