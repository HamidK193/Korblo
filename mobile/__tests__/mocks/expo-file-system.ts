// expo-file-system im Speicher für Jest (nur File und Paths, wie die App sie nutzt). Eingebunden in
// jest.setup.cjs; Tests erreichen den Zustand über
// jest.requireMock<typeof import('./mocks/expo-file-system')>('expo-file-system').mockFileSystem.
type Operation = 'read' | 'write' | 'move';
type Part = string | Directory | File;

const files = new Map<string, string>();
const failing = new Set<Operation>();

function check(operation: Operation, uri: string) {
  if (failing.has(operation)) throw new Error(`${operation} fehlgeschlagen: ${uri}`);
}

function join(parts: Part[]): string {
  return parts.map((part) => (typeof part === 'string' ? part : part.uri).replace(/\/+$/, '')).join('/');
}

export class Directory {
  readonly uri: string;
  constructor(...parts: Part[]) {
    this.uri = join(parts);
  }
}

export class File {
  uri: string;
  constructor(...parts: Part[]) {
    this.uri = join(parts);
  }

  get exists(): boolean {
    return files.has(this.uri);
  }

  async text(): Promise<string> {
    check('read', this.uri);
    const content = files.get(this.uri);
    if (content === undefined) throw new Error(`fehlt: ${this.uri}`);
    return content;
  }

  async write(content: string): Promise<void> {
    // Wie ein voller Speicher: angefangen, aber nicht fertig geschrieben.
    if (failing.has('write')) files.set(this.uri, content.slice(0, Math.floor(content.length / 2)));
    check('write', this.uri);
    files.set(this.uri, content);
  }

  async move(destination: File, options?: { overwrite?: boolean }): Promise<void> {
    check('move', this.uri);
    const content = files.get(this.uri);
    if (content === undefined) throw new Error(`fehlt: ${this.uri}`);
    if (files.has(destination.uri) && !options?.overwrite) throw new Error(`existiert: ${destination.uri}`);
    files.delete(this.uri);
    files.set(destination.uri, content);
    this.uri = destination.uri;
  }

  delete(): void {
    files.delete(this.uri);
  }
}

export const Paths = {
  get document() {
    return new Directory('file:///data/user/0/de.korblo.app/files');
  },
  get cache() {
    return new Directory('file:///data/user/0/de.korblo.app/cache');
  },
};

export const mockFileSystem = {
  files,
  fail(operation: Operation, enabled = true) {
    if (enabled) failing.add(operation);
    else failing.delete(operation);
  },
  reset() {
    files.clear();
    failing.clear();
  },
};
