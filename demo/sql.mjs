// The SQL on the page is read from the Kotlin code of both engines, so it can never differ from what really runs.
import { readFileSync } from 'node:fs';

const code = new URL('../app/src/main/kotlin/io/github/algibran18/warkrs/enrollment/', import.meta.url);
const read = (file) => readFileSync(new URL(file, code), 'utf8').replaceAll('\r', '');
const WIDTH = 42; // Fits on a phone of 390 pixels.

/** The first statement after a piece of code. A missing piece stops the build. */
export function statement(source, start, schema) {
  const from = source.indexOf(start);
  const match = from < 0 ? null : source.slice(from).match(/"""([\s\S]*?)"""|"((?:SELECT|INSERT|UPDATE) [^"]*)"/);
  if (!match) throw new Error(`The code has no SQL after "${start}"`);
  const lines = (match[1] ?? match[2]).split('\n').filter((line) => line.trim());
  const indent = Math.min(...lines.map((line) => line.search(/\S/)));
  return lines.map((line) => line.slice(indent).trimEnd()).join('\n').replaceAll('$schema', schema);
}

/** Breaks long lines. Nothing but spaces and line breaks changes. */
export function fit(sql) {
  const lines = [];
  for (const line of sql.replace(/\s+(FROM|WHERE|AND|VALUES|RETURNING|SET|LIMIT)\b/g, '\n$1').split('\n')) {
    const indent = line.startsWith('AND') ? '  ' : '';
    let now = indent;
    for (const word of line.trim().split(' ')) {
      if (now.trim() && now.length + 1 + word.length > WIDTH) {
        lines.push(now);
        now = `${indent}  `;
      }
      now += (now.trim() ? ' ' : '') + word;
    }
    lines.push(now);
  }
  return `${lines.join('\n')};`;
}

const html = (sql) => fit(sql)
  .replaceAll('<', '&lt;')
  .replace(/AND enrolled_count &lt; capacity|FOR UPDATE/, '<em>$&</em>');

/** The deciding statements of each engine. */
export function statements() {
  const [naive, safe, queries, answers] = ['NaiveEngine.kt', 'SafeEngine.kt', 'EnrollmentQueries.kt', 'Answers.kt'].map(read);
  return Object.fromEntries(Object.entries({
    count: statement(naive, 'private fun enrolledStudents(', 'naive'),
    look: statement(queries, 'fun hasCourse(', 'naive'),
    insert: statement(queries, 'fun insert(', 'naive'),
    take: statement(safe, 'private fun takeSeat(', 'safe'),
    lock: statement(safe, 'private fun lockStudent(', 'safe'),
    find: statement(answers, 'fun find(', 'safe'),
  }).map(([name, sql]) => [name, html(sql)]));
}
