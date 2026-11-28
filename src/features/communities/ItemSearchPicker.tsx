import { useMemo, useState, type KeyboardEvent, type Ref } from 'react';
import { SearchInput } from '@/components/ui';
import { suggestionListClassName, suggestionOptionClassName } from '@/components/ui/controlStyles';
import type { AppraisalCatalogue } from '@/engine/market/appraisalMatch';
import { useCombobox } from '@/lib/useCombobox';
import { namedLike, needleOf } from './shareLists';
import { isEnterCommit } from '@/lib/isEnterCommit';

const SEARCH_RESULTS = 8;
const MIN_SEARCH_CHARS = 2;

export function ItemSearchPicker({
  catalogue,
  inputRef,
  label,
  placeholder,
  resultsLabel,
  onPick,
}: {
  catalogue: AppraisalCatalogue | null;
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  placeholder: string;
  resultsLabel: string;
  onPick: (item: { typeId: number; name: string }) => void;
}) {
  const [search, setSearch] = useState('');
  const results = useMemo(() => {
    const needle = needleOf(search);
    if (!catalogue || needle.length < MIN_SEARCH_CHARS) return [];
    return namedLike([...catalogue.values()], needle).slice(0, SEARCH_RESULTS);
  }, [catalogue, search]);
  const open = results.length > 0;
  const combo = useCombobox({ count: results.length, open });

  function choose(item: { typeId: number; name: string }) {
    setSearch('');
    combo.reset();
    onPick(item);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (combo.handleNavKey(event)) return;
    if (isEnterCommit(event) && open) {
      event.preventDefault();
      choose(results[combo.highlight ?? 0]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setSearch('');
      combo.reset();
    }
  }

  return (
    <div className="space-y-1">
      <SearchInput
        ref={inputRef}
        {...combo.inputProps}
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          combo.reset();
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul {...combo.listboxProps} aria-label={resultsLabel} className={suggestionListClassName}>
          {results.map((item, index) => (
            <li
              key={item.typeId}
              {...combo.optionProps(index)}
              className={suggestionOptionClassName(index === combo.activeIndex)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
            >
              {item.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
