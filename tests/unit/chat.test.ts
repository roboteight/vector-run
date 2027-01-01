import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chat, chatOff, initChat, lines, readFor } from '../../src/ui/chat';

const line = () => document.querySelector<HTMLElement>('#h-chat-line')!,
  items = () => [...document.querySelectorAll('#h-chat-list li')].map((l) => l.textContent);

describe('messages on a phone', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    chatOff();
    return () => vi.useRealTimers();
  });
  it('breaks a long call between words, and loses none of them', () => {
    const t = 'Guard Vector One, take out its arms before it can signal the satellite.',
      l = lines(t, 24);
    expect(l.every((x) => x.length <= 24)).toBe(true);
    expect(l.join(' ')).toBe(t);
  });
  it('keeps a short sentence whole', () => expect(lines('The Kraken is dead ahead! Guard Vector One, take out its arms.', 34)).toEqual(['The Kraken is dead ahead!', 'Guard Vector One, take out its', 'arms.']));
  it('shows one line at a time, however fast they come', () => {
    for (const t of ['one', 'two', 'three']) chat('', t, '#fff');
    expect(line().textContent).toBe('one');
    vi.advanceTimersByTime(readFor('one') - 1);
    expect(line().textContent).toBe('one');
    vi.advanceTimersByTime(1);
    expect(line().textContent).toBe('two');
    vi.advanceTimersByTime(readFor('two'));
    expect(line().textContent).toBe('three');
    vi.advanceTimersByTime(readFor('three'));
    expect(line().hidden).toBe(true);
  });
  it('a warning takes the line at once', () => {
    chat('', 'Extra: finish with 3 shields', '#fff');
    chat('Copilot', 'Roll!', '#fff', true);
    expect(line().textContent).toBe('Copilot: Roll!');
  });
  it('the button brings back the last five, newest at the bottom, and shuts again', () => {
    initChat();
    for (const t of ['a', 'b', 'c', 'd', 'e', 'f']) chat('Base', t, '#fff');
    const b = document.querySelector<HTMLElement>('#h-chat')!;
    b.click();
    expect(items()).toEqual(['b', 'c', 'd', 'e', 'f'].map((t) => `Base: ${t}`));
    expect(b.getAttribute('aria-expanded')).toBe('true');
    chat('Base', 'g', '#fff');
    expect(items().at(-1)).toBe('Base: g');
    b.click();
    expect(document.querySelector<HTMLElement>('#h-chat-list')!.hidden).toBe(true);
  });
  it('a new run starts with none', () => {
    chat('', 'old', '#fff');
    chatOff();
    expect([line().hidden, items()]).toEqual([true, []]);
  });
});
