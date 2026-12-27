'use client';

import { useEffect, useRef } from 'react';

interface ChatProps {
  code: string | null;
}

const Chat = ({ code }: ChatProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!code || !containerRef.current) return;

    const addedScripts: HTMLScriptElement[] = [];

    // Parse the embed code HTML and extract/execute script tags
    const temp = document.createElement('div');
    temp.innerHTML = code;

    const scripts = temp.querySelectorAll('script');
    scripts.forEach((original) => {
      const script = document.createElement('script');
      // Copy all attributes (src, async, defer, id, etc.)
      Array.from(original.attributes).forEach((attr) => {
        script.setAttribute(attr.name, attr.value);
      });
      // Copy inline script content
      if (original.textContent) {
        script.textContent = original.textContent;
      }
      document.body.appendChild(script);
      addedScripts.push(script);
    });

    // Append top-level non-script elements (e.g. noscript, div placeholders)
    Array.from(temp.childNodes).forEach((node) => {
      if (node.nodeName !== 'SCRIPT') {
        containerRef.current?.appendChild(node.cloneNode(true));
      }
    });

    return () => {
      addedScripts.forEach((s) => s.remove());
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [code]);

  if (!code) return null;

  return <div ref={containerRef} />;
};

export default Chat;
