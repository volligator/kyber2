import type { Settings } from './settings';
import { LOOKS, type LookName } from './world/looks';

interface MenuOptions {
  settings: Settings;
  /** Tries to start or resume the game. Resolves to false if the browser refuses the mouse. */
  onPlay(): Promise<boolean>;
  onChange(settings: Settings): void;
}

/** The start and pause menu. Its text is in index.html. */
export class Menu {
  private readonly root = find('#menu');
  private readonly main = find('#menu-main');
  private readonly settings = find('#menu-settings');
  private readonly problem = find('#play-problem');
  private readonly play = find<HTMLButtonElement>('#play');
  private readonly openSettings = find<HTMLButtonElement>('#open-settings');

  constructor({ settings, onPlay, onChange }: MenuOptions) {
    this.play.addEventListener('click', async () => {
      this.play.disabled = true;
      this.problem.hidden = true;
      this.problem.hidden = await onPlay();
      this.play.disabled = false;
    });

    this.openSettings.addEventListener('click', () => {
      this.showSettings(true);
      this.settings.querySelector<HTMLInputElement>('input:checked')?.focus();
    });
    find('#close-settings').addEventListener('click', () => this.closeSettings());
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && this.isOpen && !this.settings.hidden) this.closeSettings();
    });
    addLooks(find('#looks'));
    const chosen: Settings = { ...settings };
    for (const input of this.settings.querySelectorAll<HTMLInputElement>('input')) {
      const name = input.name as keyof Settings;
      const isSwitch = input.type === 'checkbox';
      input.checked = isSwitch ? chosen[name] === true : input.value === chosen[name];
      input.addEventListener('change', () => {
        Object.assign(chosen, { [name]: isSwitch ? input.checked : input.value });
        onChange({ ...chosen });
      });
    }

    this.play.textContent = 'Start';
    this.play.disabled = this.openSettings.disabled = false;
    this.play.focus();
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Opens the menu over a game that has started. */
  open(): void {
    this.play.textContent = 'Resume';
    this.root.hidden = false;
    this.showSettings(false);
    this.play.focus();
  }

  close(): void {
    this.root.hidden = true;
  }

  private closeSettings(): void {
    this.showSettings(false);
    this.openSettings.focus();
  }

  private showSettings(visible: boolean): void {
    this.settings.hidden = !visible;
    this.main.hidden = visible;
  }
}

/** One choice for each look, with a small picture of its sky, grass and ground. */
function addLooks(list: HTMLElement): void {
  for (const name of Object.keys(LOOKS) as LookName[]) {
    const { label, swatch } = LOOKS[name];
    const input = document.createElement('input');
    Object.assign(input, { type: 'radio', name: 'look', value: name });
    const picture = document.createElement('i');
    for (const [part, color] of Object.entries(swatch)) picture.style.setProperty(`--${part}`, color);
    const choice = document.createElement('label');
    choice.append(input, picture, label);
    list.append(choice);
  }
}

function find<T extends HTMLElement = HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}
