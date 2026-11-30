import { useEffect, useState } from 'react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { User } from '../../types';
import { api, errorMessage } from '../../services/api';

export default function AdminCuratorsPage() {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [curators, setCurators] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const load = async () => {
    setLoading(true); setError('');
    try { setCurators(await api<User[]>('/admin/curators')); }
    catch (error) { setError(errorMessage(error)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const handleCreate = async () => {
    if (!name.trim() || !email.trim() || (!editingId && !password) || saving) { setError('Preencha os campos obrigatórios.'); return; }
    setSaving(true); setError('');
    try {
      const saved = await api<User>(editingId ? `/admin/curators/${editingId}` : '/admin/curators', {
        method: editingId ? 'PATCH' : 'POST', body: JSON.stringify({ name, email, ...(password ? { password } : {}) }),
      });
      setCurators(current => editingId ? current.map(item => item.id === saved.id ? saved : item) : [...current, saved]);
      setName(''); setEmail(''); setPassword(''); setShowModal(false); setEditingId(null);
    } catch (error) { setError(errorMessage(error)); }
    finally { setSaving(false); }
  };
  const toggleActive = async (curator: User) => {
    if (saving) return;
    setSaving(true); setError('');
    try {
      const saved = await api<User>(`/admin/curators/${curator.id}`, { method: 'PATCH', body: JSON.stringify({ active: !curator.active }) });
      setCurators(current => current.map(item => item.id === saved.id ? saved : item));
    } catch (error) { setError(errorMessage(error)); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-primary">Administração</p>
          <h1 className="mt-2 text-3xl font-black text-slate-900">Curadores</h1>
        </div>
        <Button onClick={() => { setEditingId(null); setName(''); setEmail(''); setPassword(''); setError(''); setShowModal(true); }}>Novo Curador</Button>
      </div>

      {loading && <p role="status">Carregando curadores...</p>}
      {error && <div role="alert" className="text-red-700">{error} <button onClick={() => void load()}>Tentar novamente</button></div>}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft">
        <table className="min-w-full text-left">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-sm font-semibold text-slate-700">Nome</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-700">E-mail</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-700">Status</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-700">Ações</th>
            </tr>
          </thead>
          <tbody>
            {curators.map((curator) => (
              <tr key={curator.id} className="border-t border-slate-200">
                <td className="px-4 py-3 font-semibold text-slate-800">{curator.name}</td>
                <td className="px-4 py-3 text-slate-600">{curator.email}</td>
                <td className="px-4 py-3"><span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">{curator.active ? 'Ativo' : 'Inativo'}</span></td>
                <td className="px-4 py-3 text-sm font-semibold text-brand-primary"><button disabled={saving} onClick={() => { setEditingId(curator.id); setName(curator.name); setEmail(curator.email); setPassword(''); setError(''); setShowModal(true); }}>Editar</button><button disabled={saving} className="ml-4" onClick={() => void toggleActive(curator)}>{curator.active ? 'Desativar' : 'Ativar'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6">
            <h2 className="text-2xl font-black text-slate-900">{editingId ? 'Editar curador' : 'Novo curador'}</h2>
            <div className="mt-5 space-y-4">
              <Input label="Nome" value={name} onChange={setName} />
              <Input label="E-mail" value={email} onChange={setEmail} />
              <Input label={editingId ? "Nova senha (opcional)" : "Senha inicial (mínimo 8 caracteres)"} type="password" value={password} onChange={setPassword} />
            </div>
            {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setShowModal(false)}>Cancelar</Button>
              <Button disabled={saving} onClick={handleCreate}>Salvar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
