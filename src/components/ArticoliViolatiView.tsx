import { useMemo, useState } from 'react';
import { Pencil, Plus, RotateCcw, Search, Trash2, Check, X } from 'lucide-react';
import {
  ARTICLE_CATEGORY_LABELS,
  createDefaultArticoliViolati,
  type ArticleCategory,
  type ArticoloViolatoItem,
} from '../types';

interface ArticoliViolatiViewProps {
  articoli: ArticoloViolatoItem[];
  onChange: (next: ArticoloViolatoItem[]) => void;
  onUseArticleInScheda: (articolo: ArticoloViolatoItem) => void;
}

const CATEGORIES: ArticleCategory[] = ['accesso', 'recinzione', 'pubblicita_extraurbana', 'generale'];

export function ArticoliViolatiView({
  articoli,
  onChange,
  onUseArticleInScheda,
}: ArticoliViolatiViewProps) {
  const [filterCat, setFilterCat] = useState<'tutti' | ArticleCategory>('tutti');
  const [search, setSearch] = useState('');

  const [newCodice, setNewCodice] = useState('');
  const [newDescrizione, setNewDescrizione] = useState('');
  const [newCategoria, setNewCategoria] = useState<ArticleCategory>('pubblicita_extraurbana');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCodice, setEditCodice] = useState('');
  const [editDescrizione, setEditDescrizione] = useState('');
  const [editCategoria, setEditCategoria] = useState<ArticleCategory>('generale');

  const [confirmReset, setConfirmReset] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articoli.filter((item) => {
      if (filterCat !== 'tutti' && item.categoria !== filterCat) return false;
      if (!q) return true;
      return item.codice.toLowerCase().includes(q) || item.descrizione.toLowerCase().includes(q);
    });
  }, [articoli, filterCat, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const codice = newCodice.trim();
    if (!codice) {
      setFormError('Inserisci almeno il riferimento dell’articolo (es. Art. 51 c. 4 D.P.R. 495/1992).');
      return;
    }
    setFormError(null);
    const created: ArticoloViolatoItem = {
      id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      codice,
      descrizione: newDescrizione.trim(),
      categoria: newCategoria,
    };
    onChange([created, ...articoli]);
    setNewCodice('');
    setNewDescrizione('');
  };

  const startEdit = (item: ArticoloViolatoItem) => {
    setEditingId(item.id);
    setEditCodice(item.codice);
    setEditDescrizione(item.descrizione);
    setEditCategoria(item.categoria);
  };

  const saveEdit = () => {
    if (!editingId || !editCodice.trim()) return;
    onChange(
      articoli.map((item) =>
        item.id === editingId
          ? {
              ...item,
              codice: editCodice.trim(),
              descrizione: editDescrizione.trim(),
              categoria: editCategoria,
            }
          : item,
      ),
    );
    setEditingId(null);
  };

  const removeItem = (id: string) => {
    onChange(articoli.filter((item) => item.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const handleRestoreDefaults = () => {
    onChange(createDefaultArticoliViolati());
    setConfirmReset(false);
  };

  const inputClass =
    'w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600';

  return (
    <div className="max-w-5xl mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Archivio articoli violati</h2>
          <p className="text-sm text-slate-600">
            Gestisci gli articoli del Codice della Strada e del Regolamento disponibili nel parere contrario della
            scheda. Include i riferimenti per la pubblicità su strade extraurbane.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Ripristina articoli base
        </button>
      </div>

      {confirmReset && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-amber-900">
            Vuoi ripristinare l&apos;elenco predefinito? Gli articoli personalizzati aggiunti manualmente saranno sostituiti.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="px-3 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md cursor-pointer"
            >
              Conferma ripristino
            </button>
          </div>
        </div>
      )}

      {/* Add new article */}
      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Aggiungi nuovo articolo</h3>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">Codice / Riferimento articolo</label>
            <input
              type="text"
              value={newCodice}
              onChange={(e) => setNewCodice(e.target.value)}
              placeholder="Es. Art. 51 c. 4 D.P.R. 495/1992"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Categoria</label>
            <select
              value={newCategoria}
              onChange={(e) => setNewCategoria(e.target.value as ArticleCategory)}
              className={inputClass}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {ARTICLE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1">Descrizione sintetica</label>
            <input
              type="text"
              value={newDescrizione}
              onChange={(e) => setNewDescrizione(e.target.value)}
              placeholder="Oggetto della violazione o requisito non rispettato"
              className={inputClass}
            />
          </div>
        </div>

        {formError && <p className="text-xs text-red-700">{formError}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Salva articolo
          </button>
        </div>
      </form>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setFilterCat('tutti')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterCat === 'tutti' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tutti ({articoli.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterCat === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'pubblicita_extraurbana'
                ? 'Pubblicità extraurbana'
                : cat === 'accesso'
                  ? 'Accessi'
                  : cat === 'recinzione'
                    ? 'Recinzioni'
                    : 'Generale'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca articolo o testo..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-600">
              <th className="py-2.5 px-4 w-56">Articolo</th>
              <th className="py-2.5 px-4 w-48">Categoria</th>
              <th className="py-2.5 px-4">Descrizione</th>
              <th className="py-2.5 px-4 w-44 text-right">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <tr key={item.id} className="align-top hover:bg-slate-50/70">
                  {isEditing ? (
                    <>
                      <td className="p-2.5">
                        <input
                          type="text"
                          value={editCodice}
                          onChange={(e) => setEditCodice(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded focus:outline-none focus:border-blue-600"
                        />
                      </td>
                      <td className="p-2.5">
                        <select
                          value={editCategoria}
                          onChange={(e) => setEditCategoria(e.target.value as ArticleCategory)}
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-600"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {ARTICLE_CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2.5">
                        <input
                          type="text"
                          value={editDescrizione}
                          onChange={(e) => setEditDescrizione(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded focus:outline-none focus:border-blue-600"
                        />
                      </td>
                      <td className="p-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded mr-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Salva
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                          title="Annulla"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">{item.codice}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{ARTICLE_CATEGORY_LABELS[item.categoria]}</td>
                      <td className="py-3 px-4 text-xs text-slate-700 leading-relaxed">
                        {item.descrizione || '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onUseArticleInScheda(item)}
                          className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md mr-1 cursor-pointer"
                        >
                          Usa in scheda
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          title="Modifica articolo"
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          title="Elimina articolo"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-slate-500">
                  Nessun articolo trovato per il filtro selezionato.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
