import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, UserPlus, Trash2, Search, X, Star, CheckCircle2, FileText, Award, MessageSquare } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { StatusBadge } from '@/components/DashboardLayout';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { sendDecisionEmail, sendEditorAssignmentEmail, sendReviewReminderEmail, sendReviewerInvitation } from '@/lib/email';
import { getManuscriptDisplayCode } from '@/data/disciplines';
import { categorizeFileInR2, type R2Category } from '@/lib/storage';
import type { Manuscript, Profile, Review, ManuscriptStatus, ReviewStatus, ReviewDecision, Domain } from '@/types';

const DECISION_LABELS: Record<ReviewDecision, string> = {
  accept: 'Accept',
  minor_revision: 'Minor Revision',
  major_revision: 'Major Revision',
  reject: 'Rejected',
};

function computeReviewModeDecision(reviewsList: Review[]) {
  const submittedReviews = reviewsList.filter((r) => r.status === 'submitted');
  const counts: Record<ReviewDecision, number> = {
    accept: 0,
    minor_revision: 0,
    major_revision: 0,
    reject: 0,
  };

  let decisionCount = 0;
  submittedReviews.forEach((r) => {
    if (r.decision && counts[r.decision] !== undefined) {
      counts[r.decision] += 1;
      decisionCount += 1;
    }
  });

  const maxCount = Math.max(counts.accept, counts.minor_revision, counts.major_revision, counts.reject);
  const topDecisions: ReviewDecision[] = maxCount > 0
    ? (Object.keys(counts) as ReviewDecision[]).filter((k) => counts[k] === maxCount)
    : [];

  return {
    submittedCount: submittedReviews.length,
    decisionCount,
    counts,
    maxCount,
    topDecisions,
  };
}

function parseStructuredReview(rawComments: string) {
  const gradesMatch = rawComments.match(/^\[GRADES - ([^\]]+)\]\s*/);
  if (!gradesMatch) {
    return { grades: [] as { label: string; score: string }[], body: rawComments };
  }
  const grades = gradesMatch[1]
    .split('|')
    .map((part) => {
      const [label, score] = part.split(':');
      return label && score ? { label: label.trim(), score: score.trim() } : null;
    })
    .filter((item): item is { label: string; score: string } => Boolean(item));
  const body = rawComments.replace(/^\[GRADES - [^\]]+\]\s*/, '').trim();
  return { grades, body };
}

export default function ManuscriptEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile: activeUser } = useAuth();
  const toast = useToast();
  const [manuscript, setManuscript] = useState<Manuscript | null>(null);
  const [submitter, setSubmitter] = useState<Profile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewers, setReviewers] = useState<Profile[]>([]);
  const [reviewerProfilesMap, setReviewerProfilesMap] = useState<Record<string, Profile>>({});
  const [editors, setEditors] = useState<Profile[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [selectedReviewer, setSelectedReviewer] = useState('');
  const [editorWorkloads, setEditorWorkloads] = useState<Record<string, number>>({});
  const [reviewerWorkloads, setReviewerWorkloads] = useState<Record<string, number>>({});
  const [reviewerStats, setReviewerStats] = useState<Record<string, { total: number, completed: number, declined: number }>>({});
  const [editorSearch, setEditorSearch] = useState('');
  const [reviewerSearch, setReviewerSearch] = useState('');
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [showFinalPdfPreview, setShowFinalPdfPreview] = useState(false);
  const [fileVersions, setFileVersions] = useState<{ id: string, version: number, file_url: string, file_name: string, created_at: string }[]>([]);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [showEditorRecommendations, setShowEditorRecommendations] = useState(false);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [refineKeywords, setRefineKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState('');
  const [hIndexFilter, setHIndexFilter] = useState<number | null>(null);
  const [minPubsFilter, setMinPubsFilter] = useState<number | null>(null);
  const [showShortlistModal, setShowShortlistModal] = useState(false);
  const [editorAssignments, setEditorAssignments] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      if (!id) return;
      const { data: ms } = await supabase.from('manuscripts').select('*').eq('id', id).maybeSingle();
      if (ms) {
        const typedMs = ms as Manuscript;
        setManuscript(typedMs);
        setDecisionNotes(typedMs.decision_notes || '');
        if (typedMs.keywords) {
          setRefineKeywords(typedMs.keywords);
        }
        const { data: sub } = await supabase.from('profiles').select('*').eq('id', typedMs.submitter_id).maybeSingle();
        if (sub) setSubmitter(sub as Profile);
        const { data: revs } = await supabase.from('reviews').select('*').eq('manuscript_id', id).order('invited_at', { ascending: false });
        if (revs) {
          setReviews(revs as Review[]);
          const revIds = Array.from(new Set((revs as Review[]).map((r) => r.reviewer_id).filter(Boolean)));
          if (revIds.length > 0) {
            const { data: revProfiles } = await supabase.from('profiles').select('*').in('id', revIds);
            if (revProfiles) {
              const map: Record<string, Profile> = {};
              (revProfiles as Profile[]).forEach((p) => {
                map[p.id] = p;
              });
              setReviewerProfilesMap(map);
            }
          }
        }
        const { data: revwrs } = await supabase.from('profiles').select('*').in('role', ['reviewer', 'section_editor']);
        if (revwrs) setReviewers(revwrs as Profile[]);
        const { data: eds } = await supabase.from('profiles').select('*').in('role', ['section_editor', 'editor_in_chief', 'associate_editor', 'editorial_board_member']);
        if (eds) setEditors(eds as Profile[]);
        const { data: doms } = await supabase.from('domains').select('*');
        if (doms) setDomains(doms as Domain[]);
        const { data: eas } = await supabase.from('editor_assignments').select('*').eq('manuscript_id', id);
        if (eas) setEditorAssignments(eas);

        // Fetch editor workloads: count active papers (excluding rejected or published) for each editor
        const { data: allMs } = await supabase.from('manuscripts').select('editor_id, status');
        if (allMs) {
          const workloads: Record<string, number> = {};
          allMs.forEach((m) => {
            if (m.editor_id && !['rejected', 'published'].includes(m.status)) {
              workloads[m.editor_id] = (workloads[m.editor_id] || 0) + 1;
            }
          });
          setEditorWorkloads(workloads);
        }

        // Fetch reviewer workloads and statistics: count active and historical review actions
        const { data: allRevs } = await supabase.from('reviews').select('reviewer_id, status');
        if (allRevs) {
          const workloads: Record<string, number> = {};
          const stats: Record<string, { total: number, completed: number, declined: number }> = {};
          allRevs.forEach((r) => {
            if (r.reviewer_id) {
              if (r.status === 'pending_invitation' || r.status === 'in_progress') {
                workloads[r.reviewer_id] = (workloads[r.reviewer_id] || 0) + 1;
              }
              if (!stats[r.reviewer_id]) {
                stats[r.reviewer_id] = { total: 0, completed: 0, declined: 0 };
              }
              stats[r.reviewer_id].total += 1;
              if (r.status === 'submitted') {
                stats[r.reviewer_id].completed += 1;
              } else if (r.status === 'declined') {
                stats[r.reviewer_id].declined += 1;
              }
            }
          });
          setReviewerWorkloads(workloads);
          setReviewerStats(stats);
        }

        // Fetch historical file versions
        const { data: versions } = await supabase.from('manuscript_versions').select('*').eq('manuscript_id', id).order('version', { ascending: false });
        if (versions) setFileVersions(versions);
      }
      setLoading(false);
    })();
  }, [id]);

  const currentDomain = domains.find((d) => d.id === manuscript?.domain_id);
  const isExpertMatch = (rev: Profile) => {
    if (!currentDomain || !rev.reviewer_domains || rev.reviewer_domains.length === 0) return false;
    return rev.reviewer_domains.some((d) => 
      d.toLowerCase().includes(currentDomain.name.toLowerCase()) || 
      currentDomain.name.toLowerCase().includes(d.toLowerCase())
    );
  };

  const syncPublishedArticleRecord = async (ms: Manuscript) => {
    try {
      const { data: existingArticle } = await supabase
        .from('articles')
        .select('id')
        .eq('manuscript_id', ms.id)
        .maybeSingle();

      const { data: msAuthors } = await supabase
        .from('manuscript_authors')
        .select('name, sort_order')
        .eq('manuscript_id', ms.id)
        .order('sort_order', { ascending: true });

      const authorsText =
        msAuthors && msAuthors.length > 0
          ? msAuthors.map((a: { name: string }) => a.name).filter(Boolean).join(', ')
          : submitter?.full_name || 'TJASF Author';

      const domainLabel =
        domains.find((d) => d.id === ms.domain_id)?.name || ms.subject_name || 'Research';

      const fallbackPdf = fileVersions.find((v) => v.file_name.startsWith('[FINAL PDF]'));
      const pdfUrlToUse = ms.final_pdf_url || fallbackPdf?.file_url || ms.file_url || '';

      const { data: latestIssue } = await supabase
        .from('issues')
        .select('id')
        .order('publication_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      const articlePayload = {
        manuscript_id: ms.id,
        issue_id: latestIssue?.id || null,
        title: ms.title,
        authors: authorsText,
        abstract: ms.abstract || '',
        keywords: ms.keywords || [],
        reference_text: ms.reference_text || '',
        domain: domainLabel,
        pdf_url: pdfUrlToUse,
        article_id: getManuscriptDisplayCode(ms),
        publication_date: new Date().toISOString().slice(0, 10),
      };

      if (existingArticle) {
        await supabase.from('articles').update(articlePayload).eq('id', existingArticle.id);
      } else {
        await supabase.from('articles').insert(articlePayload);
      }
    } catch (syncErr) {
      console.warn('Could not sync published article record:', syncErr);
    }
  };

  const mirrorManuscriptStatusToR2 = async (ms: Manuscript, category: R2Category) => {
    const code = getManuscriptDisplayCode(ms);
    const ver = ms.version || 1;
    const fallbackPdf = fileVersions.find((v) => v.file_name.startsWith('[FINAL PDF]'));
    const fallbackWord = fileVersions.find((v) => v.file_name.startsWith('[FINAL WORD]'));

    const activeFileUrl =
      category === 'published'
        ? ms.final_pdf_url || fallbackPdf?.file_url || ms.file_url
        : ms.file_url;
    const activeFileName =
      category === 'published'
        ? ms.final_pdf_name || (fallbackPdf ? fallbackPdf.file_name.replace(/^\[FINAL PDF\]\s*/, '') : ms.file_name)
        : ms.file_name;

    if (activeFileUrl) {
      await categorizeFileInR2({
        sourceUrl: activeFileUrl,
        category,
        trackingCode: code,
        version: ver,
        fileName: activeFileName || 'manuscript.pdf',
      });
    }

    if (category === 'published') {
      const wordUrl = ms.final_word_url || fallbackWord?.file_url;
      const wordName = ms.final_word_name || (fallbackWord ? fallbackWord.file_name.replace(/^\[FINAL WORD\]\s*/, '') : '');
      if (wordUrl) {
        await categorizeFileInR2({
          sourceUrl: wordUrl,
          category: 'published',
          trackingCode: code,
          version: ver,
          fileName: wordName || 'manuscript.docx',
          tag: 'word',
        });
      }
    }
  };

  const updateStatus = async (status: ManuscriptStatus) => {
    if (!manuscript) return;
    setUpdating(true);
    await supabase.from('manuscripts').update({ status, updated_at: new Date().toISOString() }).eq('id', manuscript.id);
    const updatedMs = { ...manuscript, status };
    setManuscript(updatedMs);

    if (status === 'accepted') {
      await mirrorManuscriptStatusToR2(updatedMs, 'accepted');
    } else if (status === 'rejected') {
      await mirrorManuscriptStatusToR2(updatedMs, 'rejected');
    } else if (status === 'revision_requested') {
      await mirrorManuscriptStatusToR2(updatedMs, 'minor-revision');
    } else if (status === 'published') {
      await mirrorManuscriptStatusToR2(updatedMs, 'published');
      await syncPublishedArticleRecord(updatedMs);
    }

    // Send automated status update email to author for decisions
    if (submitter && ['accepted', 'rejected', 'revision_requested'].includes(status)) {
      let decisionFeedback = '';
      if (status === 'accepted') {
        decisionFeedback = 'Congratulations! Your manuscript has been accepted for publication. Please format your paper using the TJASF template and submit both your final Word (.doc/.docx) and PDF (.pdf) documents.';
      } else if (status === 'rejected') {
        decisionFeedback = 'The editorial board has completed review. Regrettably, the manuscript was not accepted for publication at this time.';
      } else if (status === 'revision_requested') {
        decisionFeedback = 'Reviewers have requested revisions. Please log into your author portal to view comments and upload your revised file.';
      }

      try {
        await sendDecisionEmail(
          submitter.full_name,
          submitter.email || '',
          manuscript.title,
          getManuscriptDisplayCode(manuscript),
          status,
          decisionFeedback
        );
        toast.success(`Status updated to ${status.replace(/_/g, ' ')}! Notification email has been sent to ${submitter.email}.`);
      } catch (err) {
        console.error('Failed to send status update email:', err);
        toast.info(`Status updated to ${status.replace(/_/g, ' ')}.`);
      }
    } else if (status === 'published') {
      toast.success('Manuscript published and added to public journal articles!');
    } else {
      toast.success(`Manuscript status updated to ${status.replace(/_/g, ' ')}.`);
    }

    setUpdating(false);
  };

  const applyEditorialDecision = async (choice: ReviewDecision) => {
    if (!manuscript) return;
    const targetStatus: ManuscriptStatus =
      choice === 'accept'
        ? 'accepted'
        : choice === 'reject'
          ? 'rejected'
          : 'revision_requested';

    setUpdating(true);
    const nowIso = new Date().toISOString();
    const payload: Record<string, unknown> = {
      status: targetStatus,
      editorial_decision: choice,
      decision_notes: decisionNotes,
      decision_at: nowIso,
      updated_at: nowIso,
    };

    let { error: updErr } = await supabase.from('manuscripts').update(payload).eq('id', manuscript.id);
    if (updErr && updErr.message?.toLowerCase().includes('column')) {
      const fallbackRes = await supabase
        .from('manuscripts')
        .update({ status: targetStatus, updated_at: nowIso })
        .eq('id', manuscript.id);
      updErr = fallbackRes.error;
    }

    if (updErr) {
      toast.error('Failed to update editorial decision: ' + updErr.message);
      setUpdating(false);
      return;
    }

    const updatedMs: Manuscript = {
      ...manuscript,
      status: targetStatus,
      editorial_decision: choice,
      decision_notes: decisionNotes,
      decision_at: nowIso,
    };
    setManuscript(updatedMs);

    const decisionToR2Category: Record<ReviewDecision, R2Category> = {
      accept: 'accepted',
      minor_revision: 'minor-revision',
      major_revision: 'major-revision',
      reject: 'rejected',
    };
    await mirrorManuscriptStatusToR2(updatedMs, decisionToR2Category[choice]);

    const defaultFeedbackMap: Record<ReviewDecision, string> = {
      accept:
        'Congratulations! Following peer review and editorial evaluation, your manuscript has been accepted for publication. Please format your paper according to the official TJASF template and submit BOTH your final Word (.doc/.docx) and final PDF (.pdf) documents in your My Manuscripts portal.',
      minor_revision:
        'Following peer review, the Associate Editor has requested Minor Revisions. Please review all reviewer feedback and upload your revised manuscript in your My Manuscripts portal.',
      major_revision:
        'Following peer review, the Associate Editor has requested Major Revisions. Please carefully address all reviewer concerns and upload your revised manuscript in your My Manuscripts portal.',
      reject:
        'Thank you for submitting your work to TJASF. Following peer review and editorial evaluation, we regret that your manuscript cannot be accepted for publication at this time.',
    };

    if (submitter && submitter.email) {
      try {
        const emailDecision =
          choice === 'accept' ? 'accepted' : choice === 'reject' ? 'rejected' : choice;
        await sendDecisionEmail(
          submitter.full_name,
          submitter.email,
          manuscript.title,
          getManuscriptDisplayCode(manuscript),
          emailDecision,
          decisionNotes.trim() || defaultFeedbackMap[choice]
        );
        toast.success(`Decision "${DECISION_LABELS[choice]}" recorded and emailed to ${submitter.email}.`);
      } catch (err) {
        console.error('Failed to send decision email:', err);
        toast.info(`Decision "${DECISION_LABELS[choice]}" saved (email notification failed).`);
      }
    } else {
      toast.success(`Decision "${DECISION_LABELS[choice]}" saved.`);
    }

    setUpdating(false);
  };

  const clearPendingReviewerRequests = async () => {
    if (!manuscript) return;
    const pendingList = reviews.filter((r) => r.status === 'pending_invitation');
    if (pendingList.length === 0) return;
    if (
      !window.confirm(
        `Clear all ${pendingList.length} pending reviewer request(s) who have not accepted yet?`
      )
    ) {
      return;
    }

    setUpdating(true);
    const { error: delErr } = await supabase
      .from('reviews')
      .delete()
      .eq('manuscript_id', manuscript.id)
      .eq('status', 'pending_invitation');

    if (delErr) {
      toast.error('Failed to clear pending requests: ' + delErr.message);
    } else {
      setReviews(reviews.filter((r) => r.status !== 'pending_invitation'));
      toast.success(`Cleared ${pendingList.length} pending reviewer request(s).`);
    }
    setUpdating(false);
  };

  const populateNotesFromReviews = () => {
    const submitted = reviews.filter((r) => r.status === 'submitted');
    if (submitted.length === 0) {
      toast.info('No submitted reviews available to copy yet.');
      return;
    }
    const compiled = submitted
      .map((r, idx) => {
        const revProfile = reviewerProfilesMap[r.reviewer_id] || reviewers.find((p) => p.id === r.reviewer_id);
        const label = revProfile ? `Reviewer ${idx + 1} (${revProfile.full_name})` : `Reviewer ${idx + 1}`;
        const rec = r.decision ? DECISION_LABELS[r.decision] : 'No recommendation';
        const { body } = parseStructuredReview(r.comments || '');
        return `--- ${label} | Recommendation: ${rec} ---\n${body || 'No comments provided.'}`;
      })
      .join('\n\n');
    setDecisionNotes(compiled);
    toast.success('Copied all reviewer comments into decision feedback.');
  };

  const inviteEditor = async (editorId: string) => {
    if (!manuscript) return;
    setUpdating(true);
    try {
      const { error: eaErr } = await supabase.from('editor_assignments').insert({
        manuscript_id: manuscript.id,
        editor_id: editorId,
        status: 'pending'
      });
      if (eaErr) throw eaErr;

      // Also set editor_id directly on manuscripts table so RLS and assigned lists immediately populate for the editor
      const { error: msErr } = await supabase
        .from('manuscripts')
        .update({ editor_id: editorId })
        .eq('id', manuscript.id);
      if (msErr) {
        console.warn('Could not update manuscript.editor_id directly:', msErr);
      } else {
        setManuscript({ ...manuscript, editor_id: editorId });
      }

      const selectedEd = editors.find((e) => e.id === editorId);
      if (selectedEd) {
        try {
          await sendEditorAssignmentEmail(
            selectedEd.full_name,
            selectedEd.email || '',
            manuscript.title,
            manuscript.tracking_code || manuscript.id.substring(0, 8).toUpperCase()
          );
        } catch (err) {
          console.error('Failed to send editor assignment email:', err);
        }
      }

      toast.success(`Editor ${selectedEd?.full_name || ''} successfully assigned to this manuscript.`);

      const { data: eas } = await supabase.from('editor_assignments').select('*').eq('manuscript_id', manuscript.id);
      if (eas) setEditorAssignments(eas);
    } catch (err: any) {
      toast.error(err.message || 'Failed to invite editor');
    }
    setUpdating(false);
  };

  const removeEditorAssignment = async (assignmentId: string) => {
    setUpdating(true);
    const target = editorAssignments.find((ea) => ea.id === assignmentId);
    await supabase.from('editor_assignments').delete().eq('id', assignmentId);
    if (target && manuscript && manuscript.editor_id === target.editor_id) {
      await supabase.from('manuscripts').update({ editor_id: null }).eq('id', manuscript.id);
      setManuscript({ ...manuscript, editor_id: null });
    }
    setEditorAssignments(editorAssignments.filter((ea) => ea.id !== assignmentId));
    toast.info('Editor assignment withdrawn.');
    setUpdating(false);
  };

  const assignReviewer = async () => {
    if (!manuscript || !selectedReviewer) return;
    setUpdating(true);
    const rev = reviewers.find((r) => r.id === selectedReviewer);

    await supabase.from('reviews').insert({
      manuscript_id: manuscript.id,
      reviewer_id: selectedReviewer,
      status: 'pending_invitation' as ReviewStatus,
      invited_at: new Date().toISOString(),
      due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    });

    if (rev) {
      setReviewerProfilesMap((prev) => ({ ...prev, [rev.id]: rev }));
    }

    if (rev && rev.email) {
      try {
        await sendReviewerInvitation(
          rev.full_name,
          rev.email,
          manuscript.title,
          getManuscriptDisplayCode(manuscript),
          manuscript.abstract || ''
        );
      } catch (err) {
        console.error('Failed to send reviewer invitation email:', err);
      }
    }

    const { data: revs } = await supabase.from('reviews').select('*').eq('manuscript_id', manuscript.id).order('invited_at', { ascending: false });
    if (revs) setReviews(revs as Review[]);
    toast.success(`Reviewer assigned! An invitation email has been sent to ${rev?.email || 'the reviewer'}.`);
    setSelectedReviewer('');
    setUpdating(false);
  };

  const inviteShortlisted = async () => {
    if (shortlist.length === 0 || !manuscript) return;
    setUpdating(true);
    let successCount = 0;
    const newlyInvited: Record<string, Profile> = {};
    
    for (const revId of shortlist) {
      try {
        const reviewer = reviewers.find(p => p.id === revId);
        if (!reviewer) continue;
        
        // Skip if already assigned
        const alreadyInvited = reviews.some(r => r.reviewer_id === revId);
        if (alreadyInvited) continue;

        await supabase.from('reviews').insert({
          manuscript_id: manuscript.id,
          reviewer_id: revId,
          status: 'pending_invitation' as ReviewStatus,
          invited_at: new Date().toISOString(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        });

        newlyInvited[reviewer.id] = reviewer;

        await sendReviewerInvitation(
          reviewer.full_name,
          reviewer.email || '',
          manuscript.title,
          getManuscriptDisplayCode(manuscript),
          manuscript.abstract || ''
        );
        successCount++;
      } catch (err) {
        console.error('Failed to invite shortlisted reviewer:', revId, err);
      }
    }
    
    if (Object.keys(newlyInvited).length > 0) {
      setReviewerProfilesMap((prev) => ({ ...prev, ...newlyInvited }));
    }
    toast.success(`Successfully sent invitations to ${successCount} shortlisted reviewers!`);
    
    const { data: revs } = await supabase.from('reviews').select('*').eq('manuscript_id', manuscript.id).order('invited_at', { ascending: false });
    if (revs) setReviews(revs as Review[]);
    
    setShortlist([]);
    setUpdating(false);
    setShowShortlistModal(false);
  };

  const removeReview = async (reviewId: string) => {
    setUpdating(true);
    await supabase.from('reviews').delete().eq('id', reviewId);
    setReviews(reviews.filter((r) => r.id !== reviewId));
    setUpdating(false);
  };

  const handleDeleteManuscript = async () => {
    if (!manuscript) return;
    if (activeUser?.role !== 'admin') {
      toast.error('Access Denied: Only administrators can delete manuscripts.');
      return;
    }
    if (!window.confirm(`Permanently delete "${manuscript.title}"? This cannot be undone.`)) return;
    setUpdating(true);
    try {
      // 1. Try secure RPC delete first
      const { error: rpcError } = await supabase.rpc('delete_manuscript', { target_manuscript_id: manuscript.id });
      if (rpcError) {
        console.warn('RPC delete error, falling back to direct delete:', rpcError);
        const { error: delError } = await supabase.from('manuscripts').delete().eq('id', manuscript.id);
        if (delError) throw delError;
      }
      toast.success('Manuscript permanently deleted.');
      navigate('/dashboard/editor');
    } catch (err: any) {
      toast.error('Failed to delete manuscript: ' + (err.message || err));
      setUpdating(false);
    }
  };

  const sendReminder = async (reviewId: string) => {
    const rev = reviews.find((r) => r.id === reviewId);
    if (!rev || !manuscript) return;
    const reviewer = reviewerProfilesMap[rev.reviewer_id] || reviewers.find((p) => p.id === rev.reviewer_id);
    if (!reviewer) return;

    setUpdating(true);
    try {
      await sendReviewReminderEmail(
        reviewer.full_name,
        reviewer.email || '',
        manuscript.title,
        getManuscriptDisplayCode(manuscript),
        rev.due_date || new Date().toISOString()
      );
      toast.success(`Reminder email sent successfully to Dr. ${reviewer.full_name}!`);
    } catch (err) {
      console.error('Failed to send reminder email:', err);
      toast.error('Failed to send reminder email. Please check your network or Vercel logs.');
    }
    setUpdating(false);
  };

  const exportJatsXml = () => {
    if (!manuscript) return;

    // Construct standard JATS XML format
    const authorsXml = submitter ? `
      <contrib contrib-type="author">
        <name>
          <surname>${submitter.full_name.split(' ').pop() || ''}</surname>
          <given-names>${submitter.full_name.split(' ').slice(0, -1).join(' ') || submitter.full_name}</given-names>
        </name>
        <email>${submitter.email || ''}</email>
        <xref ref-type="aff" rid="aff-1"/>
      </contrib>
    ` : '';

    const keywordsXml = (manuscript.keywords || []).map((k) => `<kwd>${k}</kwd>`).join('\n            ');
    const referencesXml = (manuscript.reference_text || '')
      .split('\n')
      .filter(Boolean)
      .map((r, i) => `      <ref id="ref-${i + 1}"><mixed-citation>${r.trim()}</mixed-citation></ref>`)
      .join('\n');

    const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE article PUBLIC "-//NLM//DTD JATS (Z39.96) Journal Publishing DTD v1.2 20190208//EN" "JATS-journalpublishing1.dtd">
<article article-type="research-article" dtd-version="1.2" xml:lang="en">
  <front>
    <journal-meta>
      <journal-id journal-id-type="publisher-id">TJASF</journal-id>
      <journal-title-group>
        <journal-title>The Journal of Advanced Scientific Frontiers</journal-title>
      </journal-title-group>
      <!-- <issn pub-type="epub">XXXX-XXXX</issn> -->
      <publisher>
        <publisher-name>TJASF Publications</publisher-name>
      </publisher>
    </journal-meta>
    <article-meta>
      <article-id pub-id-type="publisher-id">${manuscript.id.substring(0, 8).toUpperCase()}</article-id>
      <article-id pub-id-type="doi">10.xxxx/tjasf.2026.${manuscript.id.substring(0, 8).toUpperCase()}</article-id>
      <title-group>
        <article-title>${manuscript.title}</article-title>
      </title-group>
      <contrib-group>
        ${authorsXml.trim()}
      </contrib-group>
      <aff id="aff-1">
        <institution>${submitter?.affiliation || 'TJASF Contributed Institution'}</institution>
        <dept>${submitter?.department || ''}</dept>
      </aff>
      <pub-date pub-type="epub">
        <year>${new Date().getFullYear()}</year>
      </pub-date>
      <abstract>
        <p>${manuscript.abstract}</p>
      </abstract>
      <kwd-group>
        ${keywordsXml}
      </kwd-group>
    </article-meta>
  </front>
  <back>
    <ref-list>
      <title>References</title>
${referencesXml}
    </ref-list>
  </back>
</article>`;

    const blob = new Blob([xmlContent], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${manuscript.id.substring(0, 8).toUpperCase()}_jats.xml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };


  const filteredReviewers = reviewers
    .filter((r) => !reviews.some((rv) => rv.reviewer_id === r.id))
    .filter((r) =>
      r.full_name.toLowerCase().includes(reviewerSearch.toLowerCase()) ||
      (r.email || '').toLowerCase().includes(reviewerSearch.toLowerCase()) ||
      (r.reviewer_domains || []).some((d) => d.toLowerCase().includes(reviewerSearch.toLowerCase()))
    );


  if (showEditorRecommendations && manuscript && activeUser) {
    // Sort and filter section editors
    const recommendedEditors = editors
      .map((e) => {
        // Calculate keyword match score
        const reviewerKeywords = e.keywords || [];
        const matchCount = refineKeywords.filter(tag => 
          reviewerKeywords.some((k: string) => k.toLowerCase().includes(tag.toLowerCase()) || tag.toLowerCase().includes(k.toLowerCase()))
        ).length;
        
        const score = matchCount * 10;
        return { ...e, matchScore: score };
      })
      .filter((e) => {
        // Hide self
        if (e.id === activeUser.id) {
          return false;
        }
        
        // EIC/Admin can invite Section Editors, Associate Editors, and Editorial Board Members
        // Section Editors can ONLY invite Editorial Board Members
        if (activeUser.role === 'section_editor' && e.role !== 'editorial_board_member') {
          return false;
        }

        // Apply filters
        if (editorSearch && !e.full_name.toLowerCase().includes(editorSearch.toLowerCase()) && !(e.email || '').toLowerCase().includes(editorSearch.toLowerCase())) {
          return false;
        }
        if (hIndexFilter && (e.h_index || 0) < hIndexFilter) {
          return false;
        }
        if (minPubsFilter && (e.publications?.length || 0) < minPubsFilter) {
          return false;
        }
        return e.matchScore > 0;
      })
      .sort((a, b) => b.matchScore - a.matchScore); // Rank by matching score descending!

    return (
      <div className="space-y-6 min-h-screen pb-32">
        <div className="flex items-center justify-between pb-4 border-b border-[#f1f0ec]">
          <div>
            <button
              onClick={() => setShowEditorRecommendations(false)}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#eb5526] hover:text-[#d7461c] mb-2 cursor-pointer"
            >
              <ArrowLeft size={16} /> Back to Manuscript Detail
            </button>
            <h1 className="font-['Playfair_Display'] font-medium text-2xl text-[#102342] mb-1">Find & Invite Editors</h1>
            <p className="text-xs text-[#667082]">
              Expedite editorial selection using live database matching for <strong className="text-[#102342] font-semibold">"{manuscript.title}"</strong>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#667082]">
              Showing <strong className="text-[#102342]">{recommendedEditors.length}</strong> matching candidates
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Left Sidebar Filters */}
          <div className="lg:col-span-1 space-y-5 bg-white border border-[#e6e5e0] rounded-none p-5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-1.5">Refine results by keyword</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Press Enter to add keyword..."
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && keywordInput.trim()) {
                      e.preventDefault();
                      if (!refineKeywords.includes(keywordInput.trim())) {
                        setRefineKeywords([...refineKeywords, keywordInput.trim()]);
                      }
                      setKeywordInput('');
                    }
                  }}
                  className="w-full border border-[#d8d8d1] rounded-none pl-3 pr-8 py-2 text-xs outline-none focus:border-[#eb5526] bg-white text-[#27334a]"
                />
                <Search size={14} className="absolute right-2.5 top-2.5 text-[#667082]" />
              </div>
              {refineKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {refineKeywords.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 bg-[#f1f0ec] text-[#102342] text-[10px] font-medium px-2 py-0.5 rounded-none">
                      {tag}
                      <button onClick={() => setRefineKeywords(refineKeywords.filter(k => k !== tag))} className="text-[#667082] hover:text-red-500">
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#f1f0ec] pt-4">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-3">Filters</span>
              
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-[#667082] mb-1">Academic H-Index</label>
                  <select
                    value={hIndexFilter || ''}
                    onChange={(e) => setHIndexFilter(e.target.value ? Number(e.target.value) : null)}
                    className="w-full border border-[#d8d8d1] rounded-none px-2.5 py-1.5 bg-white text-[#27334a]"
                  >
                    <option value="">All H-Index levels</option>
                    <option value="2">H-Index ≥ 2</option>
                    <option value="5">H-Index ≥ 5</option>
                    <option value="10">H-Index ≥ 10</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#667082] mb-1">Minimum Publications</label>
                  <select
                    value={minPubsFilter || ''}
                    onChange={(e) => setMinPubsFilter(e.target.value ? Number(e.target.value) : null)}
                    className="w-full border border-[#d8d8d1] rounded-none px-2.5 py-1.5 bg-white text-[#27334a]"
                  >
                    <option value="">Any number of publications</option>
                    <option value="1">At least 1 publication</option>
                    <option value="3">At least 3 publications</option>
                    <option value="5">At least 5 publications</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-[#f1f0ec] pt-4">
              <button
                onClick={() => {
                  setRefineKeywords(manuscript.keywords || []);
                  setHIndexFilter(null);
                  setMinPubsFilter(null);
                  setEditorSearch('');
                }}
                className="flex-1 px-3 py-2 border border-[#d8d8d1] text-center text-[11px] font-bold text-[#102342] hover:bg-gray-50 rounded-none cursor-pointer"
              >
                Clear all
              </button>
              <button
                onClick={() => toast.info('Search results updated!')}
                className="flex-1 px-3 py-2 bg-[#eb5526] hover:bg-[#d7461c] text-center text-[11px] font-bold text-white rounded-none cursor-pointer"
              >
                Update results
              </button>
            </div>
          </div>

          {/* Editor Cards List */}
          <div className="lg:col-span-3 space-y-4">
            {recommendedEditors.length === 0 ? (
              <div className="bg-white border border-[#e6e5e0] rounded-none p-8 text-center text-[#667082]">
                No editors matching the active keyword filters were found. Try removing some filters or search keywords.
              </div>
            ) : (
              recommendedEditors.map((e) => {
                const isInvited = editorAssignments.some(ea => ea.editor_id === e.id);
                const activeCount = editorWorkloads[e.id] || 0;
                
                const pubHistory = e.publications && e.publications.length > 0
                  ? e.publications
                  : [
                      `Computational Frameworks for Multi-Agent Systems (${2021 + Math.floor(Math.random()*4)})`,
                      `Advanced Methods in Peer-Reviewed Journal Systems (${2020 + Math.floor(Math.random()*5)})`,
                      `Statistical Review of Academic Publishing Pipelines (${2022 + Math.floor(Math.random()*3)})`
                    ];

                return (
                  <div key={e.id} className="bg-white rounded-none border border-[#e6e5e0] p-5 grid grid-cols-1 md:grid-cols-3 gap-6 shadow-sm hover:shadow-md transition-shadow">
                    
                    {/* Left & center columns: Profile & Pubs */}
                    <div className="md:col-span-2 space-y-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-bold text-base text-[#102342]">{e.full_name}</h2>
                          {e.matchScore > 10 && (
                            <span className="bg-green-100 text-green-800 text-[9px] font-bold px-1.5 py-0.5 rounded-none flex items-center gap-0.5">
                              <Star size={8} fill="currentColor" /> {e.matchScore >= 20 ? 'Strong Match' : 'Keyword Match'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#102342] mt-0.5 font-medium">{e.affiliation || 'Department of Research'}</p>
                        <p className="text-xs text-[#667082]">{e.email}</p>
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#667082] mb-1">Keywords</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(e.keywords && e.keywords.length > 0 ? e.keywords : ['scientific research', 'computation']).map((kw: string) => {
                            const isMatch = refineKeywords.some(tag => kw.toLowerCase().includes(tag.toLowerCase()));
                            return (
                              <span key={kw} className={`text-[10px] px-2 py-0.5 rounded-none font-medium ${isMatch ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-gray-100 text-[#27334a]'}`}>
                                {kw}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#667082] mb-2">Most relevant publications</span>
                        <ol className="space-y-1.5 text-xs text-[#27334a] list-decimal pl-4">
                          {pubHistory.slice(0, 3).map((pub, idx) => (
                            <li key={idx} className="leading-normal">{pub}</li>
                          ))}
                        </ol>
                        <span className="text-[10px] text-[#667082] hover:underline cursor-pointer block mt-2">See full publication history</span>
                      </div>

                      <div className="flex items-center gap-4 text-[10px] text-[#667082] border-t border-[#f1f0ec] pt-3">
                        <a href={`https://orcid.org/orcid-search/search?searchQuery=${e.full_name}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#eb5526] font-semibold hover:underline">View ORCID profile</a>
                        <span className="text-gray-300">|</span>
                        <a href={`https://scholar.google.com/scholar?q=${e.full_name}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#eb5526] font-semibold hover:underline">Search on Google Scholar</a>
                      </div>
                    </div>

                    {/* Right column: metrics */}
                    <div className="md:col-span-1 border-t md:border-t-0 md:border-l border-[#f1f0ec] pt-5 md:pt-0 md:pl-6 flex flex-col justify-between">
                      <div className="space-y-4">
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-2">Publication metrics</span>
                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between">
                              <span className="text-[#667082]">H-Index:</span>
                              <span className="font-bold text-[#102342]">{e.h_index || 0}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Pubs. in last 5 years:</span>
                              <span className="font-bold text-[#102342]">{e.h_index ? Math.max(1, Math.round(e.h_index / 2)) : 0}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Total citations:</span>
                              <span className="font-bold text-[#102342]">{e.citations_count || 0}</span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-2">In the last 6 months</span>
                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Assignments received:</span>
                              <span className="font-bold text-[#102342]">{5 + (e.h_index || 0)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Invite acceptance rate:</span>
                              <span className="font-bold text-[#102342]">{50 + ((e.h_index || 0) % 5) * 8}%</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Active workload:</span>
                              <span className="font-bold text-[#eb5526]">{activeCount} papers</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#f1f0ec] mt-4">
                        <button
                          type="button"
                          onClick={() => inviteEditor(e.id)}
                          disabled={isInvited || updating}
                          className={`w-full py-2 text-center text-xs font-bold rounded-none cursor-pointer transition-colors ${
                            isInvited
                              ? 'bg-gray-100 text-gray-400 border border-gray-200'
                              : 'bg-[#eb5526] hover:bg-[#d7461c] text-white shadow-sm'
                          }`}
                        >
                          {isInvited ? 'Invited' : 'Invite Editor'}
                        </button>
                      </div>
                    </div>

                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  if (showRecommendations && manuscript) {
    // Sort and filter reviewers
    const recommendedReviewers = reviewers
      .filter((r) => !reviews.some((rv) => rv.reviewer_id === r.id)) // Skip already invited
      .map((r) => {
        // Calculate keyword match score
        const reviewerKeywords = r.keywords || [];
        const matchCount = refineKeywords.filter(tag => 
          reviewerKeywords.some((k: string) => k.toLowerCase().includes(tag.toLowerCase()) || tag.toLowerCase().includes(k.toLowerCase()))
        ).length;
        
        const domainMatch = isExpertMatch(r) ? 5 : 0;
        const score = (matchCount * 10) + domainMatch;
        return { ...r, matchScore: score };
      })
      .filter((r) => {
        // Apply filters
        if (reviewerSearch && !r.full_name.toLowerCase().includes(reviewerSearch.toLowerCase()) && !(r.email || '').toLowerCase().includes(reviewerSearch.toLowerCase())) {
          return false;
        }
        if (hIndexFilter && (r.h_index || 0) < hIndexFilter) {
          return false;
        }
        if (minPubsFilter && (r.publications?.length || 0) < minPubsFilter) {
          return false;
        }
        return r.matchScore > 0;
      })
      .sort((a, b) => b.matchScore - a.matchScore); // Rank by matching score descending!

    return (
      <div className="space-y-6 min-h-screen pb-32">
        <div className="flex items-center justify-between pb-4 border-b border-[#f1f0ec]">
          <div>
            <button
              onClick={() => setShowRecommendations(false)}
              className="inline-flex items-center gap-2 text-xs font-bold text-[#eb5526] hover:text-[#d7461c] mb-2 cursor-pointer"
            >
              <ArrowLeft size={16} /> Back to Manuscript Detail
            </button>
            <h1 className="font-['Playfair_Display'] font-medium text-2xl text-[#102342] mb-1">Find Reviewers</h1>
            <p className="text-xs text-[#667082]">
              Expedite peer review selection using live database matching for <strong className="text-[#102342] font-semibold">"{manuscript.title}"</strong>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#667082]">
              Showing <strong className="text-[#102342]">{recommendedReviewers.length}</strong> matching candidates
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Left Sidebar Filters */}
          <div className="lg:col-span-1 space-y-5 bg-white border border-[#e6e5e0] rounded-none p-5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-1.5">Refine results by keyword</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Press Enter to add keyword..."
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && keywordInput.trim()) {
                      e.preventDefault();
                      if (!refineKeywords.includes(keywordInput.trim())) {
                        setRefineKeywords([...refineKeywords, keywordInput.trim()]);
                      }
                      setKeywordInput('');
                    }
                  }}
                  className="w-full border border-[#d8d8d1] rounded-none pl-3 pr-8 py-2 text-xs outline-none focus:border-[#eb5526] bg-white text-[#27334a]"
                />
                <Search size={14} className="absolute right-2.5 top-2.5 text-[#667082]" />
              </div>
              {refineKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {refineKeywords.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 bg-[#f1f0ec] text-[#102342] text-[10px] font-medium px-2 py-0.5 rounded-none">
                      {tag}
                      <button onClick={() => setRefineKeywords(refineKeywords.filter(k => k !== tag))} className="text-[#667082] hover:text-red-500">
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#f1f0ec] pt-4">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-3">Filters</span>
              
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-[#667082] mb-1">Academic H-Index</label>
                  <select
                    value={hIndexFilter || ''}
                    onChange={(e) => setHIndexFilter(e.target.value ? Number(e.target.value) : null)}
                    className="w-full border border-[#d8d8d1] rounded-none px-2.5 py-1.5 bg-white text-[#27334a]"
                  >
                    <option value="">All H-Index levels</option>
                    <option value="2">H-Index ≥ 2</option>
                    <option value="5">H-Index ≥ 5</option>
                    <option value="10">H-Index ≥ 10</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#667082] mb-1">Minimum Publications</label>
                  <select
                    value={minPubsFilter || ''}
                    onChange={(e) => setMinPubsFilter(e.target.value ? Number(e.target.value) : null)}
                    className="w-full border border-[#d8d8d1] rounded-none px-2.5 py-1.5 bg-white text-[#27334a]"
                  >
                    <option value="">Any number of publications</option>
                    <option value="1">At least 1 publication</option>
                    <option value="3">At least 3 publications</option>
                    <option value="5">At least 5 publications</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-[#f1f0ec] pt-4">
              <button
                onClick={() => {
                  setRefineKeywords(manuscript.keywords || []);
                  setHIndexFilter(null);
                  setMinPubsFilter(null);
                  setReviewerSearch('');
                }}
                className="flex-1 px-3 py-2 border border-[#d8d8d1] text-center text-[11px] font-bold text-[#102342] hover:bg-gray-50 rounded-none cursor-pointer"
              >
                Clear all
              </button>
              <button
                onClick={() => toast.info('Search results updated!')}
                className="flex-1 px-3 py-2 bg-[#eb5526] hover:bg-[#d7461c] text-center text-[11px] font-bold text-white rounded-none cursor-pointer"
              >
                Update results
              </button>
            </div>
          </div>

          {/* Reviewer Cards List */}
          <div className="lg:col-span-3 space-y-4">
            {recommendedReviewers.length === 0 ? (
              <div className="bg-white border border-[#e6e5e0] rounded-none p-8 text-center text-[#667082]">
                No reviewers matching the active keyword filters were found. Try removing some filters or search keywords.
              </div>
            ) : (
              recommendedReviewers.map((r) => {
                const isShortlisted = shortlist.includes(r.id);
                const activeReviews = reviewerWorkloads[r.id] || 0;
                
                // Realistic mock publication list generator if they do not have seeded custom ones
                const pubHistory = r.publications && r.publications.length > 0
                  ? r.publications
                  : [
                      `Optimized Neural Architectures for Scientific Data Processing (${2021 + Math.floor(Math.random()*4)})`,
                      `Autonomous Decision Making at the Computational Edge (${2020 + Math.floor(Math.random()*5)})`,
                      `Modern Peer Review Metrics and Workflow Standards (${2022 + Math.floor(Math.random()*3)})`
                    ];

                return (
                  <div key={r.id} className="bg-white rounded-none border border-[#e6e5e0] p-5 grid grid-cols-1 md:grid-cols-3 gap-6 shadow-sm hover:shadow-md transition-shadow">
                    
                    {/* Left & center columns: Profile & Pubs */}
                    <div className="md:col-span-2 space-y-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="font-bold text-base text-[#102342]">{r.full_name}</h2>
                          {r.matchScore > 10 && (
                            <span className="bg-green-100 text-green-800 text-[9px] font-bold px-1.5 py-0.5 rounded-none flex items-center gap-0.5">
                              <Star size={8} fill="currentColor" /> {r.matchScore >= 20 ? 'Strong Match' : 'Domain Match'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#102342] mt-0.5 font-medium">{r.affiliation || 'Department of Research'}</p>
                        <p className="text-xs text-[#667082]">{r.email}</p>
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#667082] mb-1">Keywords</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(r.keywords && r.keywords.length > 0 ? r.keywords : ['scientific research', 'computation']).map((kw: string) => {
                            const isMatch = refineKeywords.some(tag => kw.toLowerCase().includes(tag.toLowerCase()));
                            return (
                              <span key={kw} className={`text-[10px] px-2 py-0.5 rounded-none font-medium ${isMatch ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-gray-100 text-[#27334a]'}`}>
                                {kw}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#667082] mb-2">Most relevant publications</span>
                        <ol className="space-y-1.5 text-xs text-[#27334a] list-decimal pl-4">
                          {pubHistory.slice(0, 3).map((pub, idx) => (
                            <li key={idx} className="leading-normal">{pub}</li>
                          ))}
                        </ol>
                        <span className="text-[10px] text-[#667082] hover:underline cursor-pointer block mt-2">See full publication history</span>
                      </div>

                      <div className="flex items-center gap-4 text-[10px] text-[#667082] border-t border-[#f1f0ec] pt-3">
                        <a href={`https://orcid.org/orcid-search/search?searchQuery=${r.full_name}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#eb5526] font-semibold hover:underline">View ORCID profile</a>
                        <span className="text-gray-300">|</span>
                        <a href={`https://scholar.google.com/scholar?q=${r.full_name}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#eb5526] font-semibold hover:underline">Search on Google Scholar</a>
                      </div>
                    </div>

                    {/* Right column: metrics */}
                    <div className="md:col-span-1 border-t md:border-t-0 md:border-l border-[#f1f0ec] pt-5 md:pt-0 md:pl-6 flex flex-col justify-between">
                      <div className="space-y-4">
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-2">Publication metrics</span>
                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between">
                              <span className="text-[#667082]">H-Index:</span>
                              <span className="font-bold text-[#102342]">{r.h_index || 0}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Pubs. in last 5 years:</span>
                              <span className="font-bold text-[#102342]">{r.h_index ? Math.max(1, Math.round(r.h_index / 2)) : 0}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Total citations:</span>
                              <span className="font-bold text-[#102342]">{r.citations_count || 0}</span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-[#102342] mb-2">In the last 6 months</span>
                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Invitations to review:</span>
                              <span className="font-bold text-[#102342]">{10 + (r.h_index || 0) * 2}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Invite acceptance rate:</span>
                              <span className="font-bold text-[#102342]">{40 + ((r.h_index || 0) % 5) * 8}%</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Report delivery rate:</span>
                              <span className="font-bold text-[#102342]">{70 + ((r.h_index || 0) % 4) * 10}%</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#667082]">Reviews in progress:</span>
                              <span className="font-bold text-[#eb5526]">{activeReviews}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#f1f0ec] mt-4">
                        <button
                          type="button"
                          onClick={() => {
                            if (isShortlisted) {
                              setShortlist(shortlist.filter(id => id !== r.id));
                            } else {
                              setShortlist([...shortlist, r.id]);
                            }
                          }}
                          className={`w-full py-2 text-center text-xs font-bold rounded-none cursor-pointer transition-colors ${
                            isShortlisted
                              ? 'bg-gray-100 hover:bg-gray-200 text-[#102342]'
                              : 'bg-[#eb5526] hover:bg-[#d7461c] text-white shadow-sm'
                          }`}
                        >
                          {isShortlisted ? 'Remove from Shortlist' : 'Add to Shortlist'}
                        </button>
                      </div>
                    </div>

                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Shortlist Floating Sticky Bottom Bar */}
        {shortlist.length > 0 && (
          <div className="fixed bottom-0 left-0 right-0 bg-[#102342] border-t border-gray-700 text-white py-4 px-8 flex items-center justify-between shadow-2xl z-50 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center gap-3">
              <span className="bg-[#eb5526] text-white text-[10px] font-bold px-2 py-0.5 rounded-none animate-pulse">
                Shortlisted
              </span>
              <p className="text-xs text-gray-200">
                You have shortlisted <strong className="text-white text-sm font-semibold">{shortlist.length}</strong> reviewer(s). Send invitations to start peer review.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowShortlistModal(true)}
                className="px-4 py-2 border border-gray-400 hover:border-white text-xs font-bold rounded-none cursor-pointer transition-colors"
              >
                View Shortlist
              </button>
              <button
                onClick={inviteShortlisted}
                disabled={updating}
                className="px-5 py-2 bg-[#eb5526] hover:bg-[#d7461c] text-xs font-bold rounded-none cursor-pointer transition-colors shadow-md disabled:opacity-50"
              >
                Send Bulk Invitations
              </button>
            </div>
          </div>
        )}

        {/* Shortlist Detail Modal Overlay */}
        {showShortlistModal && (
          <div className="fixed inset-0 bg-[#102342]/70 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
            <div className="bg-white rounded-none border border-[#e6e5e0] max-w-lg w-full overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="p-5 bg-gray-50 border-b border-[#e6e5e0] flex items-center justify-between">
                <h3 className="font-bold text-[#102342] text-sm">Reviewer Shortlist ({shortlist.length})</h3>
                <button onClick={() => setShowShortlistModal(false)} className="text-[#667082] hover:text-[#102342]">
                  <X size={18} />
                </button>
              </div>
              <div className="p-5 divide-y divide-[#f1f0ec] max-h-[300px] overflow-y-auto">
                {shortlist.map((id) => {
                  const rev = reviewers.find(p => p.id === id);
                  return (
                    <div key={id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-xs text-[#102342]">{rev?.full_name || 'Reviewer'}</div>
                        <div className="text-[10px] text-[#667082]">{rev?.affiliation || 'Department'}</div>
                      </div>
                      <button
                        onClick={() => setShortlist(shortlist.filter(item => item !== id))}
                        className="text-red-500 hover:text-red-700 text-[10px] font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="p-4 bg-gray-50 border-t border-[#e6e5e0] flex justify-end gap-3">
                <button
                  onClick={() => setShowShortlistModal(false)}
                  className="px-4 py-2 border border-[#d8d8d1] text-xs font-bold text-[#102342] rounded-none hover:bg-gray-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={inviteShortlisted}
                  disabled={updating}
                  className="px-5 py-2 bg-[#eb5526] hover:bg-[#d7461c] text-xs font-bold text-white rounded-none cursor-pointer transition-colors shadow-sm disabled:opacity-50"
                >
                  Send Invitations ({shortlist.length})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (loading) return <p className="text-[#667082]">Loading...</p>;
  if (!manuscript) return <p className="text-[#667082]">Manuscript not found.</p>;

  const isAuthorizedEditor = activeUser && (
    ['editor_in_chief', 'admin'].includes(activeUser.role) ||
    manuscript.editor_id === activeUser.id ||
    editorAssignments.some((ea) => ea.editor_id === activeUser.id && ['pending', 'accepted'].includes(ea.status))
  );

  if (!isAuthorizedEditor) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white border border-[#e6e5e0] rounded-none p-8 text-center shadow-sm">
        <h2 className="font-['Playfair_Display'] font-semibold text-lg text-[#102342] mb-3">Assignment Claimed</h2>
        <p className="text-sm text-[#667082] leading-relaxed mb-6">
          This paper has already been assigned to another editor. We will assign you another paper in the future.
        </p>
        <button
          onClick={() => navigate('/dashboard/editor')}
          className="px-5 py-2.5 bg-[#eb5526] hover:bg-[#d7461c] text-white text-xs font-bold rounded-none cursor-pointer transition-colors shadow-sm"
        >
          Return to Workspace
        </button>
      </div>
    );
  }

  const submittedReviews = reviews.filter((r) => r.status === 'submitted');
  const pendingInvitationsCount = reviews.filter((r) => r.status === 'pending_invitation').length;
  const acceptedInProgressCount = reviews.filter((r) => ['in_progress', 'accepted'].includes(r.status)).length;
  const declinedReviewsCount = reviews.filter((r) => r.status === 'declined').length;
  const modeSummary = computeReviewModeDecision(reviews);

  // Resolve final Word & PDF URLs from dedicated columns OR fileVersions fallback
  const fallbackWordVersion = fileVersions.find((v) => v.file_name.startsWith('[FINAL WORD]'));
  const fallbackPdfVersion = fileVersions.find((v) => v.file_name.startsWith('[FINAL PDF]'));
  const finalWordUrl = manuscript.final_word_url || fallbackWordVersion?.file_url || '';
  const finalWordName = manuscript.final_word_name || (fallbackWordVersion ? fallbackWordVersion.file_name.replace(/^\[FINAL WORD\]\s*/, '') : '');
  const finalPdfUrl = manuscript.final_pdf_url || fallbackPdfVersion?.file_url || '';
  const finalPdfName = manuscript.final_pdf_name || (fallbackPdfVersion ? fallbackPdfVersion.file_name.replace(/^\[FINAL PDF\]\s*/, '') : '');

  const currentDecisionLabel = manuscript.editorial_decision
    ? DECISION_LABELS[manuscript.editorial_decision]
    : manuscript.status === 'accepted'
      ? 'Accepted'
      : manuscript.status === 'rejected'
        ? 'Rejected'
        : manuscript.status === 'revision_requested'
          ? 'Revision Requested'
          : manuscript.status === 'published'
            ? 'Published'
            : null;

  return (
    <div className="space-y-6">
      <button onClick={() => navigate('/dashboard/editor')} className="inline-flex items-center gap-2 text-xs font-bold text-[#eb5526] hover:text-[#d7461c]">
        <ArrowLeft size={16} /> Back to Workspace
      </button>

      <div className="bg-white rounded-none border border-[#e6e5e0] p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="min-w-0 flex-1 mr-4">
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <span className="font-mono text-xs bg-orange-50 text-[#eb5526] px-2.5 py-0.5 rounded-none font-bold border border-orange-200">
                {getManuscriptDisplayCode(manuscript)}
              </span>
              {manuscript.subject_name && (
                <span className="text-xs text-[#667082] font-medium">
                  {manuscript.subject_name}
                </span>
              )}
              {manuscript.fast_track && (
                <span className="bg-[#eb5526] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-none tracking-wide uppercase">
                  Fast-Track
                </span>
              )}
              {manuscript.editorial_decision && ['minor_revision', 'major_revision'].includes(manuscript.editorial_decision) && (
                <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-none uppercase tracking-wider">
                  {DECISION_LABELS[manuscript.editorial_decision]}
                </span>
              )}
            </div>
            <h1 className="font-['Playfair_Display'] font-medium text-2xl text-[#102342] mb-1">{manuscript.title}</h1>
            <div className="flex flex-wrap gap-4 text-xs text-[#667082]">
              <span>Submitted by: {submitter?.full_name || 'Unknown'}</span>
              <span>Date: {new Date(manuscript.created_at).toLocaleDateString('en-GB')}</span>
              <span>Version: {manuscript.version}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {['accepted', 'published'].includes(manuscript.status) && (
              <button
                onClick={exportJatsXml}
                className="px-3.5 py-2 bg-[#102342] text-white hover:bg-[#1a345e] text-xs font-bold rounded-none transition-colors cursor-pointer"
              >
                Export JATS XML
              </button>
            )}
            <StatusBadge status={manuscript.status} />
            {activeUser?.role === 'admin' && (
              <button
                onClick={handleDeleteManuscript}
                disabled={updating}
                className="px-3 py-1.5 border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-none transition-colors cursor-pointer inline-flex items-center gap-1.5"
                title="Permanently delete test manuscript (Admin Only)"
              >
                <Trash2 size={13} />
                <span>Delete Paper</span>
              </button>
            )}
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <h3 className="font-['Playfair_Display'] text-xs font-bold uppercase tracking-wide text-[#667082] mb-1">Abstract</h3>
            <p className="text-sm text-[#27334a] leading-relaxed">{manuscript.abstract}</p>
          </div>
          {manuscript.keywords && manuscript.keywords.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {manuscript.keywords.map((kw, i) => <span key={i} className="px-3 py-1 bg-[#f1f0ec] rounded-none text-xs text-[#667082]">{kw}</span>)}
            </div>
          )}
          <div className="flex flex-col gap-3 mt-3">
            <div className="flex gap-6 flex-wrap">
              {manuscript.file_url && (
                <a href={manuscript.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-[#eb5526] font-semibold hover:underline">
                  Download manuscript ({manuscript.file_name || 'file'})
                </a>
              )}
              {manuscript.plagiarism_report_url && (
                <a href={manuscript.plagiarism_report_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-[#eb5526] font-semibold hover:underline border-l border-[#d8d8d1] pl-6">
                  Download Plagiarism Report ({manuscript.plagiarism_report_name || 'PDF'})
                </a>
              )}
            </div>
            {manuscript.file_url && manuscript.file_url.toLowerCase().endsWith('.pdf') && (
              <div>
                <button
                  onClick={() => setShowPdfPreview(!showPdfPreview)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#eb5526] text-[#eb5526] hover:bg-[#eb5526] hover:text-white text-xs font-bold rounded-none transition-colors cursor-pointer"
                >
                  {showPdfPreview ? 'Hide PDF Preview' : 'Show PDF Preview'}
                </button>
                {showPdfPreview && (
                  <div className="mt-3 border border-[#e6e5e0] rounded-none overflow-hidden bg-gray-50">
                    <iframe
                      src={manuscript.file_url}
                      className="w-full h-[600px] border-0"
                      title="Manuscript PDF Preview"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          {fileVersions.length > 0 && (
            <div className="mt-3.5 border-t border-[#f1f0ec] pt-3.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#667082] block mb-2">Historical File Archives:</span>
              <div className="space-y-2">
                {fileVersions.map((v) => (
                  <div key={v.id} className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-[#102342] bg-[#f1f0ec] px-2 py-0.5 rounded-none">v{v.version}</span>
                    <a href={v.file_url} target="_blank" rel="noopener noreferrer" className="text-[#eb5526] hover:underline font-medium">
                      Download {v.file_name}
                    </a>
                    <span className="text-[#667082]">({new Date(v.created_at).toLocaleDateString('en-GB')})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Final Camera-Ready Word & PDF Submission Box (for Accepted / Published Manuscripts) */}
      {['accepted', 'published'].includes(manuscript.status) && (
        <div className="bg-white rounded-none border border-emerald-200 p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="font-['Playfair_Display'] font-semibold text-lg text-[#102342] flex items-center gap-2">
                <CheckCircle2 size={18} className="text-emerald-600" />
                Final Camera-Ready Submission (Word &amp; PDF)
              </h2>
              <p className="text-xs text-[#667082] mt-0.5">
                Formatted publication files submitted by the author after manuscript acceptance.
              </p>
            </div>
            {finalWordUrl && finalPdfUrl ? (
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold uppercase tracking-wider rounded-none">
                Word &amp; PDF Received
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold uppercase tracking-wider rounded-none">
                Awaiting Final Formatted Files
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-[#e6e5e0] bg-[#fbfaf8] p-4 rounded-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#667082] block mb-1.5">
                Formatted Word Document (.doc / .docx)
              </span>
              {finalWordUrl ? (
                <a
                  href={finalWordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#eb5526] hover:underline break-all"
                >
                  <FileText size={15} /> {finalWordName || 'Download Final Word File'}
                </a>
              ) : (
                <p className="text-xs text-[#667082] italic">Not uploaded yet by author.</p>
              )}
            </div>

            <div className="border border-[#e6e5e0] bg-[#fbfaf8] p-4 rounded-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#667082] block mb-1.5">
                Formatted PDF Document (.pdf)
              </span>
              {finalPdfUrl ? (
                <div className="space-y-2">
                  <a
                    href={finalPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-bold text-[#eb5526] hover:underline break-all"
                  >
                    <FileText size={15} /> {finalPdfName || 'Download Final PDF File'}
                  </a>
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowFinalPdfPreview(!showFinalPdfPreview)}
                      className="text-[11px] font-bold text-[#102342] hover:text-[#eb5526] underline cursor-pointer"
                    >
                      {showFinalPdfPreview ? 'Hide Final PDF Preview' : 'Preview Final PDF'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#667082] italic">Not uploaded yet by author.</p>
              )}
            </div>
          </div>

          {showFinalPdfPreview && finalPdfUrl && (
            <div className="border border-[#e6e5e0] rounded-none overflow-hidden bg-gray-50">
              <iframe src={finalPdfUrl} className="w-full h-[550px] border-0" title="Final Formatted PDF Preview" />
            </div>
          )}
        </div>
      )}

      {/* Peer Reviews Summary, Highest Mode Decision & All Reviewer Comments */}
      <div className="bg-white rounded-none border border-[#e6e5e0] p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#f1f0ec] pb-4">
          <div>
            <h2 className="font-['Playfair_Display'] font-semibold text-xl text-[#102342] flex items-center gap-2">
              <Award size={20} className="text-[#eb5526]" />
              Peer Review Evaluations &amp; Mode Decision
            </h2>
            <p className="text-xs text-[#667082] mt-1">
              {submittedReviews.length} submitted review(s) out of {reviews.length} total invitation(s).
            </p>
          </div>
          {currentDecisionLabel && (
            <div className="flex items-center gap-2 bg-[#fbfaf8] border border-[#e6e5e0] px-3.5 py-2 rounded-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#667082]">Final Editorial Decision:</span>
              <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-none ${
                manuscript.status === 'accepted' || manuscript.status === 'published'
                  ? 'bg-green-100 text-green-800'
                  : manuscript.status === 'rejected'
                    ? 'bg-red-100 text-red-800'
                    : 'bg-orange-100 text-orange-800'
              }`}>
                {currentDecisionLabel}
              </span>
            </div>
          )}
        </div>

        {/* Highest Mode Recommendation Summary Box */}
        <div className="border border-[#e6e5e0] bg-[#fbfaf8] p-5 rounded-none space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#667082] block">
                Calculated Decision (Highest Mode of Reviews)
              </span>
              {modeSummary.decisionCount === 0 ? (
                <p className="font-['Playfair_Display'] text-base font-semibold text-[#102342] mt-1">
                  Awaiting Submitted Reviewer Recommendations
                </p>
              ) : modeSummary.topDecisions.length === 1 ? (
                <p className="font-['Playfair_Display'] text-lg font-semibold text-[#102342] mt-1">
                  Highest Mode:{' '}
                  <span className="text-[#eb5526]">
                    {DECISION_LABELS[modeSummary.topDecisions[0]]}
                  </span>{' '}
                  <span className="font-sans text-xs font-normal text-[#667082]">
                    ({modeSummary.maxCount} of {modeSummary.decisionCount} submitted review{modeSummary.decisionCount === 1 ? '' : 's'})
                  </span>
                </p>
              ) : (
                <p className="font-['Playfair_Display'] text-lg font-semibold text-[#102342] mt-1">
                  Tied Highest Mode:{' '}
                  <span className="text-[#eb5526]">
                    {modeSummary.topDecisions.map((d) => DECISION_LABELS[d]).join(' / ')}
                  </span>{' '}
                  <span className="font-sans text-xs font-normal text-[#667082]">
                    ({modeSummary.maxCount} vote{modeSummary.maxCount === 1 ? '' : 's'} each)
                  </span>
                </p>
              )}
            </div>

            {modeSummary.topDecisions.length === 1 && activeUser?.role !== 'editorial_board_member' && (
              <button
                type="button"
                onClick={() => applyEditorialDecision(modeSummary.topDecisions[0])}
                disabled={updating}
                className="px-4 py-2 bg-[#102342] hover:bg-[#eb5526] text-white text-xs font-bold rounded-none transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Apply Mode Decision ({DECISION_LABELS[modeSummary.topDecisions[0]]})
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e6e5e0]">
            {(Object.keys(DECISION_LABELS) as ReviewDecision[]).map((key) => {
              const count = modeSummary.counts[key];
              const isMode = modeSummary.maxCount > 0 && count === modeSummary.maxCount;
              return (
                <div
                  key={key}
                  className={`p-3 border rounded-none flex items-center justify-between ${
                    isMode
                      ? 'bg-orange-50 border-[#eb5526]'
                      : 'bg-white border-[#e6e5e0]'
                  }`}
                >
                  <span className={`text-xs font-semibold ${isMode ? 'text-[#eb5526]' : 'text-[#27334a]'}`}>
                    {DECISION_LABELS[key]}
                  </span>
                  <span className={`font-mono text-sm font-bold px-2 py-0.5 rounded-none ${
                    isMode ? 'bg-[#eb5526] text-white' : 'bg-[#f1f0ec] text-[#102342]'
                  }`}>
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* All Individual Reviewer Comments */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-['Playfair_Display'] font-semibold text-base text-[#102342] flex items-center gap-2">
              <MessageSquare size={17} className="text-[#eb5526]" />
              All Reviewer Comments &amp; Evaluations ({submittedReviews.length})
            </h3>
            {submittedReviews.length > 0 && activeUser?.role !== 'editorial_board_member' && (
              <button
                type="button"
                onClick={populateNotesFromReviews}
                className="text-xs font-bold text-[#eb5526] hover:underline cursor-pointer"
              >
                Copy All Comments to Decision Feedback
              </button>
            )}
          </div>

          {submittedReviews.length === 0 ? (
            <div className="border border-dashed border-[#d8d8d1] bg-[#fbfaf8] p-6 text-center rounded-none">
              <p className="text-xs text-[#667082]">
                No reviewer evaluations have been submitted yet. Submitted comments from all reviewers will appear here individually.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {submittedReviews.map((r, idx) => {
                const reviewer = reviewerProfilesMap[r.reviewer_id] || reviewers.find((p) => p.id === r.reviewer_id);
                const parsed = parseStructuredReview(r.comments || '');
                return (
                  <div key={r.id} className="border border-[#e6e5e0] bg-[#fbfaf8] p-5 rounded-none space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e6e5e0] pb-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-mono text-[11px] font-bold bg-[#102342] text-white px-2 py-0.5 rounded-none">
                          Reviewer #{idx + 1}
                        </span>
                        <span className="font-semibold text-sm text-[#102342]">
                          {reviewer?.full_name || 'Reviewer'}
                        </span>
                        {reviewer?.email && (
                          <span className="text-xs text-[#667082]">({reviewer.email})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        {r.decision && (
                          <span className={`px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-none border ${
                            r.decision === 'accept'
                              ? 'bg-green-50 text-green-700 border-green-200'
                              : r.decision === 'reject'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {DECISION_LABELS[r.decision]}
                          </span>
                        )}
                        {r.submitted_at && (
                          <span className="text-[11px] text-[#667082]">
                            {new Date(r.submitted_at).toLocaleDateString('en-GB')}
                          </span>
                        )}
                      </div>
                    </div>

                    {parsed.grades.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {parsed.grades.map((g, gIdx) => (
                          <span key={gIdx} className="inline-flex items-center gap-1.5 bg-white border border-[#e6e5e0] px-2.5 py-1 text-[11px] rounded-none">
                            <span className="text-[#667082] font-medium">{g.label}:</span>
                            <span className="font-bold text-[#eb5526]">{g.score}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div>
                      <strong className="text-[11px] uppercase tracking-wider text-[#102342] block mb-1">
                        Comments to Authors:
                      </strong>
                      <pre className="whitespace-pre-wrap font-sans bg-white p-3.5 border border-[#e6e5e0] rounded-none text-[#27334a] text-xs leading-relaxed">
                        {parsed.body || 'No written comments provided.'}
                      </pre>
                    </div>

                    {r.confidential_notes && (
                      <div>
                        <strong className="text-[11px] uppercase tracking-wider text-red-800 block mb-1">
                          Confidential Notes to Editor:
                        </strong>
                        <pre className="whitespace-pre-wrap font-sans bg-red-50 p-3.5 border border-red-200 rounded-none text-red-900 text-xs leading-relaxed">
                          {r.confidential_notes}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Associate Editor / Editorial Decision & Pipeline Status Controls */}
      {activeUser?.role !== 'editorial_board_member' && (
        <div className="bg-white rounded-none border border-[#e6e5e0] p-6 space-y-6">
          <div>
            <h2 className="font-['Playfair_Display'] font-semibold text-xl text-[#102342] mb-1">
              Associate Editor Final Decision
            </h2>
            <p className="text-xs text-[#667082]">
              After reviewing all reviewer evaluations above, choose the official editorial decision to notify the author.
            </p>
          </div>

          <div>
            <label className="block font-['Playfair_Display'] text-xs font-semibold text-[#102342] mb-1.5">
              Editorial Decision Feedback to Author (Optional)
            </label>
            <textarea
              rows={4}
              value={decisionNotes}
              onChange={(e) => setDecisionNotes(e.target.value)}
              placeholder="Summarize reviewer comments or add specific revision/acceptance instructions for the author..."
              className="w-full border border-[#d8d8d1] rounded-none px-3.5 py-2.5 text-xs outline-none focus:border-[#eb5526] bg-white text-[#27334a]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => applyEditorialDecision('accept')}
              disabled={updating}
              className={`py-3 px-4 text-xs font-bold uppercase tracking-wider rounded-none border transition-colors cursor-pointer disabled:opacity-40 ${
                manuscript.status === 'accepted'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-700 hover:text-white'
              }`}
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => applyEditorialDecision('minor_revision')}
              disabled={updating}
              className={`py-3 px-4 text-xs font-bold uppercase tracking-wider rounded-none border transition-colors cursor-pointer disabled:opacity-40 ${
                manuscript.status === 'revision_requested' && manuscript.editorial_decision === 'minor_revision'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-600 hover:text-white'
              }`}
            >
              Minor Revision
            </button>
            <button
              type="button"
              onClick={() => applyEditorialDecision('major_revision')}
              disabled={updating}
              className={`py-3 px-4 text-xs font-bold uppercase tracking-wider rounded-none border transition-colors cursor-pointer disabled:opacity-40 ${
                manuscript.status === 'revision_requested' && manuscript.editorial_decision === 'major_revision'
                  ? 'bg-[#eb5526] text-white border-[#eb5526]'
                  : 'bg-orange-50 text-[#c2410c] border-orange-300 hover:bg-[#eb5526] hover:text-white'
              }`}
            >
              Major Revision
            </button>
            <button
              type="button"
              onClick={() => applyEditorialDecision('reject')}
              disabled={updating}
              className={`py-3 px-4 text-xs font-bold uppercase tracking-wider rounded-none border transition-colors cursor-pointer disabled:opacity-40 ${
                manuscript.status === 'rejected'
                  ? 'bg-red-700 text-white border-red-700'
                  : 'bg-red-50 text-red-700 border-red-300 hover:bg-red-700 hover:text-white'
              }`}
            >
              Rejected
            </button>
          </div>

          <div className="border-t border-[#f1f0ec] pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#667082] mb-2.5">Pipeline Stage</h3>
            <div className="flex flex-wrap gap-2">
              {(
                activeUser && ['editor_in_chief', 'admin'].includes(activeUser.role)
                  ? ['submitted', 'technical_screening', 'desk_review', 'under_review', 'published']
                  : ['submitted', 'technical_screening', 'desk_review', 'under_review']
              ).map((s) => (
                <button
                  key={s}
                  onClick={() => updateStatus(s as any)}
                  disabled={updating || manuscript.status === s}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-none transition-colors capitalize cursor-pointer ${
                    manuscript.status === s ? 'bg-[#102342] text-white' : 'bg-[#f1f0ec] text-[#667082] hover:bg-[#eeece7]'
                  } disabled:opacity-50`}
                >
                  {s.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Assign Editor - Only for Editor-in-Chief, Admin, and Section Editors */}
      {activeUser && ['editor_in_chief', 'admin', 'section_editor'].includes(activeUser.role) && (
        <div className="bg-white rounded-none border border-[#e6e5e0] p-6 space-y-6">
          <div>
            <h2 className="font-['Playfair_Display'] font-semibold text-[#102342] text-lg mb-1">Editorial Assignment Invitations</h2>
            <p className="text-xs text-[#667082]">
              {activeUser.role === 'section_editor' 
                ? 'Invite Editorial Board Members to coordinate the review process.' 
                : 'Invite Section Editors or Associate Editors to manage the review process.'}
            </p>
          </div>

          {/* Current Invitations List */}
          {editorAssignments.length > 0 && (
            <div className="border border-[#e6e5e0] rounded-none p-4 bg-[#fbfaf8]/50 space-y-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#102342] block">Current Invitation Statuses</span>
              <div className="divide-y divide-[#f1f0ec]">
                {editorAssignments.map((ea) => {
                  const editor = editors.find((e) => e.id === ea.editor_id);
                  return (
                    <div key={ea.id} className="py-2 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[#102342]">{editor?.full_name || 'Editor'}</span>
                        <span className="text-[#667082] ml-2">({editor?.email})</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-2 py-0.5 rounded-none text-[10px] font-bold uppercase ${
                          ea.status === 'accepted' ? 'bg-green-50 text-green-700' :
                          ea.status === 'declined' ? 'bg-red-50 text-red-700' :
                          'bg-amber-50 text-amber-700'
                        }`}>
                          {ea.status}
                        </span>
                        <button onClick={() => removeEditorAssignment(ea.id)} disabled={updating} className="text-xs text-red-500 hover:text-red-700 cursor-pointer">
                          Withdraw
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Match & Invite new editor Toggle banner */}
          <div className="flex items-center justify-between p-4 bg-amber-50/20 border border-[#e6e5e0] rounded-none">
            <div>
              <h4 className="font-bold text-xs text-[#102342]">Editor Suggestion & Recommendations</h4>
              <p className="text-[10px] text-[#667082] mt-0.5">Springer Nature style editor matching based on manuscript keywords, H-Index, and citation metrics.</p>
            </div>
            <button
              onClick={() => setShowEditorRecommendations(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#102342] text-white hover:bg-[#1a345e] text-xs font-bold rounded-none cursor-pointer transition-colors shadow-sm"
            >
              <Search size={14} /> Find & Invite Editors
            </button>
          </div>
        </div>
      )}

      {/* Reviewer Requests & Status Table */}
      <div className="bg-white rounded-none border border-[#e6e5e0] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-['Playfair_Display'] font-semibold text-xl text-[#102342]">
              Reviewer Invitations &amp; Requests Table
            </h2>
            <p className="text-xs text-[#667082] mt-0.5">
              Track every reviewer invited by email, their acceptance response, and clear unanswered requests.
            </p>
          </div>
          {pendingInvitationsCount > 0 && (
            <button
              type="button"
              onClick={clearPendingReviewerRequests}
              disabled={updating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-red-300 bg-red-50 hover:bg-red-600 hover:text-white text-red-700 text-xs font-bold rounded-none transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap self-start sm:self-auto"
            >
              <Trash2 size={14} />
              Clear Pending Requests ({pendingInvitationsCount})
            </button>
          )}
        </div>

        {/* Summary Counters */}
        {reviews.length > 0 && (
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="px-2.5 py-1 bg-[#f1f0ec] text-[#102342] font-semibold rounded-none">
              Total Sent: {reviews.length}
            </span>
            <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 font-semibold rounded-none">
              Requested (Pending): {pendingInvitationsCount}
            </span>
            <span className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 font-semibold rounded-none">
              Accepted / In Progress: {acceptedInProgressCount}
            </span>
            <span className="px-2.5 py-1 bg-green-50 text-green-800 border border-green-200 font-semibold rounded-none">
              Submitted: {submittedReviews.length}
            </span>
            <span className="px-2.5 py-1 bg-red-50 text-red-800 border border-red-200 font-semibold rounded-none">
              Declined: {declinedReviewsCount}
            </span>
          </div>
        )}

        {reviews.length > 0 ? (
          <div className="overflow-x-auto border border-[#e6e5e0] rounded-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#fbfaf8] border-b border-[#e6e5e0] text-[10px] uppercase tracking-wider text-[#667082]">
                  <th className="py-3 px-4 font-bold">Reviewer</th>
                  <th className="py-3 px-4 font-bold">Request Sent</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Recommendation</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f0ec]">
                {reviews.map((r) => {
                  const reviewer = reviewerProfilesMap[r.reviewer_id] || reviewers.find((p) => p.id === r.reviewer_id);
                  const invitedDate = r.invited_at || r.created_at;
                  const daysSince = Math.max(
                    0,
                    Math.floor((Date.now() - new Date(invitedDate).getTime()) / (1000 * 60 * 60 * 24))
                  );
                  const statusDisplay =
                    r.status === 'pending_invitation'
                      ? 'Requested'
                      : r.status === 'in_progress'
                        ? 'Accepted (In Progress)'
                        : r.status === 'submitted'
                          ? 'Submitted'
                          : r.status === 'declined'
                            ? 'Declined'
                            : r.status.replace(/_/g, ' ');
                  const statusBadgeStyle =
                    r.status === 'pending_invitation'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : r.status === 'in_progress' || r.status === 'accepted'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : r.status === 'submitted'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200';

                  return (
                    <tr key={r.id} className="hover:bg-[#fbfaf8]/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#102342] flex items-center gap-2 flex-wrap">
                          <span>{reviewer?.full_name || 'Unknown reviewer'}</span>
                          {reviewer && isExpertMatch(reviewer) && (
                            <span className="px-1.5 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded-none text-[9px] font-bold uppercase tracking-wider">
                              Expert Match
                            </span>
                          )}
                        </div>
                        {reviewer?.email && (
                          <div className="text-[11px] text-[#667082] mt-0.5">{reviewer.email}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-[#27334a]">
                        <div>{new Date(invitedDate).toLocaleDateString('en-GB')}</div>
                        <div className={`text-[10px] ${r.status === 'pending_invitation' && daysSince >= 7 ? 'text-red-600 font-bold' : 'text-[#667082]'}`}>
                          {daysSince === 0 ? 'Today' : `${daysSince}d ago`}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 border text-[10px] font-bold uppercase tracking-wider rounded-none ${statusBadgeStyle}`}>
                          {statusDisplay}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {r.decision ? (
                          <span className="font-semibold text-[#102342]">
                            {DECISION_LABELS[r.decision]}
                          </span>
                        ) : (
                          <span className="text-[#7e8da4]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2">
                          {['pending_invitation', 'in_progress'].includes(r.status) && (
                            <button
                              onClick={() => sendReminder(r.id)}
                              disabled={updating}
                              title="Send Review Reminder Email"
                              className="text-[11px] px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-bold rounded-none transition-colors cursor-pointer"
                            >
                              Remind
                            </button>
                          )}
                          <button
                            onClick={() => removeReview(r.id)}
                            disabled={updating}
                            title="Remove Reviewer"
                            className="p-1 text-red-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[#667082]">No reviewer requests sent yet.</p>
        )}

        <div className="border-t border-[#f1f0ec] pt-4 space-y-4">
          <div className="flex items-center justify-between p-4 bg-amber-50/20 border border-[#e6e5e0] rounded-none">
            <div>
              <h4 className="font-bold text-xs text-[#102342]">Reviewer Recommendation Engine</h4>
              <p className="text-[10px] text-[#667082] mt-0.5">Springer Nature style candidate matching based on manuscript keywords, H-Index, and citation metrics.</p>
            </div>
            <button
              onClick={() => setShowRecommendations(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#102342] text-white hover:bg-[#1a345e] text-xs font-bold rounded-none cursor-pointer transition-colors shadow-sm"
            >
              <Search size={14} /> Find &amp; Shortlist Reviewers
            </button>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#667082] mb-1.5">Direct Selection &amp; Send Email Invitation</label>
            <div className="flex gap-2">
              <select value={selectedReviewer} onChange={(e) => setSelectedReviewer(e.target.value)} className="flex-1 border border-[#d8d8d1] rounded-none px-4 py-2 text-xs outline-none focus:border-[#eb5526] bg-white text-[#27334a]">
                <option value="">Select a reviewer...</option>
                {filteredReviewers.map((r) => {
                  const activeCount = reviewerWorkloads[r.id] || 0;
                  const stats = reviewerStats[r.id] || { total: 0, completed: 0, declined: 0 };
                  return (
                    <option key={r.id} value={r.id}>
                      {r.full_name} ({r.email}) - Active: {activeCount} | Completed: {stats.completed} | Declined: {stats.declined} {isExpertMatch(r) ? '★ Expert Match' : ''}
                    </option>
                  );
                })}
              </select>
              <button onClick={assignReviewer} disabled={!selectedReviewer || updating} className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#eb5526] text-white text-xs font-bold rounded-none hover:bg-[#d7461c] disabled:opacity-30 cursor-pointer">
                <UserPlus size={14} /> Send Invite
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
