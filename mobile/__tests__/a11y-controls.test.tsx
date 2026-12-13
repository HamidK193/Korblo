import './red/native-mocks';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { PrimaryButton, RadiusPicker, ToggleRow } from '@/components/settings';

test('A20: a toggle row is one labelled switch with its state, tapping the row toggles', async () => {
  const onValueChange = jest.fn();
  await render(<ToggleRow label="Nur Bio" subtitle="Laut Produktdaten" value={false} onValueChange={onValueChange} />);
  const toggle = screen.getByRole('switch', { name: 'Nur Bio' });
  expect(toggle).not.toBeChecked();
  await fireEvent.press(toggle);
  expect(onValueChange).toHaveBeenCalledWith(true);
});

test('A20: the switch has a white knob on both states, the whole row toggles (on → off)', async () => {
  const onValueChange = jest.fn();
  const { root } = await render(<ToggleRow label="Rewe" subtitle="11 Filialen · nächste 0,3 km" value onValueChange={onValueChange} />);
  const knobs = root!.queryAll((node) => node.props.thumbTintColor === '#FFFFFF' || node.props.thumbColor === '#FFFFFF');
  expect(knobs.length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByText('11 Filialen · nächste 0,3 km'));
  expect(onValueChange).toHaveBeenCalledWith(false);
});

test('A18/A20: the radius picker is a radio group with the chosen radius checked', async () => {
  const onChange = jest.fn();
  await render(<RadiusPicker value={5} onChange={onChange} />);
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(screen.getByRole('radio', { name: '5 Kilometer' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: '25 Kilometer' }));
  expect(onChange).toHaveBeenCalledWith(25);
});

test('A12: a disabled primary button reports its state and does not fire', async () => {
  const onPress = jest.fn();
  await render(<PrimaryButton label="Märkte suchen" disabled onPress={onPress} />);
  const button = screen.getByRole('button', { name: 'Märkte suchen' });
  expect(button).toBeDisabled();
  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
});

// Quelltext-Prüfungen über alle Bildschirme in src/ (jsx-Tags samt verschachtelter {…}-Ausdrücke).
function sourceTags(names: string[]): { file: string; tag: string }[] {
  const fs = jest.requireActual<typeof import('fs')>('fs');
  const path = jest.requireActual<typeof import('path')>('path');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return files(full);
      return entry.name.endsWith('.tsx') ? [full] : [];
    });
  const opening = new RegExp(`<(?:${names.join('|')})\\b`, 'g');
  return files(path.join(__dirname, '..', 'src')).flatMap((file) => {
    const source = fs.readFileSync(file, 'utf8');
    return [...source.matchAll(opening)].map((match) => {
      let depth = 0;
      let end = match.index;
      while (end < source.length) {
        const char = source[end];
        if (char === '{') depth += 1;
        else if (char === '}') depth -= 1;
        else if (char === '>' && depth === 0) break;
        end += 1;
      }
      return { file: path.relative(path.join(__dirname, '..'), file), tag: source.slice(match.index, end + 1) };
    });
  });
}

// Colors.warning (#B7791F) erreicht auf Creme nur etwa 3,4 : 1 und ist für Symbole gedacht; Text nutzt
// Colors.warningText (#8A4B00, wie receipt-review).
test('A11y: warning text uses the dark warning text colour, not the icon colour', () => {
  const offenders = sourceTags(['AppText', 'DisplayText', 'Text'])
    .filter(({ tag }) => /Colors\.warning\b(?!Text)/.test(tag))
    .map(({ file, tag }) => `${file}: ${tag}`);
  expect(offenders).toEqual([]);
});

// Ein Platzhalter ist kein Name: TalkBack liest ihn nicht immer vor, und er verschwindet beim Tippen.
test('A11y: every text field has its own accessibility label', () => {
  const offenders = sourceTags(['AppTextInput', 'TextInput'])
    .filter(({ file }) => !file.endsWith('components/ui.tsx'))
    .filter(({ tag }) => !/accessibilityLabel=/.test(tag))
    .map(({ file, tag }) => `${file}: ${tag.slice(0, 80)}`);
  expect(offenders).toEqual([]);
});

// Jede tippbare Fläche sagt TalkBack, was sie ist (Knopf, Auswahl, Kästchen …). Ausnahme: die Startanimation,
// die als Ganzes ein beschriftetes Bild ist.
test('A11y: every Pressable announces a role', () => {
  const offenders = sourceTags(['Pressable'])
    .filter(({ file }) => !file.endsWith('components/brand-intro.tsx'))
    .filter(({ tag }) => !/accessibilityRole=|role=|\{\.\.\./.test(tag))
    .map(({ file, tag }) => `${file}: ${tag.slice(0, 80)}`);
  expect(offenders).toEqual([]);
});
