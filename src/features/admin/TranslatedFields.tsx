import type { ReactNode } from 'react';
import { Form, Tabs, Tag } from 'antd';
import { SUPPORTED_LANGUAGES } from '@/i18n';

/** Admin-written shop text per language: { mk: { title: ... }, shq: {...}, en: {...} }. */
export type Translations = Partial<Record<'mk' | 'shq' | 'en', Record<string, string | null | undefined>>>;

export type TranslatedField = {
  name: string;
  label: string;
  /** The input to show (e.g. <Input />, <Input.TextArea rows={4} />). */
  input: ReactNode;
  extra?: ReactNode;
  /** Must be filled in at least one language. */
  required?: boolean;
};

/** Order the shop falls back in when a language is empty. */
const FALLBACK: Array<'en' | 'mk' | 'shq'> = ['en', 'mk', 'shq'];

/** The text for the shop's plain field: English, else the first language that has it. */
export function fallbackText(translations: Translations | null | undefined, field: string): string | null {
  for (const code of FALLBACK) {
    const value = translations?.[code]?.[field]?.trim();
    if (value) return value;
  }
  return null;
}

/**
 * Form value for the language tabs. Texts written before translations existed
 * (plain fields only) open in the English tab.
 */
export function translationsFormValue(saved: Translations | null | undefined, plain: Record<string, string | null | undefined>): Translations {
  if (saved && Object.keys(saved).length) return saved;
  const en = Object.fromEntries(Object.entries(plain).filter(([, value]) => value));
  return Object.keys(en).length ? { en } : {};
}

/**
 * MK / SQ / EN tabs over the same fields. The form keeps them under
 * `translations.<code>.<field>`; an empty language shows the English text in the shop.
 */
export default function TranslatedFields({ fields, name = 'translations' }: { fields: TranslatedField[]; name?: string }) {
  const form = Form.useFormInstance();
  const translations = Form.useWatch(name, form) as Translations | undefined;

  return <Form.Item
    label="Text in each language"
    extra="An empty language shows the English text (or the first language you wrote)."
    style={{ marginBottom: 16 }}
  >
    <Tabs
      size="small"
      items={SUPPORTED_LANGUAGES.map(({ code, name: languageName }) => {
        const filled = fields.some((field) => translations?.[code]?.[field.name]?.trim());
        return {
          key: code,
          forceRender: true,
          label: <span>{languageName} {filled ? <Tag color="green" style={{ marginInlineStart: 4 }}>✓</Tag> : <Tag style={{ marginInlineStart: 4 }}>empty</Tag>}</span>,
          children: fields.map((field) => <Form.Item
            key={field.name}
            name={[name, code, field.name]}
            label={field.label}
            extra={field.extra}
            dependencies={field.required ? SUPPORTED_LANGUAGES.map((language) => [name, language.code, field.name]) : undefined}
            rules={field.required ? [{
              validator: () => fallbackText(form.getFieldValue(name), field.name)
                ? Promise.resolve()
                : Promise.reject(new Error(`Write the ${field.label.toLowerCase()} in at least one language.`)),
            }] : undefined}
          >
            {field.input}
          </Form.Item>),
        };
      })}
    />
  </Form.Item>;
}
