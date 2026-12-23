type Props = Partial<Record<'class' | 'type' | 'role' | 'testid' | 'id' | 'for' | 'min' | 'max' | 'step' | 'value' | `aria-${string}`, string>> & { click?: () => void };

/** A new element with attributes and children. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'function') e.addEventListener('click', v);
    else if (v !== undefined) e.setAttribute(k === 'testid' ? 'data-testid' : k, v);
  }
  e.append(...children);
  return e;
}
