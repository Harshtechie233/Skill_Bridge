import { useState, type FormEvent } from 'react';
import { api } from './api';
import { useAction, useFetch } from './state';
import { ErrorNote, Field, Modal } from './ui';

export function ReportForm({ id: userId, name, onClose }: { id: number; name: string; onClose: () => void }) {
  const { data: reasons } = useFetch<string[]>('/report-reasons');
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api('POST', `/users/${userId}/report`, { reason, details }), 'Report sent. Thank you.')) onClose();
  };
  return (
    <Modal title={`Report ${name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <p className="text-sm text-gray-600">Admins will look into it. {name} won't be told who reported them.</p>
        <Field label="Reason">{(id) => (
          <select id={id} className="input" required value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="" disabled>Choose a reason</option>{reasons?.map((r) => <option key={r}>{r}</option>)}
          </select>
        )}</Field>
        <Field label="What happened?" hint="Include dates and anything that helps us understand.">{(id) => <textarea id={id} className="input" rows={4} required minLength={10} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />}</Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2"><button type="button" className="btn-plain" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Send report</button></div>
      </form>
    </Modal>
  );
}
