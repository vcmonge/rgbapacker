export type ElementChild = Node | string | number | boolean | null | undefined;

export interface ElementAttrs {
  className?: string;
  id?: string;
  title?: string;
  role?: string;
  type?: string;
  value?: string;
  placeholder?: string;
  accept?: string;
  htmlFor?: string;
  inputMode?: string;
  maxLength?: number;
  tabIndex?: number;
  multiple?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  hidden?: boolean;
  selected?: boolean;
  dataset?: Record<string, string>;
  attrs?: Record<string, string | number | boolean | null | undefined>;
  [key: `aria-${string}`]: string | undefined;
  [key: `data-${string}`]: string | undefined;
}

function appendChildValue(parent: HTMLElement, child: ElementChild): void {
  if (child === null || child === undefined || child === false || child === true) {
    return;
  }

  if (child instanceof Node) {
    parent.appendChild(child);
    return;
  }

  parent.appendChild(document.createTextNode(String(child)));
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: ElementAttrs,
  children?: ElementChild | readonly ElementChild[],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null) {
        continue;
      }

      if (key === 'className') {
        element.className = String(value);
      } else if (key === 'htmlFor') {
        element.setAttribute('for', String(value));
      } else if (key === 'readOnly') {
        if (value) {
          element.setAttribute('readonly', '');
        }
      } else if (key === 'inputMode') {
        element.setAttribute('inputmode', String(value));
      } else if (key === 'maxLength') {
        element.setAttribute('maxlength', String(value));
      } else if (key === 'tabIndex') {
        element.tabIndex = Number(value);
      } else if (key === 'dataset' && typeof value === 'object') {
        for (const [dataKey, dataValue] of Object.entries(value as Record<string, string>)) {
          element.dataset[dataKey] = dataValue;
        }
      } else if (key === 'attrs' && typeof value === 'object') {
        for (const [attrKey, attrValue] of Object.entries(
          value as Record<string, string | number | boolean | null | undefined>,
        )) {
          if (attrValue === undefined || attrValue === null || attrValue === false) {
            continue;
          }
          element.setAttribute(attrKey, attrValue === true ? '' : String(attrValue));
        }
      } else if (typeof value === 'boolean') {
        if (value) {
          element.setAttribute(key, '');
        }
      } else {
        element.setAttribute(key, String(value));
      }
    }
  }

  if (children !== undefined) {
    if (Array.isArray(children)) {
      for (const child of children) {
        appendChildValue(element, child);
      }
    } else {
      appendChildValue(element, children as ElementChild);
    }
  }

  return element;
}

export function clearElement(node: Element): void {
  node.replaceChildren();
}
