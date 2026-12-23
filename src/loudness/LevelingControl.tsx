import { ActionMenu } from '../components/ActionMenu';
import { player } from '../player/controller';
import { LOUDNESS_MODES } from './gain';
import { useLoudnessStore } from './leveler';

export function LevelingControl() {
  const mode = useLoudnessStore((state) => state.mode);
  return (
    <ActionMenu
      label="Loudness leveling"
      title={`Loudness leveling: ${LOUDNESS_MODES.find(({ id }) => id === mode)?.label}`}
      icon="leveling"
      items={LOUDNESS_MODES.map(({ id, label, description }) => ({
        label,
        description,
        checked: id === mode,
        onSelect: () => player.setLoudnessMode(id),
      }))}
    />
  );
}
