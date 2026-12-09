/**
 * ui/ barrel — the GWEN/TWL-style widget toolkit.
 *
 * WHY: This is the single import surface for every UI control so scenes/editors don't
 * deep-import individual files. Previously Checkbox/Dropdown/TextInput existed but were
 * not exported here (callers deep-imported); the new rich controls (Slider, ProgressBar,
 * RadioButton/RadioGroup, ListBox) round out the toolkit to cover the continuous-range,
 * meter, exclusive-choice, and scrollable-list affordances editors need.
 */

// ---- core controls ----
export { Button, type ButtonEvents, type ButtonStyle } from './Button';
export { Panel, type PanelStyle } from './Panel';
export { Label, type LabelStyle } from './Label';
export { Checkbox, type CheckboxEvents, type CheckboxStyle } from './Checkbox';
export {
  Dropdown,
  type DropdownEvents,
  type DropdownOption,
  type DropdownStyle,
} from './Dropdown';
export { TextInput, type TextInputStyle } from './TextInput';
export { Tooltip } from './Tooltip';

// ---- rich controls (GWEN/TWL parity) ----
export { Slider, type SliderEvents, type SliderStyle } from './Slider';
export { ProgressBar, type ProgressBarStyle } from './ProgressBar';
export {
  RadioButton,
  RadioGroup,
  type RadioEvents,
  type RadioButtonStyle,
  type RadioGroupEvents,
} from './RadioButton';
export { ListBox, type ListBoxEvents, type ListBoxStyle } from './ListBox';

// ---- specialized / composite widgets ----
export { ComboCounter } from './ComboCounter';
export { MenuGamepadNavigator, type MenuItem } from './MenuGamepadNavigator';
export { ToastManager } from './ToastManager';
export { TouchControls } from './TouchControls';
export { AchievementPopup } from './AchievementPopup';
export { OnlineNotificationManager } from './OnlineNotificationManager';
export { SafeHTML } from './SafeHTML';
