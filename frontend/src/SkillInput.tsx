import { useId } from 'react';
import { findSkill, type SkillList } from './api';
import { Field } from './ui';

type Value = { name: string; category: string };

/** Skill name with suggestions. Asks for a category only when the skill is new. */
export function SkillInput({ label, list, value, onChange, required }: {
  label: string; list: SkillList | undefined; value: Value; onChange: (v: Value) => void; required?: boolean;
}) {
  const listId = useId();
  const isNew = value.name.trim() !== '' && list !== undefined && !findSkill(list, value.name);
  return (
    <div className="space-y-3">
      <Field label={label}>
        {(id) => (
          <>
            <input id={id} className="input" list={listId} maxLength={40} required={required} autoComplete="off"
              placeholder="Python, Guitar, French…" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
            <datalist id={listId}>{list?.skills.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          </>
        )}
      </Field>
      {isNew && (
        <Field label="Category" hint="This skill is new here, so choose where it belongs.">
          {(id) => (
            <select id={id} className="input" value={value.category} onChange={(e) => onChange({ ...value, category: e.target.value })}>
              {list.categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
        </Field>
      )}
    </div>
  );
}
