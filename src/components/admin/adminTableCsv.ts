/** CSV and contact helpers for admin tables. */

import type { Key } from 'react';

export interface CsvColumn<T> {
  title: string;
  value: (row: T) => unknown;
}

export function readPath(row: unknown, path: Key | readonly Key[] | undefined): unknown {
  if (path === undefined || path === null || row === null || typeof row !== 'object') return undefined;
  const parts = Array.isArray(path) ? path : [path];
  let current: unknown = row;
  for (const part of parts) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[String(part)];
  }
  return current;
}

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (Array.isArray(value)) return value.map(csvCell).filter(Boolean).join('; ');
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const label = record.name ?? record.label ?? record.title ?? record.code;
    return label === undefined ? '' : csvCell(label);
  }
  return String(value);
}

function escape(text: string) {
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const lines = [columns.map((column) => escape(column.title)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escape(csvCell(column.value(row)))).join(','));
  }
  // The byte order mark makes Excel read the file as UTF-8, so Cyrillic shows correctly.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface Contact {
  phone?: string | null;
  email?: string | null;
}

/** Phone and email found on a row: top-level fields, or one level down (e.g. shippingAddress.phone). */
export function findContact(row: unknown): Contact {
  const found: Contact = {};
  const scan = (value: unknown, depth: number) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
      if (typeof field === 'string' && field.trim()) {
        if (!found.email && /e-?mail/i.test(key) && field.includes('@')) found.email = field.trim();
        else if (!found.phone && /phone|viber|mobile/i.test(key) && /\d{5,}/.test(field.replace(/\D/g, ''))) found.phone = field.trim();
      } else if (depth > 0 && field && typeof field === 'object') {
        scan(field, depth - 1);
      }
    }
  };
  scan(row, 1);
  return found;
}

export function uniqueNonEmpty(values: (string | null | undefined)[]) {
  return [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
}
