import type { ReactNode } from 'react';

function parseInline(lineText: string) {
  const brParts = lineText.split('<br>');
  return brParts.map((subText, subIdx) => {
    const parts = subText.split('**');
    const inlineElements = parts.map((part, index) => {
      if (index % 2 === 1) {
        return (
          <strong key={index} className="font-bold text-[#102342]">
            {part}
          </strong>
        );
      }
      return part;
    });
    return (
      <span key={subIdx}>
        {inlineElements}
        {subIdx < brParts.length - 1 && <br />}
      </span>
    );
  });
}

export function parseMarkdown(text: string): ReactNode {
  if (!text) return '';
  const rawLines = text.replace(/\r/g, '').split('\n');

  // Pre-process to merge table rows that were wrapped/split across multiple lines
  const lines: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i].trim();
    if (line.startsWith('|') && !line.endsWith('|')) {
      while (i + 1 < rawLines.length) {
        i++;
        const nextLine = rawLines[i].trim();
        line += ' ' + nextLine;
        if (nextLine.endsWith('|')) {
          break;
        }
      }
    }
    lines.push(line);
  }

  const elements: ReactNode[] = [];
  let key = 0;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();

    if (line === '') {
      i++;
      continue;
    }

    // 1. Headings
    if (line.startsWith('###')) {
      elements.push(
        <h3 key={key++} className="font-['Playfair_Display'] font-semibold text-lg text-[#102342] mt-6 mb-2">
          {parseInline(line.replace(/^###\s*/, ''))}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith('##')) {
      elements.push(
        <h2 key={key++} className="font-['Playfair_Display'] font-semibold text-xl text-[#102342] mt-8 mb-3 border-b border-[#e6e5e0] pb-2">
          {parseInline(line.replace(/^##\s*/, ''))}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith('#')) {
      elements.push(
        <h1 key={key++} className="font-['Playfair_Display'] font-semibold text-2xl text-[#102342] mt-10 mb-4">
          {parseInline(line.replace(/^#\s*/, ''))}
        </h1>
      );
      i++;
      continue;
    }

    // 2. Table
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableHeaders: ReactNode[] = [];
      const tableRows: ReactNode[] = [];

      const headerCells = line
        .split('|')
        .map((c) => c.trim())
        .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
      tableHeaders.push(
        ...headerCells.map((cell, idx) => (
          <th
            key={idx}
            className="border border-[#e6e5e0] px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-center bg-[#08172f] text-white"
          >
            {parseInline(cell)}
          </th>
        ))
      );

      i++;

      if (i < lines.length && lines[i].trim().includes('---')) {
        i++;
      }

      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        const rowLine = lines[i].trim();
        const cells = rowLine
          .split('|')
          .map((c) => c.trim())
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
        tableRows.push(
          <tr key={key++} className="hover:bg-[#fbfaf8] transition-colors odd:bg-white even:bg-[#fbfaf8]/40">
            {cells.map((cell, idx) => (
              <td key={idx} className="border border-[#e6e5e0] px-6 py-4 text-center leading-relaxed">
                {parseInline(cell)}
              </td>
            ))}
          </tr>
        );
        i++;
      }

      elements.push(
        <div key={`table-${key++}`} className="overflow-x-auto my-6 rounded-none border border-[#e6e5e0] shadow-sm">
          <table className="min-w-full border-collapse">
            <thead className="bg-[#08172f] text-white">
              <tr>{tableHeaders}</tr>
            </thead>
            <tbody className="bg-white text-sm text-[#27334a]">{tableRows}</tbody>
          </table>
        </div>
      );
      continue;
    }

    // 3. Bullet list
    if (line.startsWith('-') || line.startsWith('*')) {
      const listItems: ReactNode[] = [];

      while (i < lines.length && (lines[i].trim().startsWith('-') || lines[i].trim().startsWith('*'))) {
        let itemText = lines[i].trim().replace(/^[-*]\s*/, '');
        i++;

        while (i < lines.length) {
          const nextLine = lines[i].trim();
          if (
            nextLine === '' ||
            nextLine.startsWith('#') ||
            nextLine.startsWith('-') ||
            nextLine.startsWith('*') ||
            nextLine.startsWith('|') ||
            /^\d+\.\s*/.test(nextLine)
          ) {
            break;
          }
          itemText += ' ' + nextLine;
          i++;
        }

        listItems.push(
          <li key={key++} className="text-sm text-[#27334a] leading-relaxed">
            {parseInline(itemText)}
          </li>
        );
      }

      elements.push(
        <ul key={`list-${key++}`} className="list-disc pl-5 my-4 space-y-2 text-[#27334a]">
          {listItems}
        </ul>
      );
      continue;
    }

    // 4. Numbered list item
    if (/^\d+\.\s*/.test(line)) {
      const numMatch = line.match(/^\d+\./)?.[0];
      let itemText = line.replace(/^\d+\.\s*/, '');
      i++;

      while (i < lines.length) {
        const nextLine = lines[i].trim();
        if (
          nextLine === '' ||
          nextLine.startsWith('#') ||
          nextLine.startsWith('-') ||
          nextLine.startsWith('*') ||
          nextLine.startsWith('|') ||
          /^\d+\.\s*/.test(nextLine)
        ) {
          break;
        }
        itemText += ' ' + nextLine;
        i++;
      }

      elements.push(
        <div key={key++} className="pl-4 my-2 text-sm text-[#27334a] leading-relaxed flex gap-2">
          <span className="font-bold text-[#eb5526]">{numMatch}</span>
          <span>{parseInline(itemText)}</span>
        </div>
      );
      continue;
    }

    // 5. Standard paragraph
    let paragraphText = line;
    i++;
    while (i < lines.length) {
      const nextLine = lines[i].trim();
      if (
        nextLine === '' ||
        nextLine.startsWith('#') ||
        nextLine.startsWith('-') ||
        nextLine.startsWith('*') ||
        nextLine.startsWith('|') ||
        /^\d+\.\s*/.test(nextLine)
      ) {
        break;
      }
      paragraphText += ' ' + nextLine;
      i++;
    }

    elements.push(
      <p key={key++} className="text-sm text-[#27334a] leading-[1.7] mb-4">
        {parseInline(paragraphText)}
      </p>
    );
  }

  return elements;
}
