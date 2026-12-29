export function clampIndex(index, length) {
  if (length <= 0) return 0;
  if (index < 0) return 0;
  if (index >= length) return length - 1;
  return index;
}

export function wrapIndex(index, length) {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

export function scrollHorizontalTo(container, itemEl) {
  if (!container || !itemEl) return;
  const pad = 46;
  const itemLeft = itemEl.offsetLeft;
  const itemRight = itemLeft + itemEl.offsetWidth;
  const viewLeft = container.scrollLeft;
  const viewRight = viewLeft + container.clientWidth;
  if (itemLeft - pad < viewLeft) {
    container.scrollLeft = Math.max(0, itemLeft - pad);
  } else if (itemRight + pad > viewRight) {
    container.scrollLeft = itemRight + pad - container.clientWidth;
  }
}

export function scrollVerticalTo(container, itemEl) {
  if (!container || !itemEl) return;
  const top = itemEl.offsetTop;
  const bottom = top + itemEl.offsetHeight;
  const viewTop = container.scrollTop;
  const viewBottom = viewTop + container.clientHeight;
  if (top - 12 < viewTop) {
    container.scrollTop = Math.max(0, top - 12);
  } else if (bottom + 12 > viewBottom) {
    container.scrollTop = bottom + 12 - container.clientHeight;
  }
}
