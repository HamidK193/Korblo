// Der React Compiler (app.json „reactCompiler“) merkt sich Ergebnisse und verhindert unnötiges Neuzeichnen,
// z. B. beim Tabwechsel. Er überspringt aber ganze Dateien still, etwa bei try/finally oder einem
// `eslint-disable react-hooks`. Dieser Test lässt ihn wie babel-preset-expo über alle Dateien in src/
// laufen und schlägt fehl, sobald eine Datei übersprungen wird oder einen Fehler meldet.
import { transformSync } from '@babel/core';
import fs from 'fs';
import path from 'path';

// Dateien anderer Pakete, die heute noch übersprungen werden (try/finally, Logik in try, eslint-disable).
// Nach dem Zusammenführen leeren.
const KNOWN_SKIPS = new Set([
  'src/app/einstellungen/standort.tsx',
  'src/app/familie/[id].tsx',
  'src/app/familie/beitreten.tsx',
  'src/app/familie/neu.tsx',
  'src/app/kassenbon.tsx',
  'src/app/konto.tsx',
  'src/app/korrektur/[id].tsx',
  'src/app/preis-melden/[id].tsx',
  'src/app/preisalarm/[id].tsx',
  'src/app/scanner.tsx',
  'src/components/location-setup.tsx',
  'src/components/login-panel.tsx',
  'src/lib/use-catalog-search.ts',
]);

type CompilerEvent = { kind: string; fnName?: string | null; memoSlots?: number; detail?: { reason?: string; options?: { reason?: string } } };

const root = path.join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [full] : [];
  });
}

function compile(file: string): { code: string; events: CompilerEvent[] } {
  const events: CompilerEvent[] = [];
  const result = transformSync(fs.readFileSync(file, 'utf8'), {
    filename: file,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    // Wie babel-preset-expo im Release-Build (target 19, panicThreshold NONE).
    plugins: [[require.resolve('babel-plugin-react-compiler'), {
      target: '19',
      panicThreshold: 'none',
      logger: { logEvent: (_file: string, event: CompilerEvent) => events.push(event) },
    }]],
  });
  return { code: result?.code ?? '', events };
}

const files = sourceFiles(path.join(root, 'src')).map((file) => path.relative(root, file).split(path.sep).join('/')).sort();
const results = new Map(files.map((file) => [file, compile(path.join(root, file))]));

function problems(events: CompilerEvent[]): string[] {
  return events
    .filter((event) => event.kind === 'CompileError' || event.kind === 'CompileSkip' || event.kind === 'PipelineError')
    .map((event) => `${event.kind}${event.fnName ? ` ${event.fnName}` : ''}: ${event.detail?.reason ?? event.detail?.options?.reason ?? ''}`);
}

test('no file outside KNOWN_SKIPS is skipped by the React Compiler', () => {
  const failing = files.flatMap((file) => {
    if (KNOWN_SKIPS.has(file)) return [];
    const found = problems(results.get(file)!.events);
    return found.length ? [`${file}: ${found.join('; ')}`] : [];
  });
  expect(failing).toEqual([]);
});

test('KNOWN_SKIPS lists only existing files of other packages, never the core state', () => {
  for (const file of KNOWN_SKIPS) expect(files).toContain(file);
  expect(KNOWN_SKIPS.has('src/state/app-state.tsx')).toBe(false);
  expect(KNOWN_SKIPS.has('src/state/family-state.tsx')).toBe(false);
});

test.each([
  ['src/state/app-state.tsx', 'AppStateProvider'],
  ['src/state/family-state.tsx', 'FamilyProvider'],
])('%s: %s is compiled with memo blocks', (file, component) => {
  const { code, events } = results.get(file)!;
  expect(code).toContain('_c(');
  const success = events.find((event) => event.kind === 'CompileSuccess' && event.fnName === component);
  expect(success?.memoSlots).toBeGreaterThan(0);
});
