import {mountPageScroll} from './scroll/mount-page.mjs';
const layer = document.querySelector('[data-scroll-layer]');
const spacer = document.querySelector('[data-scroll-spacer]');
export function initPlateScroll() {
  if ('smoothScroll' in document.documentElement.dataset) return !!window.smoothScroll;
  mountPageScroll({
    header: '.site-header',
    content: ['.license-band', 'main', 'footer'],
    ...(layer && spacer ? { layer, spacer } : {}),
  });
  return !!window.smoothScroll;
}
