import { coreMessages } from "./core";
import { shopMessages } from "./shop";
import { basketMessages } from "./basket";
import { groupsMessages } from "./groups";
import { plusMessages } from "./plus";
import { alertMessages } from "./alert";
import { receiptMessages } from "./receipt";
import { detailMessages } from "./details";
import { LANGUAGES, type Language } from "./preferences";

export const messages = {
  ...coreMessages,
  ...shopMessages,
  ...basketMessages,
  ...groupsMessages,
  ...plusMessages,
  ...alertMessages,
  ...receiptMessages,
  ...detailMessages
};
export type MessageKey = keyof typeof messages;
type Values = Readonly<Record<string, string | number>>;

export type Translate = (key: MessageKey, values?: Values) => string;

export function translator(language: Language): Translate {
  const index = LANGUAGES.indexOf(language);
  return (key, values) => messages[key][index].replace(/\{(\w+)\}/g, (token, name: string) => String(values?.[name] ?? token));
}

export function numberMessage(t: Translate, one: MessageKey, other: MessageKey, count: number) {
  return t(count === 1 ? one : other, { count: count.toLocaleString("de-DE") });
}

const byGermanText = new Map<string, MessageKey>(Object.entries(messages).map(([key, text]) => [text[0], key as MessageKey]));

// Für vorhandene, von der App formulierte Status- und Fehlermeldungen aus älteren Diensten.
export function localizeMessage(t: Translate, text: string) {
  const key = byGermanText.get(text);
  return key ? t(key) : text;
}
