import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '@/db';
import { createLocalSetting } from './useLocalSetting';
import * as usage from './reportUsage';

let keySeq = 0;
const freshKey = () => `test.setting.${++keySeq}`;

beforeEach(async () => {
  await db.settings.clear();
});

describe('createLocalSetting', () => {
  it('starts at the default and unhydrated, before Dexie is read', () => {
    const useSetting = createLocalSetting({ key: freshKey(), defaultValue: 'compact' });
    expect(useSetting.getState().value).toBe('compact');
    expect(useSetting.getState().hydrated).toBe(false);
  });

  it('flips hydrated false -> true and reads the stored value back', async () => {
    const key = freshKey();
    await db.settings.put({ key, value: 'roomy' });
    const useSetting = createLocalSetting({ key, defaultValue: 'compact' });

    expect(useSetting.getState().hydrated).toBe(false);
    await useSetting.getState().hydrate();
    expect(useSetting.getState().hydrated).toBe(true);
    expect(useSetting.getState().value).toBe('roomy');
  });

  it('hydrates to the default when nothing is stored', async () => {
    const useSetting = createLocalSetting({ key: freshKey(), defaultValue: 1 });
    await useSetting.getState().hydrate();
    expect(useSetting.getState().value).toBe(1);
    expect(useSetting.getState().hydrated).toBe(true);
  });

  it('falls back to the default when the stored value is the wrong type', async () => {
    const key = freshKey();
    await db.settings.put({ key, value: { corrupt: true } });
    const useSetting = createLocalSetting({ key, defaultValue: 1 });
    await useSetting.getState().hydrate();
    expect(useSetting.getState().value).toBe(1);
  });

  it('falls back to the default when parse rejects the stored value', async () => {
    const key = freshKey();
    await db.settings.put({ key, value: 9 });
    const useSetting = createLocalSetting({
      key,
      defaultValue: 1,
      parse: (raw) => (raw === 1 || raw === 2 ? raw : null),
    });
    await useSetting.getState().hydrate();
    expect(useSetting.getState().value).toBe(1);
  });

  it('lets parse coerce a structured value the shallow guard would reject', async () => {
    const key = freshKey();
    await db.settings.put({ key, value: ['a', 'b'] });
    const useSetting = createLocalSetting<string[]>({
      key,
      defaultValue: [],
      parse: (raw) => (Array.isArray(raw) ? (raw as string[]) : null),
    });
    await useSetting.getState().hydrate();
    expect(useSetting.getState().value).toEqual(['a', 'b']);
  });

  it('setValue persists to Dexie and updates state', async () => {
    const key = freshKey();
    const useSetting = createLocalSetting({ key, defaultValue: 1 });
    await useSetting.getState().setValue(2);
    expect(useSetting.getState().value).toBe(2);
    expect(useSetting.getState().hydrated).toBe(true);
    expect((await db.settings.get(key))?.value).toBe(2);
  });

  it('shows the new value before the write settles, so a control is not gated on Dexie', async () => {
    const key = freshKey();
    const useSetting = createLocalSetting({ key, defaultValue: 1 });
    const seen: number[] = [];
    const unsubscribe = useSetting.subscribe((state) => seen.push(state.value));

    const persisted = useSetting.getState().setValue(2);
    expect(seen).toEqual([2]);
    expect(useSetting.getState().value).toBe(2);
    expect(useSetting.getState().hydrated).toBe(true);

    await persisted;
    unsubscribe();
    expect((await db.settings.get(key))?.value).toBe(2);
  });

  it('fires onApply on hydrate and on set, with the resolved value', async () => {
    const key = freshKey();
    await db.settings.put({ key, value: 1.25 });
    const onApply = vi.fn();
    const useSetting = createLocalSetting({ key, defaultValue: 1, onApply });

    await useSetting.getState().hydrate();
    expect(onApply).toHaveBeenLastCalledWith(1.25);

    await useSetting.getState().setValue(1.5);
    expect(onApply).toHaveBeenLastCalledWith(1.5);
    expect(onApply).toHaveBeenCalledTimes(2);
  });

  it('fires onApply with the default when hydration finds nothing usable', async () => {
    const onApply = vi.fn();
    const useSetting = createLocalSetting({ key: freshKey(), defaultValue: 1, onApply });
    await useSetting.getState().hydrate();
    expect(onApply).toHaveBeenCalledWith(1);
  });

  it('does not memoize by key, so a second call cannot inherit foreign options', async () => {
    const key = freshKey();
    const a = createLocalSetting({ key, defaultValue: 1 });
    const b = createLocalSetting({ key, defaultValue: 1 });
    expect(b).not.toBe(a);
  });

  it('ignores a hydrate that resolves after a set, rather than reverting it', async () => {
    const key = freshKey();
    const useSetting = createLocalSetting({ key, defaultValue: 1 });
    await db.settings.put({ key, value: 99 });

    const hydrating = useSetting.getState().hydrate();
    await useSetting.getState().setValue(7);
    await hydrating;

    expect(useSetting.getState().value).toBe(7);
  });

  it('still resolves hydrated when Dexie throws', async () => {
    const key = freshKey();
    const useSetting = createLocalSetting({ key, defaultValue: 5 });
    const get = vi.spyOn(db.settings, 'get').mockRejectedValue(new Error('quota'));

    await useSetting.getState().hydrate();

    expect(useSetting.getState().hydrated).toBe(true);
    expect(useSetting.getState().value).toBe(5);
    get.mockRestore();
  });

  it('reports setting_changed on a write by default', async () => {
    const key = freshKey();
    const report = vi.spyOn(usage, 'reportUsage').mockImplementation(() => undefined);
    await createLocalSetting({ key, defaultValue: false }).getState().setValue(true);
    expect(report).toHaveBeenCalledWith('setting_changed', { setting: key, enabled: true });
    report.mockRestore();
  });

  it('stays silent on a write when the setting is internal state, not a user choice', async () => {
    const report = vi.spyOn(usage, 'reportUsage').mockImplementation(() => undefined);
    const useSetting = createLocalSetting({ key: freshKey(), defaultValue: 1, internal: true });
    await useSetting.getState().setValue(2);
    expect(report).not.toHaveBeenCalled();
    report.mockRestore();
  });

  it('rejects a sync.-prefixed key, which belongs to setSyncedSetting', () => {
    expect(() => createLocalSetting({ key: 'sync.density', defaultValue: 1 })).toThrow(/sync\./);
    expect(() => createLocalSetting({ key: 'sync.__settingsMeta', defaultValue: 1 })).toThrow(
      /sync\./
    );
  });
});
