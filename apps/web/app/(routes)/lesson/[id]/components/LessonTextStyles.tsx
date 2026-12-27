/**
 * Styles for lesson text blocks
 */
export function LessonTextStyles() {
  return (
    <style dangerouslySetInnerHTML={{ __html: `
      .text-block-content {
        font-size: 1.125rem;
        line-height: 1.6;
        color: var(--color-slate-300);
        overflow-wrap: anywhere;
        word-break: break-word;
      }
      .text-block-content h1, 
      .text-block-content h2, 
      .text-block-content h3,
      .text-block-content h4,
      .text-block-content h5,
      .text-block-content h6 {
        color: var(--color-white);
        font-weight: bold;
      }
      .text-block-content h1 { font-size: 2.25rem; margin-bottom: 1rem; }
      .text-block-content h2 { font-size: 1.75rem; margin-bottom: 0.75rem; }
      .text-block-content h3 { font-size: 1.5rem; margin-bottom: 0.5rem; }
      .text-block-content p {
        font-size: 1.125rem;
        margin-bottom: 1rem;
        color: var(--color-slate-300);
      }
      .text-block-content strong, .text-block-content b {
        color: var(--color-white);
        font-weight: 700;
      }
      .text-block-content ul, .text-block-content ol {
        list-style-position: outside;
        margin-left: 1.5rem;
        margin-bottom: 1rem;
        color: var(--color-slate-300);
      }
      .text-block-content li {
        margin-bottom: 0.25rem;
      }
      .text-block-content a {
        color: var(--color-indigo-400);
        text-decoration: underline;
        word-break: break-all;
        overflow-wrap: anywhere;
      }
      .text-block-content a:hover {
        color: var(--color-indigo-300);
      }
      .text-block-content ul { list-style-type: disc; }
      .text-block-content ol { list-style-type: decimal; }
    `}} />
  );
}
