export type VNodeChild = VNode | string | null | undefined | false;

export interface VNode {
  tag: string;
  key?: string;
  attrs?: Record<string, string | number | boolean | undefined | null>;
  on?: Record<string, (ev: Event) => void>;
  children?: VNodeChild[];
}

export interface HProps {
  key?: string;
  attrs?: VNode['attrs'];
  on?: VNode['on'];
}

export function h(tag: string, props: HProps = {}, ...children: VNodeChild[]): VNode {
  return {
    tag,
    key: props.key,
    attrs: props.attrs,
    on: props.on,
    children,
  };
}

interface StoredEl extends Element {
  __vkey?: string;
  __vattrs?: Record<string, string>;
  __vevents?: Record<string, EventListener>;
}

function applyAttrs(el: Element, attrs: VNode['attrs']): void {
  const stored = el as StoredEl;
  const prev = stored.__vattrs ?? {};
  const next: Record<string, string> = {};

  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      next[k] = v === true ? '' : String(v);
    }
  }

  for (const k of Object.keys(prev)) {
    if (!(k in next)) el.removeAttribute(k);
  }
  for (const k of Object.keys(next)) {
    if (prev[k] !== next[k]) el.setAttribute(k, next[k]);
  }

  stored.__vattrs = next;
}

function applyEvents(el: Element, handlers: VNode['on']): void {
  const stored = el as StoredEl;
  const prev = stored.__vevents ?? {};
  const next: Record<string, EventListener> = {};

  if (handlers) {
    for (const [name, fn] of Object.entries(handlers)) {
      next[name] = fn as EventListener;
    }
  }

  for (const [name, fn] of Object.entries(prev)) {
    el.removeEventListener(name, fn);
  }
  for (const [name, fn] of Object.entries(next)) {
    el.addEventListener(name, fn);
  }

  stored.__vevents = next;
}

function createElement(vnode: VNode): Element {
  const el = document.createElement(vnode.tag);
  (el as StoredEl).__vkey = vnode.key;
  applyAttrs(el, vnode.attrs);
  applyEvents(el, vnode.on);
  patchChildren(el, vnode.children ?? []);
  return el;
}

function patchElement(el: Element, vnode: VNode): void {
  (el as StoredEl).__vkey = vnode.key;
  applyAttrs(el, vnode.attrs);
  applyEvents(el, vnode.on);
  patchChildren(el, vnode.children ?? []);
}

export function patchChildren(parent: Element, rawChildren: VNodeChild[]): void {
  const kids = rawChildren.filter(
    (k): k is VNode | string => k !== null && k !== undefined && k !== false,
  );

  const oldNodes = Array.from(parent.childNodes);
  const oldKeyed = new Map<string, Element>();
  const oldUnkeyed: Node[] = [];

  for (const node of oldNodes) {
    const key = node.nodeType === 1 ? (node as StoredEl).__vkey : undefined;
    if (typeof key === 'string') {
      oldKeyed.set(key, node as Element);
    } else {
      oldUnkeyed.push(node);
    }
  }

  const used = new Set<Node>();
  const nextNodes: Node[] = [];

  for (const kid of kids) {
    if (typeof kid === 'string') {
      const reuse = oldUnkeyed.find(
        (n) => !used.has(n) && n.nodeType === Node.TEXT_NODE,
      );
      if (reuse) {
        if (reuse.textContent !== kid) reuse.textContent = kid;
        used.add(reuse);
        nextNodes.push(reuse);
      } else {
        nextNodes.push(document.createTextNode(kid));
      }
      continue;
    }

    if (kid.key !== undefined) {
      const existing = oldKeyed.get(kid.key);
      if (existing) {
        patchElement(existing, kid);
        used.add(existing);
        nextNodes.push(existing);
        continue;
      }
      nextNodes.push(createElement(kid));
      continue;
    }

    const reuseEl = oldUnkeyed.find(
      (n) =>
        !used.has(n) &&
        n.nodeType === 1 &&
        (n as Element).tagName === kid.tag.toUpperCase(),
    );
    if (reuseEl) {
      patchElement(reuseEl as Element, kid);
      used.add(reuseEl);
      nextNodes.push(reuseEl);
    } else {
      nextNodes.push(createElement(kid));
    }
  }

  for (const node of oldNodes) {
    if (!used.has(node) && !nextNodes.includes(node)) {
      parent.removeChild(node);
    }
  }

  let ref: Node | null = parent.firstChild;
  for (const node of nextNodes) {
    if (ref === node) {
      ref = ref.nextSibling;
    } else {
      parent.insertBefore(node, ref);
    }
  }
}
