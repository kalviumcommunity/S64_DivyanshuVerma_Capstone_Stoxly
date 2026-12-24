import { useEffect } from 'react';

/** Marks every [data-see] block inside `root` once it scrolls into view, which starts its entrance. */
export function useSeen(root, ready = true) {
  useEffect(() => {
    const page = root.current; // gone when the page has already given way to another one
    if (!ready || !page) return undefined;
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.toggleAttribute('data-seen', true);
        observer.unobserve(target);
      }
    }, { rootMargin: '0px 0px -18%' });
    const watch = () => { for (const block of page.querySelectorAll('[data-see]:not([data-seen])')) observer.observe(block); };
    watch();
    const arrivals = new MutationObserver(watch); // blocks that wait for data come later
    arrivals.observe(page, { childList: true, subtree: true });
    return () => { observer.disconnect(); arrivals.disconnect(); };
  }, [root, ready]);
}
