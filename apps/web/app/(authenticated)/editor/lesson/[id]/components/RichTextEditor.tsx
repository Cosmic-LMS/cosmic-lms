'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { ListItemNode, ListNode } from '@lexical/list';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LinkNode, TOGGLE_LINK_COMMAND, $createLinkNode, $isLinkNode } from '@lexical/link';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import {
  $getRoot,
  $createParagraphNode,
  $createTextNode,
  $getSelection,
  FORMAT_TEXT_COMMAND,
  $isRangeSelection,
} from 'lexical';
import { $setBlocksType } from '@lexical/selection';
import { $createHeadingNode } from '@lexical/rich-text';
import { INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND, $createListItemNode, $createListNode } from '@lexical/list';
import { $generateHtmlFromNodes } from '@lexical/html';
import {
  GlossaryTermNode,
  $createGlossaryTermNode,
  $isGlossaryTermNode,
} from './GlossaryTermNode';
import GlossaryTermPickerModal from './GlossaryTermPickerModal';
import { GlossaryTerm } from '@/app/types';

interface RichTextEditorProps {
  initialContent: string;
  onChange: (html: string) => void;
  placeholder?: string;
  professionId?: number;
}

// Toolbar Plugin
function ToolbarPlugin({ professionId }: { professionId?: number }) {
  const [editor] = useLexicalComposerContext();
  const t = useTranslations('editor');
  const [linkUrl, setLinkUrl] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [openInNewTab, setOpenInNewTab] = useState(true);
  const [showTermPicker, setShowTermPicker] = useState(false);
  const [pickerSelectedText, setPickerSelectedText] = useState('');
  const [canInsertTerm, setCanInsertTerm] = useState(false);
  const [canRemoveTerm, setCanRemoveTerm] = useState(false);

  useEffect(() => {
    if (!professionId) return;
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) {
          setCanInsertTerm(false);
          setCanRemoveTerm(false);
          return;
        }
        setCanInsertTerm(!selection.isCollapsed());
        const nodes = selection.getNodes();
        setCanRemoveTerm(nodes.some((n) => $isGlossaryTermNode(n)));
      });
    });
  }, [editor, professionId]);

  const openTermPicker = () => {
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection) && !selection.isCollapsed()) {
        setPickerSelectedText(selection.getTextContent());
        setShowTermPicker(true);
      }
    });
  };

  const applyTerm = (term: GlossaryTerm) => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || selection.isCollapsed()) return;
      const text = selection.getTextContent();
      if (!text) return;
      const node = $createGlossaryTermNode(term.id, term.title, text);
      selection.insertNodes([node]);
    });
  };

  const removeTerm = () => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const nodes = selection.getNodes();
      nodes.forEach((node) => {
        if ($isGlossaryTermNode(node)) {
          const plain = $createTextNode(node.getTextContent());
          plain.setFormat(node.getFormat());
          node.replace(plain);
        }
      });
    });
  };
  
  const formatHeading = (level: 3 | 4 | 5) => {
    editor.update(() => {
      const selection = $getSelection();
      if (selection) {
        $setBlocksType(selection, () => $createHeadingNode(`h${level}`));
      }
    });
  };

  const formatText = (format: 'bold' | 'italic' | 'underline') => {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
  };

  const formatList = (type: 'bullet' | 'number') => {
    editor.update(() => {
      const selection = $getSelection();
      if (selection) {
        if (type === 'bullet') {
          editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined);
        } else {
          editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined);
        }
      }
    });
  };

  const formatParagraph = () => {
    editor.update(() => {
      const selection = $getSelection();
      if (selection) {
        $setBlocksType(selection, () => $createParagraphNode());
      }
    });
  };

  const toggleLink = () => {
    if (!showLinkInput) {
      editor.getEditorState().read(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection) && !selection.isCollapsed()) {
          let existingLink: LinkNode | null = null;
          for (const node of selection.getNodes()) {
            let parent = node.getParent();
            while (parent) {
              if ($isLinkNode(parent)) {
                existingLink = parent;
                break;
              }
              parent = parent.getParent();
            }
            if (existingLink) break;
          }
          setLinkUrl(existingLink ? existingLink.getURL() : '');
          setOpenInNewTab(existingLink ? existingLink.getTarget() !== '_self' : true);
          setShowLinkInput(true);
        }
      });
    } else {
      setShowLinkInput(false);
    }
  };

  const applyLink = () => {
    if (!linkUrl.trim()) {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
    } else {
      let formattedUrl = linkUrl;
      if (!/^https?:\/\//i.test(formattedUrl)) {
        formattedUrl = 'https://' + formattedUrl;
      }
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, {
        url: formattedUrl,
        target: openInNewTab ? '_blank' : '_self',
        rel: openInNewTab ? 'noopener noreferrer' : null,
      });
    }
    setLinkUrl('');
    setOpenInNewTab(true);
    setShowLinkInput(false);
  };

  const removeLink = () => {
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
  };

  return (
    <div className="flex flex-wrap gap-1 p-2 bg-slate-700 rounded-t-lg border-b border-slate-600">
      <button 
        onClick={() => formatHeading(3)}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm"
        title="Heading 3"
        type="button"
      >
        H3
      </button>
      <button 
        onClick={() => formatHeading(4)}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm"
        title="Heading 4"
        type="button"
      >
        H4
      </button>
      <button 
        onClick={formatParagraph}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm"
        title="Paragraph"
        type="button"
      >
        P
      </button>
      <div className="w-px h-6 bg-slate-600 mx-1 self-center"></div>
      <button 
        onClick={() => formatText('bold')}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm font-bold"
        title={t('bold')}
        type="button"
      >
        B
      </button>
      <button 
        onClick={() => formatText('italic')}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm italic"
        title={t('italic')}
        type="button"
      >
        I
      </button>
      <button 
        onClick={() => formatText('underline')}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm underline"
        title={t('underline')}
        type="button"
      >
        U
      </button>
      <div className="w-px h-6 bg-slate-600 mx-1 self-center"></div>
      <button 
        onClick={() => formatList('bullet')}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm"
        title={t('bulletList')}
        type="button"
      >
        • List
      </button>
      <button 
        onClick={() => formatList('number')}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm"
        title={t('numberedList')}
        type="button"
      >
        1. List
      </button>
      <div className="w-px h-6 bg-slate-600 mx-1 self-center"></div>
      <button 
        onClick={toggleLink}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm underline"
        title={t('link')}
        type="button"
      >
        Link
      </button>
      <button 
        onClick={removeLink}
        className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm line-through"
        title={t('removeLink')}
        type="button"
      >
        Link
      </button>
      
      {showLinkInput && (
        <div className="flex items-center ml-1 gap-1">
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="URL..."
            className="px-2 py-1 bg-slate-800 text-white border border-slate-600 rounded text-sm w-40"
            onKeyDown={(e) => e.key === 'Enter' && applyLink()}
          />
          <label className="flex items-center gap-1 text-white text-xs whitespace-nowrap">
            <input
              type="checkbox"
              checked={openInNewTab}
              onChange={(e) => setOpenInNewTab(e.target.checked)}
            />
            {t('openInNewTab')}
          </label>
          <button
            onClick={applyLink}
            className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 rounded text-white text-sm"
            type="button"
          >
            OK
          </button>
        </div>
      )}

      {professionId !== undefined && (
        <>
          <div className="w-px h-6 bg-slate-600 mx-1 self-center"></div>
          <button
            onClick={openTermPicker}
            disabled={!canInsertTerm}
            className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('glossary.term')}
            type="button"
          >
            {t('glossary.termShort')}
          </button>
          <button
            onClick={removeTerm}
            disabled={!canRemoveTerm}
            className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-white text-sm line-through disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('glossary.removeTerm')}
            type="button"
          >
            {t('glossary.termShort')}
          </button>
        </>
      )}

      {professionId !== undefined && showTermPicker && (
        <GlossaryTermPickerModal
          isOpen={showTermPicker}
          professionId={professionId}
          selectedText={pickerSelectedText}
          onClose={() => setShowTermPicker(false)}
          onSelect={applyTerm}
        />
      )}
    </div>
  );
}

// OnChange Plugin
function OnChangePlugin({ onChange }: { onChange: (html: string) => void }) {
  const [editor] = useLexicalComposerContext();
  
  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const html = $generateHtmlFromNodes(editor);
        onChange(html);
      });
    });
  }, [editor, onChange]);
  
  return null;
}

// Initial Content Plugin
function InitialContentPlugin({ initialHtml }: { initialHtml: string }) {
  const [editor] = useLexicalComposerContext();
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (isInitialized || !initialHtml) return;
    
    editor.update(() => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(initialHtml, 'text/html');
      const root = $getRoot();
      root.clear();

      const processElement = (htmlElement: Element, parentNode: any) => {
        let lexicalNode;

        switch (htmlElement.nodeName.toLowerCase()) {
          case 'h3':
            lexicalNode = $createHeadingNode('h3');
            break;
          case 'h4':
            lexicalNode = $createHeadingNode('h4');
            break;
          case 'h5':
            lexicalNode = $createHeadingNode('h5');
            break;
          case 'ul':
            lexicalNode = $createListNode('bullet');
            break;
          case 'ol':
            lexicalNode = $createListNode('number');
            break;
          case 'li':
            lexicalNode = $createListItemNode();
            break;
          case 'p':
          default:
            lexicalNode = $createParagraphNode();
            break;
        }

        if (lexicalNode) {
          parentNode.append(lexicalNode);

          htmlElement.childNodes.forEach(child => {
            if (child.nodeType === Node.ELEMENT_NODE) {
              const element = child as Element;
              const tagName = element.nodeName.toLowerCase();
              
              if (tagName === 'a') {
                const url = element.getAttribute('href') || '';
                const linkNode = $createLinkNode(url, {
                  target: element.getAttribute('target') || undefined,
                  rel: element.getAttribute('rel') || undefined,
                });
                if (element.textContent) {
                  linkNode.append($createTextNode(element.textContent));
                }
                lexicalNode.append(linkNode);
              } else if (['b', 'strong', 'i', 'em', 'u', 'span'].includes(tagName)) {
                const text = element.textContent || '';
                const termId = element.getAttribute('data-glossary-term-id');
                let textNode;
                if (tagName === 'span' && termId) {
                  const termTitle = element.getAttribute('data-glossary-term-title') ?? element.getAttribute('title') ?? '';
                  textNode = $createGlossaryTermNode(termId, termTitle, text);
                } else {
                  textNode = $createTextNode(text);
                  if (tagName === 'b' || tagName === 'strong') textNode.setFormat('bold');
                  if (tagName === 'i' || tagName === 'em') textNode.setFormat('italic');
                  if (tagName === 'u') textNode.setFormat('underline');
                }
                lexicalNode.append(textNode);
              } else if (['ul', 'ol', 'li', 'h3', 'h4', 'h5', 'p'].includes(tagName)) {
                processElement(element, lexicalNode);
              } else {
                // For other elements, just get text content
                const text = element.textContent || '';
                if (text) lexicalNode.append($createTextNode(text));
              }
            } else if (child.nodeType === Node.TEXT_NODE) {
              const text = child.textContent || '';
              lexicalNode.append($createTextNode(text));
            }
          });
        }
      };

      let hasContent = false;
      Array.from(doc.body.childNodes).forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          processElement(node as Element, root);
          hasContent = true;
        } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
          const paragraph = $createParagraphNode();
          paragraph.append($createTextNode(node.textContent));
          root.append(paragraph);
          hasContent = true;
        }
      });

      if (!hasContent) {
        root.append($createParagraphNode());
      }
    });
    
    setIsInitialized(true);
  }, [editor, initialHtml, isInitialized]);

  return null;
}

export default function RichTextEditor({ initialContent, onChange, placeholder, professionId }: RichTextEditorProps) {
  const t = useTranslations('editor');
  const editorKey = useRef(Date.now()).current;

  const initialConfig = {
    namespace: 'RichTextEditor',
    theme: {
      text: {
        bold: 'font-bold',
        italic: 'italic',
        underline: 'underline',
      },
      link: 'text-indigo-400 underline hover:text-indigo-300 cursor-pointer',
      heading: {
        h3: 'text-xl font-bold mb-2',
        h4: 'text-lg font-semibold mb-2',
        h5: 'text-base font-medium mb-1',
      },
      list: {
        ul: 'list-disc ml-4 mb-2',
        ol: 'list-decimal ml-4 mb-2',
        listitem: 'mb-1',
      },
      paragraph: 'mb-2',
    },
    onError: (error: Error) => {
      console.error('Lexical error:', error);
    },
    nodes: [HeadingNode, ListNode, ListItemNode, QuoteNode, LinkNode, GlossaryTermNode],
  };

  const handleChange = useCallback((html: string) => {
    onChange(html);
  }, [onChange]);

  return (
    <LexicalComposer key={editorKey} initialConfig={initialConfig}>
      <div className="rounded-lg overflow-hidden border border-slate-700">
        <ToolbarPlugin professionId={professionId} />
        <div className="relative">
          <RichTextPlugin
            contentEditable={
              <ContentEditable 
                className="min-h-[100px] p-3 bg-slate-800 text-white outline-none rich-text-editor"
                style={{ minHeight: '100px' }}
              />
            }
            placeholder={
              <div className="absolute top-3 left-3 text-slate-500 pointer-events-none">
                {placeholder || t('enterText')}
              </div>
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
        <HistoryPlugin />
        <ListPlugin />
        <LinkPlugin />
        <InitialContentPlugin initialHtml={initialContent} />
        <OnChangePlugin onChange={handleChange} />
      </div>
    </LexicalComposer>
  );
}
