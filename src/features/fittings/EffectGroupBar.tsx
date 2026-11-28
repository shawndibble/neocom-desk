import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  MenuItem,
  Modal,
  RowActionsMenu,
  RowMoreActions,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TextInput,
  Toast,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { useOpenAfterMenu } from '@/components/ui/useOpenAfterMenu';
import type { SeenBurst } from '@/engine/fittings/commandBursts';
import {
  MAX_EFFECT_GROUP_NAME,
  matchesEffectGroup,
  type EffectGroup,
  type EffectGroupFitting,
} from '@/engine/fittings/effectGroups';
import { useHydratedStore } from '@/lib/useHydratedStore';
import {
  removeEffectGroup,
  restoreEffectGroup,
  upsertEffectGroup,
  useEffectGroups,
} from './effectGroupsSetting';
import { STAT_DETAIL } from './statKit';
import type { ProjectedSource } from './statsConditions';

const NONE = 'none';

type Naming = { kind: 'new' } | { kind: 'rename'; group: EffectGroup };

export function EffectGroupBar({
  sources,
  seen,
  groupId,
  kept,
  onLoad,
  onSaved,
}: {
  sources: readonly ProjectedSource[];
  seen: readonly SeenBurst[];
  groupId: string | null;
  kept: readonly EffectGroupFitting[];
  onLoad: (group: EffectGroup | null) => void;
  onSaved: (groupId: string | null) => void;
}) {
  const { t } = useTranslation();
  const groups = useEffectGroups((s) => s.value);
  const hydrated = useHydratedStore(useEffectGroups);
  const [naming, setNaming] = useState<Naming | null>(null);
  const { run, onCloseAutoFocus } = useOpenAfterMenu();
  const [deleted, setDeleted] = useState<{ group: EffectGroup; index: number } | null>(null);
  const group = groups.find((g) => g.id === groupId) ?? null;
  const shown = sources.map(({ id, name, count }) => ({ id, name, count }));
  const unloaded = kept.filter((k) => !sources.some((s) => s.id === k.id));
  const fittings = groupId === null ? shown : [...shown, ...unloaded];
  const contents = { fittings, seen: [...seen] };
  const anything = sources.length > 0 || seen.length > 0;
  if (!hydrated || (groups.length === 0 && !anything && !deleted)) return null;

  function saveNamed(name: string) {
    if (naming?.kind === 'rename') upsertEffectGroup({ ...naming.group, name });
    else {
      const id = crypto.randomUUID();
      upsertEffectGroup({ id, name, ...contents });
      onSaved(id);
    }
    setNaming(null);
  }

  function remove(target: EffectGroup) {
    setDeleted({ group: target, index: groups.findIndex((g) => g.id === target.id) });
    removeEffectGroup(target.id);
    onSaved(null);
  }

  function undoDelete({ group: target, index }: { group: EffectGroup; index: number }) {
    restoreEffectGroup(target, index);
    if (groupId === null) onSaved(target.id);
    setDeleted(null);
  }

  const changed = group !== null && !matchesEffectGroup(group, fittings, seen);
  const picker = (
    <Select
      value={group?.id ?? NONE}
      onValueChange={(id) => onLoad(groups.find((g) => g.id === id) ?? null)}
    >
      <SelectTrigger
        aria-label={t('fittings.projected.group.label')}
        size="sm"
        className="min-w-0 flex-1"
      >
        <span className="flex min-w-0 gap-2">
          <span className="shrink-0 text-text-dim">{t('fittings.projected.group.label')}:</span>
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{t('fittings.projected.group.none')}</SelectItem>
        {groups.map((g) => (
          <SelectItem key={g.id} value={g.id}>
            {g.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-2">
      {group ? (
        <RowActionsMenu
          onCloseAutoFocus={onCloseAutoFocus}
          name={t('fittings.projected.group.menu', { name: group.name })}
          items={
            <>
              <MenuItem onSelect={() => run(() => setNaming({ kind: 'rename', group }))}>
                {t('fittings.projected.group.rename')}
              </MenuItem>
              <MenuItem onSelect={() => run(() => setNaming({ kind: 'new' }))}>
                {t('fittings.projected.group.saveAsNew')}
              </MenuItem>
              <MenuItem className="text-danger" onSelect={() => run(() => remove(group))}>
                {t('fittings.projected.group.delete')}
              </MenuItem>
            </>
          }
        >
          <div className="flex items-center gap-2">
            {picker}
            <RowMoreActions variant="ghost" hints={false} />
          </div>
        </RowActionsMenu>
      ) : (
        <div className="flex items-center gap-2">{picker}</div>
      )}
      {group === null && anything && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={STAT_DETAIL}>{t('fittings.projected.group.notSaved')}</span>
          <Button size="sm" onClick={() => setNaming({ kind: 'new' })}>
            {t('fittings.projected.group.saveAs')}
          </Button>
        </div>
      )}
      {group !== null && changed && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`${STAT_DETAIL} text-warning`}>
            {t('fittings.projected.group.changed')}
          </span>
          <span className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => onLoad(group)}>
              {t('fittings.projected.group.undo')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => upsertEffectGroup({ ...group, ...contents })}
            >
              {t('fittings.projected.group.save')}
            </Button>
          </span>
        </div>
      )}
      {naming && (
        <GroupNameDialog
          rename={naming.kind === 'rename'}
          initial={naming.kind === 'rename' ? naming.group.name : ''}
          onSave={saveNamed}
          onClose={() => setNaming(null)}
        />
      )}
      {deleted && (
        <Toast
          message={t('fittings.projected.group.deleted', { name: deleted.group.name })}
          instance={deleted}
          undo={{ label: t('fittings.projected.group.undo'), onUndo: () => undoDelete(deleted) }}
          onClose={() => setDeleted(null)}
        />
      )}
    </div>
  );
}

function GroupNameDialog({
  rename,
  initial,
  onSave,
  onClose,
}: {
  rename: boolean;
  initial: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const trimmed = name.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (trimmed) onSave(trimmed);
  };
  const formId = 'effect-group-name';
  return (
    <Modal
      open
      onClose={onClose}
      title={t(rename ? 'fittings.projected.group.renameTitle' : 'fittings.projected.group.saveAs')}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('fittings.projected.group.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={formId} disabled={!trimmed}>
            {t(
              rename
                ? 'fittings.projected.group.renameButton'
                : 'fittings.projected.group.saveButton'
            )}
          </Button>
        </DialogFooter>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-3 text-xs">
        <label className="block space-y-1">
          <span className="text-text-dim">{t('fittings.projected.group.name')}</span>
          <TextInput
            autoFocus
            value={name}
            maxLength={MAX_EFFECT_GROUP_NAME}
            onChange={(event) => setName(event.target.value)}
            className="w-full"
          />
        </label>
        {!rename && <p className="text-text-dim">{t('fittings.projected.group.saveNote')}</p>}
      </form>
    </Modal>
  );
}
