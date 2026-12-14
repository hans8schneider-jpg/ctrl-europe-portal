import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { formatDate } from '../lib/format'
import { EMPTY_DOC } from './docModel'

function badgeFor(doc, userId) {
  if (doc.owner_id === userId) return 'Vlastní'
  const rows = Array.isArray(doc.document_access) ? doc.document_access : []
  const mine = rows.find(row => row.user_id === userId)
  if (mine?.role === 'edit') return 'Úpravy'
  return 'Čtení'
}

const badgeCls = {
  Vlastní: 'text-ctrl-accent border-[rgba(42,107,255,0.45)]',
  Úpravy: 'text-ctrl-info border-[rgba(0,201,255,0.45)]',
  Čtení: 'text-ctrl-text3 border-ctrl-border',
}

export function DocsListPage({ userId }) {
  const navigate = useNavigate()
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data, error: loadError } = await supabase
        .from('documents')
        .select('id, title, updated_at, owner_id, document_access(role, user_id)')
        .order('updated_at', { ascending: false })
      if (cancelled) return
      if (loadError) {
        setError('Dokumenty se nepodařilo načíst.')
        setDocs([])
      } else {
        setError('')
        setDocs(data || [])
      }
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [])

  async function createDoc() {
    setCreating(true)
    setError('')
    const { data, error: insertError } = await supabase
      .from('documents')
      .insert({
        owner_id: userId,
        title: 'Bez názvu',
        content: EMPTY_DOC,
      })
      .select('id')
      .single()
    setCreating(false)
    if (insertError || !data?.id) {
      setError('Dokument se nepodařilo vytvořit.')
      return
    }
    navigate(`/d/${data.id}`)
  }

  return (
    <div className="max-w-[760px] mx-auto px-5 py-8">
      <div className="flex items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold">Dokumenty</h1>
        <button
          type="button"
          onClick={createDoc}
          disabled={creating}
          className="ml-auto bg-ctrl-accent text-white px-4 py-2 text-[12px] font-bold tracking-[1px] uppercase disabled:opacity-50"
        >
          {creating ? 'Vytvářím…' : 'Nový dokument'}
        </button>
      </div>

      {loading && <p className="font-mono text-[11px] tracking-[2px] uppercase text-ctrl-text2">Načítám…</p>}
      {error && <p className="text-sm text-ctrl-danger mb-4">{error}</p>}

      {!loading && !error && docs.length === 0 && (
        <p className="text-ctrl-text2">Zatím tu nemáš žádné dokumenty.</p>
      )}

      <div className="flex flex-col gap-2">
        {docs.map(doc => {
          const badge = badgeFor(doc, userId)
          const when = formatDate(doc.updated_at)
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => navigate(`/d/${doc.id}`)}
              className="w-full text-left px-4 py-3 bg-ctrl-panel border border-ctrl-border hover:border-[rgba(42,107,255,0.45)] transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="font-semibold truncate">{doc.title || 'Bez názvu'}</span>
                <span className={`ml-auto shrink-0 font-mono text-[9px] tracking-[1px] uppercase border px-2 py-0.5 ${badgeCls[badge]}`}>
                  {badge}
                </span>
              </div>
              {when && (
                <div className="mt-1 font-mono text-[10px] tracking-wide text-ctrl-text3">
                  Upraveno {when}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
