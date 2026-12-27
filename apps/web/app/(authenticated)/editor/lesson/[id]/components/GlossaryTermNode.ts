import {
  TextNode,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedTextNode,
  type DOMConversionMap,
  type DOMConversionOutput,
  type DOMExportOutput,
  type Spread,
} from 'lexical';

export type SerializedGlossaryTermNode = Spread<
  {
    termId: string;
    termTitle: string;
    type: 'glossary-term';
    version: 1;
  },
  SerializedTextNode
>;

export class GlossaryTermNode extends TextNode {
  __termId: string;
  __termTitle: string;

  static getType(): string {
    return 'glossary-term';
  }

  static clone(node: GlossaryTermNode): GlossaryTermNode {
    return new GlossaryTermNode(node.__termId, node.__termTitle, node.__text, node.__key);
  }

  constructor(termId: string, termTitle: string, text: string, key?: NodeKey) {
    super(text, key);
    this.__termId = termId;
    this.__termTitle = termTitle;
  }

  getTermId(): string {
    return this.__termId;
  }

  setTermId(termId: string): void {
    const writable = this.getWritable();
    writable.__termId = termId;
  }

  getTermTitle(): string {
    return this.__termTitle;
  }

  setTermTitle(termTitle: string): void {
    const writable = this.getWritable();
    writable.__termTitle = termTitle;
  }

  createDOM(config: EditorConfig): HTMLElement {
    const element = super.createDOM(config);
    element.setAttribute('data-glossary-term-id', this.__termId);
    if (this.__termTitle) {
      element.setAttribute('data-glossary-term-title', this.__termTitle);
      element.setAttribute('aria-label', this.__termTitle);
    }
    const existing = element.getAttribute('class') ?? '';
    element.setAttribute('class', existing ? `${existing} glossary-term` : 'glossary-term');
    return element;
  }

  updateDOM(prevNode: this, dom: HTMLElement, config: EditorConfig): boolean {
    const updated = super.updateDOM(prevNode, dom, config);
    const prev = prevNode as GlossaryTermNode;
    if (prev.__termId !== this.__termId) {
      dom.setAttribute('data-glossary-term-id', this.__termId);
    }
    if (prev.__termTitle !== this.__termTitle) {
      if (this.__termTitle) {
        dom.setAttribute('data-glossary-term-title', this.__termTitle);
        dom.setAttribute('aria-label', this.__termTitle);
      } else {
        dom.removeAttribute('data-glossary-term-title');
        dom.removeAttribute('aria-label');
      }
    }
    return updated;
  }

  exportDOM(): DOMExportOutput {
    const element = document.createElement('span');
    element.setAttribute('data-glossary-term-id', this.__termId);
    if (this.__termTitle) {
      element.setAttribute('data-glossary-term-title', this.__termTitle);
    }
    element.setAttribute('class', 'glossary-term');
    element.textContent = this.__text;
    return { element };
  }

  static importDOM(): DOMConversionMap | null {
    return {
      span: (node: HTMLElement) => {
        if (!node.hasAttribute('data-glossary-term-id')) return null;
        return {
          conversion: convertGlossaryTermElement,
          priority: 1,
        };
      },
    };
  }

  static importJSON(serialized: SerializedGlossaryTermNode): GlossaryTermNode {
    const node = $createGlossaryTermNode(serialized.termId, serialized.termTitle ?? '', serialized.text);
    node.setFormat(serialized.format);
    node.setDetail(serialized.detail);
    node.setMode(serialized.mode);
    node.setStyle(serialized.style);
    return node;
  }

  exportJSON(): SerializedGlossaryTermNode {
    return {
      ...super.exportJSON(),
      termId: this.__termId,
      termTitle: this.__termTitle,
      type: 'glossary-term',
      version: 1,
    };
  }

  isTextEntity(): true {
    return true;
  }
}

function convertGlossaryTermElement(node: HTMLElement): DOMConversionOutput {
  const termId = node.getAttribute('data-glossary-term-id') ?? '';
  const termTitle = node.getAttribute('data-glossary-term-title') ?? node.getAttribute('title') ?? '';
  const text = node.textContent ?? '';
  const term = $createGlossaryTermNode(termId, termTitle, text);
  return { node: term };
}

export function $createGlossaryTermNode(termId: string, termTitle: string, text: string): GlossaryTermNode {
  return new GlossaryTermNode(termId, termTitle, text);
}

export function $isGlossaryTermNode(node: LexicalNode | null | undefined): node is GlossaryTermNode {
  return node instanceof GlossaryTermNode;
}
