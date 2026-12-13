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
