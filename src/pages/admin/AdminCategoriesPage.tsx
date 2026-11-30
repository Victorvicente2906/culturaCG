import { useState } from 'react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useEvents } from '../../contexts/EventsContext';
import { errorMessage } from '../../services/api';

export default function AdminCategoriesPage() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const { categories, addCategory, updateCategory } = useEvents();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const handleCreate = async () => {
    if (!name.trim() || !description.trim() || saving) { setError('Preencha nome e descrição.'); return; }
    setSaving(true); setError('');
    try {
      const current = categories.find(category => category.id === editingId);
      const category = { id: editingId ?? '', name: name.trim(), description: description.trim(), active: current?.active ?? true };
      if (editingId) await updateCategory(category); else await addCategory(category);
      setName(''); setDescription(''); setIsOpen(false); setEditingId(null);
    } catch (error) { setError(errorMessage(error)); }
    finally { setSaving(false); }
  };
  const toggleActive = async (id: string) => {
    const category = categories.find(item => item.id === id);
    if (!category || saving) return;
    setSaving(true); setError('');
    try { await updateCategory({ ...category, active: !category.active }); }
    catch (error) { setError(errorMessage(error)); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-primary">Administração</p>
          <h1 className="mt-2 text-3xl font-black text-slate-900">Categorias</h1>
        </div>
        <Button onClick={() => { setEditingId(null); setName(''); setDescription(''); setError(''); setIsOpen(true); }}>Nova categoria</Button>
      </div>

      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((category) => (
          <div key={category.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-primary">Categoria</p>
            <h3 className="mt-3 text-xl font-black text-slate-900">{category.name}</h3>
            <p className="mt-3 text-sm text-slate-600">{category.description}</p>
            <div className="mt-4 flex gap-3">
              <Button disabled={saving} variant="ghost" onClick={() => { setEditingId(category.id); setName(category.name); setDescription(category.description ?? ''); setError(''); setIsOpen(true); }}>Editar</Button>
              <Button disabled={saving} variant="ghost" onClick={() => void toggleActive(category.id)}>{category.active ? 'Desativar' : 'Ativar'}</Button>
            </div>
          </div>
        ))}
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6">
            <h2 className="text-2xl font-black text-slate-900">{editingId ? 'Editar categoria' : 'Nova categoria'}</h2>
            <div className="mt-5 space-y-4">
              <Input label="Nome" value={name} onChange={setName} />
              <Input label="Descrição" value={description} onChange={setDescription} />
            </div>
            {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setIsOpen(false)}>Cancelar</Button>
              <Button disabled={saving} onClick={handleCreate}>Salvar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
