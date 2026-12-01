import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, FileText, Upload, Trash2, AlertCircle, Search, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import { StatusBadge } from '@/components/DashboardLayout';
import { getManuscriptDisplayCode } from '@/data/disciplines';
import type { Manuscript, Domain } from '@/types';

interface VersionRecord {
  id: string;
  manuscript_id: string;
  version: number;
  file_url: string;
  file_name: string;
  created_at: string;
}

export default function MyManuscripts() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [versionsByMs, setVersionsByMs] = useState<Record<string, VersionRecord[]>>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Revision states
  const [revisingId, setRevisingId] = useState<string | null>(null);
  const [revisionFileName, setRevisionFileName] = useState('');
  const [revisionFileUrl, setRevisionFileUrl] = useState('');
  const [uploadingRevision, setUploadingRevision] = useState(false);
  const [revisionError, setRevisionError] = useState('');

  // Final camera-ready (Accepted -> Word + PDF) states
  const [finalizingId, setFinalizingId] = useState<string | null>(null);
  const [finalWordName, setFinalWordName] = useState('');
  const [finalWordUrl, setFinalWordUrl] = useState('');
  const [finalPdfName, setFinalPdfName] = useState('');
  const [finalPdfUrl, setFinalPdfUrl] = useState('');
  const [uploadingFinalWord, setUploadingFinalWord] = useState(false);
  const [uploadingFinalPdf, setUploadingFinalPdf] = useState(false);
  const [submittingFinal, setSubmittingFinal] = useState(false);
  const [finalError, setFinalError] = useState('');

  const activeProfile = profile || (user ? {
    id: user.id,
    email: user.email || '',
    full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
    role: 'author' as any,
  } : null);

  const fetchManuscripts = async () => {
    const targetUserId = activeProfile?.id;
    if (!targetUserId) return;
    const { data } = await supabase.from('manuscripts').select('*').eq('submitter_id', targetUserId).order('created_at', { ascending: false });
    if (data) {
      const list = data as Manuscript[];
      setManuscripts(list);
      const msIds = list.map((m) => m.id);
      if (msIds.length > 0) {
        const { data: vers } = await supabase
          .from('manuscript_versions')
          .select('*')
          .in('manuscript_id', msIds)
          .order('version', { ascending: false });
        if (vers) {
          const map: Record<string, VersionRecord[]> = {};
          (vers as VersionRecord[]).forEach((v) => {
            if (!map[v.manuscript_id]) map[v.manuscript_id] = [];
            map[v.manuscript_id].push(v);
          });
          setVersionsByMs(map);
        }
      }
    }
  };

  useEffect(() => {
    (async () => {
      await fetchManuscripts();
      const { data: doms } = await supabase.from('domains').select('*');
      if (doms) setDomains(doms as Domain[]);
      setLoading(false);
    })();
  }, [activeProfile?.id, activeProfile?.role]);

  const domainName = (id: string | null) => domains.find((d) => d.id === id)?.name || 'Unassigned';

  const filteredManuscripts = manuscripts.filter((m) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase().trim();
    const displayCode = getManuscriptDisplayCode(m).toLowerCase();
    const titleMatch = (m.title || '').toLowerCase().includes(q);
    const domainMatch = domainName(m.domain_id).toLowerCase().includes(q);
    const statusMatch = (m.status || '').toLowerCase().includes(q);
    const codeMatch = displayCode.includes(q) || (m.tracking_code || '').toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
    const subjectMatch = (m.subject_code || '').toLowerCase().includes(q) || (m.subject_name || '').toLowerCase().includes(q);
    return titleMatch || domainMatch || statusMatch || codeMatch || subjectMatch;
  });

  const handleRevisionFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRevisionFileName(file.name);
    setUploadingRevision(true);
    setRevisionError('');

    try {
      const filePath = `manuscripts/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('manuscripts').upload(filePath, file);
      if (upErr) throw upErr;

      const { data: pubData } = supabase.storage.from('manuscripts').getPublicUrl(filePath);
      setRevisionFileUrl(pubData.publicUrl);
      toast.success('Revision file uploaded successfully.');
    } catch (err: any) {
      setRevisionError('Failed to upload file: ' + (err.message || err));
      setRevisionFileName('');
      setRevisionFileUrl('');
    } finally {
      setUploadingRevision(false);
      e.target.value = '';
    }
  };

  const submitRevision = async (m: Manuscript) => {
    if (!revisionFileUrl) {
      setRevisionError('Please select a valid file first.');
      return;
    }
    setUploadingRevision(true);
    setRevisionError('');

    try {
      const { error: updErr } = await supabase
        .from('manuscripts')
        .update({
          file_url: revisionFileUrl,
          file_name: revisionFileName,
          status: 'submitted', // Return to submitted queue
          version: (m.version || 1) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', m.id);

      if (updErr) throw updErr;

      // Record new version in versions archive
      await supabase.from('manuscript_versions').insert({
        manuscript_id: m.id,
        version: (m.version || 1) + 1,
        file_url: revisionFileUrl,
        file_name: revisionFileName,
      });

      // Clean up states
      setRevisingId(null);
      setRevisionFileName('');
      setRevisionFileUrl('');
      toast.success('Revision submitted successfully.');
      
      // Refresh list
      await fetchManuscripts();
    } catch (err: any) {
      setRevisionError('Failed to update manuscript: ' + (err.message || err));
    } finally {
      setUploadingRevision(false);
    }
  };

  const handleFinalWordChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.doc') && !lower.endsWith('.docx')) {
      toast.error('Invalid File Type: Please upload a Microsoft Word file (.doc or .docx).');
      setFinalError('Formatted Word file must be in .doc or .docx format.');
      e.target.value = '';
      return;
    }

    setFinalWordName(file.name);
    setUploadingFinalWord(true);
    setFinalError('');
    try {
      const filePath = `manuscripts/final/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('manuscripts').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: pubData } = supabase.storage.from('manuscripts').getPublicUrl(filePath);
      setFinalWordUrl(pubData.publicUrl);
      toast.success('Formatted Word file uploaded.');
    } catch (err: any) {
      setFinalError('Failed to upload Word file: ' + (err.message || err));
      setFinalWordName('');
      setFinalWordUrl('');
    } finally {
      setUploadingFinalWord(false);
      e.target.value = '';
    }
  };

  const handleFinalPdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && file.type !== 'application/pdf') {
      toast.error('Invalid File Type: Please upload a PDF file (.pdf).');
      setFinalError('Formatted PDF file must be in .pdf format.');
      e.target.value = '';
      return;
    }

    setFinalPdfName(file.name);
    setUploadingFinalPdf(true);
    setFinalError('');
    try {
      const filePath = `manuscripts/final/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('manuscripts').upload(filePath, file);
      if (upErr) throw upErr;
      const { data: pubData } = supabase.storage.from('manuscripts').getPublicUrl(filePath);
      setFinalPdfUrl(pubData.publicUrl);
      toast.success('Formatted PDF file uploaded.');
    } catch (err: any) {
      setFinalError('Failed to upload PDF file: ' + (err.message || err));
      setFinalPdfName('');
      setFinalPdfUrl('');
    } finally {
      setUploadingFinalPdf(false);
      e.target.value = '';
    }
  };

  const submitFinalFiles = async (m: Manuscript) => {
    if (!finalWordUrl || !finalPdfUrl) {
      setFinalError('Both the formatted Word (.doc/.docx) AND PDF (.pdf) files are required.');
      return;
    }
    setSubmittingFinal(true);
    setFinalError('');
    const nowIso = new Date().toISOString();
    const nextVersion = (m.version || 1) + 1;

    try {
      const fullPayload: Record<string, unknown> = {
        final_word_url: finalWordUrl,
        final_word_name: finalWordName,
        final_pdf_url: finalPdfUrl,
        final_pdf_name: finalPdfName,
        final_submitted_at: nowIso,
        file_url: finalPdfUrl,
        file_name: finalPdfName,
        version: nextVersion,
        updated_at: nowIso,
      };

      let { error: updErr } = await supabase.from('manuscripts').update(fullPayload).eq('id', m.id);
      if (updErr && updErr.message?.toLowerCase().includes('column')) {
        const fallbackRes = await supabase
          .from('manuscripts')
          .update({
            file_url: finalPdfUrl,
            file_name: finalPdfName,
            version: nextVersion,
            updated_at: nowIso,
          })
          .eq('id', m.id);
        updErr = fallbackRes.error;
      }

      if (updErr) throw updErr;

      // Record both final Word and final PDF in manuscript_versions archive
      await supabase.from('manuscript_versions').insert([
        {
          manuscript_id: m.id,
          version: nextVersion,
          file_url: finalWordUrl,
          file_name: `[FINAL WORD] ${finalWordName}`,
        },
        {
          manuscript_id: m.id,
          version: nextVersion,
          file_url: finalPdfUrl,
          file_name: `[FINAL PDF] ${finalPdfName}`,
        },
      ]);

      setFinalizingId(null);
      setFinalWordName('');
      setFinalWordUrl('');
      setFinalPdfName('');
      setFinalPdfUrl('');
      toast.success('Final formatted Word & PDF submitted successfully!');
      await fetchManuscripts();
    } catch (err: any) {
      setFinalError('Failed to submit final files: ' + (err.message || err));
      toast.error('Failed to submit final files.');
    } finally {
      setSubmittingFinal(false);
    }
  };

  const handleDeleteManuscript = async (id: string, title?: string) => {
    if (activeProfile?.role !== 'admin') {
      toast.error('Access Denied: Only administrators can delete manuscripts.');
      return;
    }
    if (!window.confirm(`Are you sure you want to permanently delete "${title || 'this manuscript'}"? This action cannot be undone.`)) {
      return;
    }
    try {
      // 1. Try secure RPC delete first
      const { error: rpcError } = await supabase.rpc('delete_manuscript', { target_manuscript_id: id });
      if (rpcError) {
        console.warn('RPC delete error, falling back to direct delete:', rpcError);
        const { error: delError } = await supabase.from('manuscripts').delete().eq('id', id);
        if (delError) throw delError;
      }
      toast.success('Manuscript permanently deleted.');
      await fetchManuscripts();
    } catch (err: any) {
      console.error('Failed to delete manuscript:', err);
      toast.error('Failed to delete manuscript: ' + (err.message || err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-['Playfair_Display'] font-medium text-3xl text-[#102342]">My Manuscripts</h1>
          <p className="text-[#667082] text-sm mt-1">Track and manage your submissions</p>
        </div>
        <Link to="/dashboard/submit" className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#eb5526] text-white text-xs font-bold rounded-none hover:bg-[#d7461c] shadow-sm">
          <Plus size={16} /> New Submission
        </Link>
      </div>

      {manuscripts.length > 0 && (
        <div className="relative">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7e8da4]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search manuscripts by tracking code (e.g. 2026-CSE-...), title, domain, or status..."
            className="w-full pl-10 pr-16 py-2.5 bg-white border border-[#d8d8d1] rounded-none text-sm text-[#27334a] placeholder-[#7e8da4] focus:outline-none focus:border-[#eb5526] shadow-sm"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#7e8da4] hover:text-[#102342] bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded-none"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {loading ? (
        <p className="text-[#667082]">Loading...</p>
      ) : manuscripts.length === 0 ? (
        <div className="bg-white rounded-none border border-[#e6e5e0] p-12 text-center shadow-sm">
          <FileText size={40} className="mx-auto text-[#d8d8d1] mb-4" />
          <p className="font-['Playfair_Display'] text-[#102342] text-xl mb-2">No manuscripts yet</p>
          <p className="text-[#667082] text-sm mb-6">Start your first submission to see it here.</p>
          <Link to="/dashboard/submit" className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#eb5526] text-white text-xs font-bold rounded-none hover:bg-[#d7461c] shadow-sm">
            <Plus size={16} /> Submit a Manuscript
          </Link>
        </div>
      ) : filteredManuscripts.length === 0 ? (
        <div className="bg-white rounded-none border border-[#e6e5e0] p-10 text-center shadow-sm">
          <Search size={32} className="mx-auto text-[#d8d8d1] mb-3" />
          <p className="font-['Playfair_Display'] text-[#102342] font-semibold text-lg mb-1">No manuscripts match "{searchTerm}"</p>
          <p className="text-[#667082] text-xs mb-4">Try checking your tracking code, title keywords, or status.</p>
          <button
            onClick={() => setSearchTerm('')}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#102342] text-xs font-bold rounded-none transition-colors"
          >
            Clear Search Filter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredManuscripts.map((m) => {
            const msVersions = versionsByMs[m.id] || [];
            const fallbackWord = msVersions.find((v) => v.file_name.startsWith('[FINAL WORD]'));
            const fallbackPdf = msVersions.find((v) => v.file_name.startsWith('[FINAL PDF]'));
            const finalWordResolvedUrl = m.final_word_url || fallbackWord?.file_url || '';
            const finalWordResolvedName = m.final_word_name || (fallbackWord ? fallbackWord.file_name.replace(/^\[FINAL WORD\]\s*/, '') : '');
            const finalPdfResolvedUrl = m.final_pdf_url || fallbackPdf?.file_url || '';
            const finalPdfResolvedName = m.final_pdf_name || (fallbackPdf ? fallbackPdf.file_name.replace(/^\[FINAL PDF\]\s*/, '') : '');
            const hasSubmittedFinalFiles = Boolean(finalWordResolvedUrl && finalPdfResolvedUrl);

            const revisionTypeLabel =
              m.editorial_decision === 'minor_revision'
                ? 'Minor Revision Requested'
                : m.editorial_decision === 'major_revision'
                  ? 'Major Revision Requested'
                  : 'Revisions Requested';

            return (
              <div key={m.id} className="bg-white rounded-none border border-[#e6e5e0] p-5 flex flex-col gap-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                      <span className="font-mono text-xs bg-orange-50 text-[#eb5526] px-2.5 py-0.5 rounded-none font-bold border border-orange-200 shadow-xs">
                        {getManuscriptDisplayCode(m)}
                      </span>
                      {m.subject_name && (
                        <span className="text-[11px] text-[#667082] font-medium hidden sm:inline">
                          • {m.subject_name}
                        </span>
                      )}
                      {m.fast_track && (
                        <span className="bg-[#eb5526] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-none tracking-wide uppercase">
                          Fast-Track
                        </span>
                      )}
                      {m.status === 'revision_requested' && m.editorial_decision && ['minor_revision', 'major_revision'].includes(m.editorial_decision) && (
                        <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-none uppercase tracking-wider">
                          {m.editorial_decision === 'minor_revision' ? 'Minor Revision' : 'Major Revision'}
                        </span>
                      )}
                    </div>
                    <h3 className="font-['Playfair_Display'] font-semibold text-[#102342] truncate text-lg">{m.title || 'Untitled manuscript'}</h3>
                    <div className="flex gap-4 text-xs text-[#667082] mt-1.5 flex-wrap">
                      <span>Domain: <strong className="text-[#102342]">{domainName(m.domain_id)}</strong></span>
                      <span>Version: <strong className="text-[#102342]">v{m.version}</strong></span>
                      <span>Submitted: <strong className="text-[#102342]">{new Date(m.created_at).toLocaleDateString('en-GB')}</strong></span>
                    </div>
                  </div>
                  <StatusBadge status={m.status} />
                </div>

                {/* Editorial Feedback Banner if provided */}
                {m.decision_notes && ['revision_requested', 'accepted', 'rejected'].includes(m.status) && (
                  <div className="bg-[#fbfaf8] border border-[#e6e5e0] rounded-none p-3.5 text-xs space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#102342] block">
                      Editorial &amp; Reviewer Feedback
                    </span>
                    <pre className="whitespace-pre-wrap font-sans text-[#27334a] leading-relaxed">{m.decision_notes}</pre>
                  </div>
                )}

                {/* Revision requested action box */}
                {m.status === 'revision_requested' && (
                  <div className="border-t border-[#f1f0ec] pt-4">
                    {revisingId === m.id ? (
                      <div className="bg-[#fbfaf8] border border-[#d8d8d1] rounded-none p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-['Playfair_Display'] text-xs font-bold text-[#eb5526] uppercase tracking-wide">
                            Submit Revised File (v{m.version + 1})
                          </span>
                          <button 
                            onClick={() => { setRevisingId(null); setRevisionFileName(''); setRevisionFileUrl(''); setRevisionError(''); }} 
                            className="text-xs text-[#667082] hover:text-[#102342]"
                          >
                            Cancel
                          </button>
                        </div>

                        {revisionError && (
                          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-none text-xs">
                            <AlertCircle size={15} className="mt-0.5 shrink-0" />
                            <span>{revisionError}</span>
                          </div>
                        )}

                        <div className="border-2 border-dashed border-[#d8d8d1] rounded-none bg-white p-6 text-center">
                          {uploadingRevision ? (
                            <div className="space-y-2">
                              <div className="w-6 h-6 border-2 border-t-[#eb5526] border-[#f1f0ec] rounded-full animate-spin mx-auto" />
                              <p className="text-xs text-[#102342]">Uploading revised manuscript...</p>
                            </div>
                          ) : revisionFileName ? (
                            <div className="flex items-center justify-center gap-2 text-xs text-[#102342]">
                              <Upload size={14} className="text-[#eb5526]" /> {revisionFileName}
                              <button onClick={() => { setRevisionFileName(''); setRevisionFileUrl(''); }} className="ml-2 text-red-500 hover:text-red-700">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <p className="text-xs text-[#667082] mb-2">Select your updated manuscript file</p>
                              <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => handleRevisionFileChange(e)} id={`revision-file-${m.id}`} className="hidden" />
                              <label htmlFor={`revision-file-${m.id}`} className="inline-block px-3 py-1.5 bg-[#f1f0ec] text-xs font-bold text-[#102342] rounded-none cursor-pointer hover:bg-[#eeece7]">
                                Choose File
                              </label>
                            </>
                          )}
                        </div>

                        <button
                          onClick={() => submitRevision(m)}
                          disabled={!revisionFileUrl || uploadingRevision}
                          className="w-full py-2 bg-[#102342] hover:bg-[#eb5526] text-white text-xs font-bold rounded-none transition-colors disabled:opacity-35"
                        >
                          Submit Revision Document
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between bg-orange-50 border border-orange-200 rounded-none p-3 gap-3 flex-wrap">
                        <p className="text-xs text-orange-800">
                          <strong>{revisionTypeLabel}:</strong> The editor has requested revisions for this manuscript. Please submit your corrected version.
                        </p>
                        <button 
                          onClick={() => setRevisingId(m.id)} 
                          className="px-3.5 py-1.5 bg-[#eb5526] hover:bg-[#d7461c] text-white text-xs font-bold rounded-none"
                        >
                          Upload Revision
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Accepted Manuscript: Submit Final Formatted Word & PDF */}
                {m.status === 'accepted' && (
                  <div className="border-t border-[#f1f0ec] pt-4">
                    {finalizingId === m.id ? (
                      <div className="bg-[#fbfaf8] border border-emerald-200 rounded-none p-4 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-['Playfair_Display'] text-sm font-bold text-[#102342] block">
                              Submit Final Formatted Files (Word &amp; PDF)
                            </span>
                            <p className="text-[11px] text-[#667082]">
                              Upload both your camera-ready formatted Word document (.doc/.docx) and final PDF (.pdf).
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setFinalizingId(null);
                              setFinalWordName('');
                              setFinalWordUrl('');
                              setFinalPdfName('');
                              setFinalPdfUrl('');
                              setFinalError('');
                            }}
                            className="text-xs text-[#667082] hover:text-[#102342] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>

                        {finalError && (
                          <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-none text-xs">
                            <AlertCircle size={15} className="mt-0.5 shrink-0" />
                            <span>{finalError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Word File Upload */}
                          <div className="border-2 border-dashed border-[#d8d8d1] rounded-none bg-white p-4 text-center">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#102342] block mb-2">
                              1. Final Word Document (.doc / .docx) *
                            </span>
                            {uploadingFinalWord ? (
                              <p className="text-xs text-[#eb5526] font-semibold">Uploading Word file...</p>
                            ) : finalWordName ? (
                              <div className="flex items-center justify-center gap-2 text-xs text-emerald-700 font-semibold break-all">
                                <CheckCircle2 size={14} /> {finalWordName}
                                <button
                                  type="button"
                                  onClick={() => { setFinalWordName(''); setFinalWordUrl(''); }}
                                  className="text-red-500 hover:text-red-700 shrink-0"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ) : (
                              <>
                                <input
                                  type="file"
                                  accept=".doc,.docx"
                                  id={`final-word-${m.id}`}
                                  onChange={handleFinalWordChange}
                                  className="hidden"
                                />
                                <label
                                  htmlFor={`final-word-${m.id}`}
                                  className="inline-block px-3 py-1.5 bg-[#f1f0ec] text-xs font-bold text-[#102342] rounded-none cursor-pointer hover:bg-[#eeece7]"
                                >
                                  Choose Word File (.doc/.docx)
                                </label>
                              </>
                            )}
                          </div>

                          {/* PDF File Upload */}
                          <div className="border-2 border-dashed border-[#d8d8d1] rounded-none bg-white p-4 text-center">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#102342] block mb-2">
                              2. Final PDF Document (.pdf) *
                            </span>
                            {uploadingFinalPdf ? (
                              <p className="text-xs text-[#eb5526] font-semibold">Uploading PDF file...</p>
                            ) : finalPdfName ? (
                              <div className="flex items-center justify-center gap-2 text-xs text-emerald-700 font-semibold break-all">
                                <CheckCircle2 size={14} /> {finalPdfName}
                                <button
                                  type="button"
                                  onClick={() => { setFinalPdfName(''); setFinalPdfUrl(''); }}
                                  className="text-red-500 hover:text-red-700 shrink-0"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            ) : (
                              <>
                                <input
                                  type="file"
                                  accept=".pdf"
                                  id={`final-pdf-${m.id}`}
                                  onChange={handleFinalPdfChange}
                                  className="hidden"
                                />
                                <label
                                  htmlFor={`final-pdf-${m.id}`}
                                  className="inline-block px-3 py-1.5 bg-[#f1f0ec] text-xs font-bold text-[#102342] rounded-none cursor-pointer hover:bg-[#eeece7]"
                                >
                                  Choose PDF File (.pdf)
                                </label>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => submitFinalFiles(m)}
                          disabled={!finalWordUrl || !finalPdfUrl || uploadingFinalWord || uploadingFinalPdf || submittingFinal}
                          className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-none transition-colors disabled:opacity-35 cursor-pointer"
                        >
                          {submittingFinal ? 'Submitting Final Word & PDF...' : 'Submit Final Word & PDF'}
                        </button>
                      </div>
                    ) : hasSubmittedFinalFiles ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-none p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 text-xs">
                          <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 size={15} /> Final Formatted Word &amp; PDF Submitted
                          </span>
                          <div className="flex flex-wrap gap-4 text-[11px]">
                            <a href={finalWordResolvedUrl} target="_blank" rel="noopener noreferrer" className="text-[#102342] font-semibold hover:text-[#eb5526] underline">
                              Word: {finalWordResolvedName}
                            </a>
                            <a href={finalPdfResolvedUrl} target="_blank" rel="noopener noreferrer" className="text-[#102342] font-semibold hover:text-[#eb5526] underline">
                              PDF: {finalPdfResolvedName}
                            </a>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFinalizingId(m.id)}
                          className="px-3 py-1.5 border border-emerald-700 text-emerald-800 hover:bg-emerald-700 hover:text-white text-xs font-bold rounded-none transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                        >
                          Update Final Files
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-none p-3.5">
                        <p className="text-xs text-emerald-900">
                          <strong>Congratulations! Your paper is accepted.</strong> Please format your paper using the journal template and submit both your final <strong>Word (.doc/.docx)</strong> and <strong>PDF (.pdf)</strong> files.
                        </p>
                        <button
                          type="button"
                          onClick={() => setFinalizingId(m.id)}
                          className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-none transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                        >
                          Submit Final Word &amp; PDF
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Manuscript Actions Footer */}
                <div className="flex items-center justify-between border-t border-[#f1f0ec] pt-3 text-xs">
                  {m.file_url ? (
                    <a
                      href={m.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#eb5526] hover:text-[#d7461c] font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <FileText size={14} /> Download File
                    </a>
                  ) : <span />}

                  {activeProfile?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteManuscript(m.id, m.title)}
                      className="text-red-500 hover:text-red-700 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors px-2 py-1 rounded-none hover:bg-red-50"
                      title="Permanently delete test manuscript (Admin Only)"
                    >
                      <Trash2 size={13} /> Delete Paper
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
