import type { PublicAgentRelayState } from '../types';

interface CapabilityPickerProps {
  capabilities: PublicAgentRelayState['capabilities'];
  kind: 'plugin' | 'skill' | 'mcp';
  onChange: (nextValue: string[]) => void;
  selected: string[];
  title: string;
}

export function CapabilityPicker({
  capabilities,
  kind,
  onChange,
  selected,
  title,
}: CapabilityPickerProps) {
  const items = capabilities.filter((capability) => capability.kind === kind);

  if (items.length === 0) {
    return (
      <div className="capability-empty">
        <span>{title}</span>
        <p>暂无可用 {title}，请联系 Workspace Owner / Admin 注册。</p>
      </div>
    );
  }

  return (
    <fieldset className="capability-picker">
      <legend>{title}</legend>
      <div className="capability-options">
        {items.map((capability) => {
          const checked = selected.includes(capability.id);
          return (
            <label key={capability.id} className="capability-option">
              <input
                checked={checked}
                onChange={(event) => {
                  if (event.target.checked) {
                    onChange([...selected, capability.id]);
                  } else {
                    onChange(selected.filter((id) => id !== capability.id));
                  }
                }}
                type="checkbox"
              />
              <span>{capability.name}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
