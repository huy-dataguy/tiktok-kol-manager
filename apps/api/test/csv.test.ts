import { describe, expect, it } from 'vitest';
import { cell, columnIndex, parseCsv, parseCsvTable, toCsv } from '../src/common/csv';

describe('parseCsv', () => {
  it('handles BOM, CRLF and quoted fields', () => {
    const text = '\uFEFFhandle,name,notes\r\n@abc,"Nguyễn, A","dòng 1\n""quoted"""\r\n';
    const table = parseCsvTable(text);

    expect(table.header).toEqual(['handle', 'name', 'notes']);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0].cells).toEqual(['@abc', 'Nguyễn, A', 'dòng 1\n"quoted"']);
  });

  it('drops blank lines but keeps a row with an empty handle', () => {
    const rows = parseCsv('handle,niche\n@abc,beauty\n\n,makeup\n');
    expect(rows).toEqual([
      ['handle', 'niche'],
      ['@abc', 'beauty'],
      ['', 'makeup'],
    ]);
  });

  it('resolves header aliases and trims cells', () => {
    const table = parseCsvTable('Handle, TikTok_URL ,Niche\n @abc , https://tiktok.com/@abc , beauty \n');
    expect(columnIndex(table.header, ['handle', 'username'])).toBe(0);
    expect(columnIndex(table.header, ['tiktok_url', 'url'])).toBe(1);
    const row = table.rows[0].cells;
    expect(cell(row, 0)).toBe('@abc');
    expect(cell(row, 1)).toBe('https://tiktok.com/@abc');
    expect(cell(row, 99)).toBe('');
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and newlines', () => {
    const csv = toCsv(['a', 'b'], [['x,y', 'he said "hi"'], ['line\nbreak', null]]);
    expect(csv).toBe('a,b\n"x,y","he said ""hi"""\n"line\nbreak",\n');
  });
});
