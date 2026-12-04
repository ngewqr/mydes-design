// Light text formatting for project stories, built as DOM nodes (never as HTML):
// **bold**, *italic*, [link text](https://example.com) and line breaks.
const TOKEN = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g;

export function inline(text) {
  const frag = document.createDocumentFragment();
  String(text || '').split('\n').forEach((line, i) => {
    if (i) frag.append(document.createElement('br'));
    let last = 0;
    for (const m of line.matchAll(TOKEN)) {
      if (m.index > last) frag.append(line.slice(last, m.index));
      let el;
      if (m[1]) { el = document.createElement('strong'); el.textContent = m[1]; }
      else if (m[2]) { el = document.createElement('em'); el.textContent = m[2]; }
      else {
        el = document.createElement('a');
        el.textContent = m[3];
        el.href = m[4];
        if (!m[4].startsWith('mailto:')) { el.target = '_blank'; el.rel = 'noopener'; }
      }
      frag.append(el);
      last = m.index + m[0].length;
    }
    if (last < line.length) frag.append(line.slice(last));
  });
  return frag;
}
