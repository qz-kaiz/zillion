// Reading and writing the question sheet as CSV files, locally or from Google Sheets.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv } from './build-hand-rated';
import { ANSWER_COLUMNS, QUESTION_COLUMNS, type AnswerRow, type QuestionRow } from './sheet';

export const SHEET_DIR = 'scripts/questions/sheet-data';
export const QUESTIONS_CSV = `${SHEET_DIR}/questions.csv`;
export const ANSWERS_CSV = `${SHEET_DIR}/answers.csv`;
/** Where the Google Sheet lives: { "spreadsheetId": "...", "questionsGid": "...", "answersGid": "..." }. */
export const GOOGLE_JSON = `${SHEET_DIR}/google.json`;

const cell = (v: string) => (/[",\n\r]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(columns: readonly string[], rows: Record<string, string | undefined>[]): string {
  return [columns.map(cell).join(','), ...rows.map((r) => columns.map((c) => cell(r[c] ?? '')).join(','))].join('\n') + '\n';
}

/** Rows keyed by header. Extra columns are kept; missing ones read as ''. */
export function fromCsv<T extends string>(text: string): Partial<Record<T, string>>[] {
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ''));
  if (!header) return [];
  const names = header.map((h) => h.trim());
  return rows.map((row) => Object.fromEntries(names.map((n, i) => [n, row[i] ?? ''])) as Partial<Record<T, string>>);
}

export function readSheetFiles(dir = SHEET_DIR) {
  return {
    questions: fromCsv<(typeof QUESTION_COLUMNS)[number]>(readFileSync(`${dir}/questions.csv`, 'utf8')) as Partial<QuestionRow>[],
    answers: fromCsv<(typeof ANSWER_COLUMNS)[number]>(readFileSync(`${dir}/answers.csv`, 'utf8')) as Partial<AnswerRow>[],
  };
}

export function writeSheetFiles(questions: Partial<QuestionRow>[], answers: Partial<AnswerRow>[], dir = SHEET_DIR) {
  writeFileSync(`${dir}/questions.csv`, toCsv(QUESTION_COLUMNS, questions));
  writeFileSync(`${dir}/answers.csv`, toCsv(ANSWER_COLUMNS, answers));
}

/**
 * Downloads both tabs as CSV. Works when the sheet is shared as "Anyone with
 * the link can view"; otherwise Google answers with a sign-in page.
 */
export async function fetchGoogleSheet(cfg: { spreadsheetId: string; questionsGid: string; answersGid: string }) {
  const get = async (gid: string) => {
    const url = `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/export?format=csv&gid=${gid}`;
    const res = await fetch(url, { redirect: 'follow' });
    const text = await res.text();
    if (!res.ok || /^\s*<!DOCTYPE html/i.test(text)) {
      throw new Error(`Could not download tab ${gid} (HTTP ${res.status}). Is the sheet shared as "Anyone with the link can view"?`);
    }
    return text;
  };
  const [q, a] = await Promise.all([get(cfg.questionsGid), get(cfg.answersGid)]);
  return {
    questions: fromCsv(q) as Partial<QuestionRow>[],
    answers: fromCsv(a) as Partial<AnswerRow>[],
  };
}
