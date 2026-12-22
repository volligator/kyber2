import type { GraphicsPreset } from './engine/graphics';

interface MenuOptions {
  preset: GraphicsPreset;
  /** Tries to start or resume the game. Resolves to false if the browser refuses the mouse. */
  onPlay(): Promise<boolean>;
  onPreset(preset: GraphicsPreset): void;
}

/** The start and pause menu. Its text is in index.html. */
export class Menu {
  private readonly root = find('#menu');
  private readonly main = find('#menu-main');
  private readonly settings = find('#menu-settings');
  private readonly problem = find('#play-problem');
  private readonly play = find<HTMLButtonElement>('#play');
  private readonly openSettings = find<HTMLButtonElement>('#open-settings');

  constructor({ preset, onPlay, onPreset }: MenuOptions) {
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
    for (const input of this.settings.querySelectorAll<HTMLInputElement>('input[name=graphics]')) {
      input.checked = input.value === preset;
      input.addEventListener('change', () => onPreset(input.value as GraphicsPreset));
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

function find<T extends HTMLElement = HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}
