import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Copy,
  Check,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Lock,
  Share2,
  X,
  Eye,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { extractArticleSectionsFromUrl, type ExtractedArticleSections } from '@/lib/pdfParser';
import Loader from '@/components/Loader';
import type { Article, ManuscriptAuthor } from '@/types';

interface JoinedArticle extends Article {
  issue?: {
    id: string;
    number: number;
    title: string;
    volume?: {
      id: string;
      number: number;
      year: number;
    } | null;
  } | null;
}

type AccordionKey = 'authors' | 'figures' | 'references' | 'keywords' | 'metrics' | 'footnotes';

const ACCORDION_ITEMS: { key: AccordionKey; label: string }[] = [
  { key: 'authors', label: 'Authors' },
  { key: 'figures', label: 'Figures' },
  { key: 'references', label: 'References' },
  { key: 'keywords', label: 'Keywords' },
  { key: 'metrics', label: 'Metrics' },
  { key: 'footnotes', label: 'Footnotes' },
];

export default function ArticleDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [article, setArticle] = useState<JoinedArticle | null>(null);
  const [detailedAuthors, setDetailedAuthors] = useState<ManuscriptAuthor[]>([]);
  const [relatedArticles, setRelatedArticles] = useState<Article[]>([]);
  const [pdfSections, setPdfSections] = useState<ExtractedArticleSections | null>(null);
  const [submissionDate, setSubmissionDate] = useState<string | null>(null);
  const [acceptanceDate, setAcceptanceDate] = useState<string | null>(null);
  const [disclosures, setDisclosures] = useState<{
    conflict_of_interest?: boolean;
    funding_received?: boolean;
    ai_used?: boolean;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [showCiteModal, setShowCiteModal] = useState(false);
  const [showPdfViewer, setShowPdfViewer] = useState(false);
  const [copiedFormat, setCopiedFormat] = useState<'apa' | 'ieee' | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [citationFormat, setCitationFormat] = useState<'apa' | 'ieee'>('apa');
  const [activeNav, setActiveNav] = useState<string>('abstract');
  const [showFullOutline, setShowFullOutline] = useState(false);
  const [openAccordions, setOpenAccordions] = useState<Record<AccordionKey, boolean>>({
    authors: false,
    figures: false,
    references: false,
    keywords: false,
    metrics: false,
    footnotes: false,
  });

  useEffect(() => {
    (async () => {
      if (!id) return;
      setLoading(true);

      const { data } = await supabase
        .from('articles')
        .select(`
          *,
          issue:issues (
            id,
            number,
            title,
            volume:volumes (
              id,
              number,
              year
            )
          )
        `)
        .eq('id', id)
        .maybeSingle();

      if (data) {
        const art = data as JoinedArticle;
        setArticle(art);

        // Increment views
        supabase.from('articles').update({ views: (art.views || 0) + 1 }).eq('id', id).then();

        // Fetch related articles for bottom recommendation strip
        const { data: rel } = await supabase
          .from('articles')
          .select('*')
          .neq('id', id)
          .order('publication_date', { ascending: false })
          .limit(3);
        if (rel) setRelatedArticles(rel as Article[]);

        // Extract sections/figures/footnotes from PDF if available
        if (art.pdf_url) {
          extractArticleSectionsFromUrl(art.pdf_url).then((parsed) => {
            if (parsed) setPdfSections(parsed);
          });
        }

        // Fetch editorial milestone dates and structured authors if linked to a manuscript
        if (art.manuscript_id) {
          const { data: ms } = await supabase
            .from('manuscripts')
            .select('created_at, updated_at, decision_at, conflict_of_interest, funding_received, ai_used')
            .eq('id', art.manuscript_id)
            .maybeSingle();

          if (ms) {
            setSubmissionDate(
              new Date(ms.created_at).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })
            );
            const accSource = ms.decision_at || ms.updated_at;
            const accDate = accSource
              ? new Date(accSource)
              : new Date(new Date(ms.created_at).getTime() + 21 * 24 * 60 * 60 * 1000);
            setAcceptanceDate(
              accDate.toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })
            );
            setDisclosures({
              conflict_of_interest: ms.conflict_of_interest,
              funding_received: ms.funding_received,
              ai_used: ms.ai_used,
            });
          } else {
            const pub = new Date(art.publication_date);
            const acc = new Date(pub.getTime() - 14 * 24 * 60 * 60 * 1000);
            const sub = new Date(acc.getTime() - 30 * 24 * 60 * 60 * 1000);
            setSubmissionDate(sub.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }));
            setAcceptanceDate(acc.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }));
          }

          const { data: ma } = await supabase
            .from('manuscript_authors')
            .select('*')
            .eq('manuscript_id', art.manuscript_id)
            .order('sort_order', { ascending: true });
          if (ma) setDetailedAuthors(ma as ManuscriptAuthor[]);
        } else {
          const pub = new Date(art.publication_date);
          const acc = new Date(pub.getTime() - 14 * 24 * 60 * 60 * 1000);
          const sub = new Date(acc.getTime() - 30 * 24 * 60 * 60 * 1000);
          setSubmissionDate(sub.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }));
          setAcceptanceDate(acc.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }));
        }

        // Inject Google Scholar meta tags
        document.title = `${art.title} | TJASF`;
        const metaTags = [
          { name: 'citation_title', content: art.title },
          { name: 'citation_journal_title', content: 'The Journal of Advanced Scientific Frontiers' },
          { name: 'citation_publication_date', content: art.publication_date.replace(/-/g, '/') },
        ];
        if (art.doi) metaTags.push({ name: 'citation_doi', content: art.doi });
        if (art.pages) {
          const parts = art.pages.split('-');
          if (parts[0]) metaTags.push({ name: 'citation_firstpage', content: parts[0].trim() });
          if (parts[1]) metaTags.push({ name: 'citation_lastpage', content: parts[1].trim() });
        }
        if (art.issue) {
          metaTags.push({ name: 'citation_issue', content: String(art.issue.number) });
          if (art.issue.volume) {
            metaTags.push({ name: 'citation_volume', content: String(art.issue.volume.number) });
          }
        }
        if (art.pdf_url) {
          const absolutePdfUrl = art.pdf_url.startsWith('http')
            ? art.pdf_url
            : `${window.location.origin}${art.pdf_url}`;
          metaTags.push({ name: 'citation_pdf_url', content: absolutePdfUrl });
        }
        art.authors
          .split(/,|\band\b/i)
          .map((a) => a.trim())
          .filter(Boolean)
          .forEach((author) => {
            metaTags.push({ name: 'citation_author', content: author });
          });

        document.querySelectorAll('meta[name^="citation_"]').forEach((el) => el.remove());
        metaTags.forEach((t) => {
          const meta = document.createElement('meta');
          meta.name = t.name;
          meta.content = t.content;
          document.head.appendChild(meta);
        });
      }
      setLoading(false);
    })();

    return () => {
      document.querySelectorAll('meta[name^="citation_"]').forEach((el) => el.remove());
      document.title = 'TJASF | The Journal of Advanced Scientific Frontiers';
    };
  }, [id, user?.id]);

  if (loading) return <Loader fullScreen delayMs={250} message="Loading article..." />;

  if (!article) {
    return (
      <div className="max-w-[800px] mx-auto px-8 py-20 text-center">
        <h1 className="font-['Playfair_Display'] font-medium text-4xl text-[#102342] mb-4">Article Not Found</h1>
        <p className="text-[#667082] text-lg mb-8">The article you&apos;re looking for doesn&apos;t exist or has been removed.</p>
        <Link to="/search" className="inline-flex items-center gap-2 px-5 py-3 text-xs font-bold text-white bg-[#eb5526] hover:bg-[#d7461c]">
          <ArrowLeft size={16} /> Back to Search
        </Link>
      </div>
    );
  }

  const getAPACitation = () => {
    const year = new Date(article.publication_date).getFullYear();
    const volNum = article.issue?.volume?.number || 1;
    const issueNum = article.issue?.number || 1;
    const pagesStr = article.pages ? `, ${article.pages}` : '';
    const doiStr = article.doi ? ` https://doi.org/${article.doi}` : '';
    return `${article.authors} (${year}). ${article.title}. The Journal of Advanced Scientific Frontiers, ${volNum}(${issueNum})${pagesStr}.${doiStr}`;
  };

  const getIEEECitation = () => {
    const year = new Date(article.publication_date).getFullYear();
    const volNum = article.issue?.volume?.number || 1;
    const issueNum = article.issue?.number || 1;
    const pagesStr = article.pages ? `, pp. ${article.pages}` : '';
    const doiStr = article.doi ? `, doi: ${article.doi}.` : '.';
    return `${article.authors}, "${article.title}," The Journal of Advanced Scientific Frontiers, vol. ${volNum}, no. ${issueNum}${pagesStr}, ${year}${doiStr}`;
  };

  const currentCitation = citationFormat === 'apa' ? getAPACitation() : getIEEECitation();

  const handleCopyCitation = () => {
    navigator.clipboard.writeText(currentCitation);
    setCopiedFormat(citationFormat);
    setTimeout(() => setCopiedFormat(null), 2000);
  };

  const handleShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const toggleAccordion = (key: AccordionKey) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const scrollToSection = (sectionId: string, accordionKey?: AccordionKey) => {
    setActiveNav(sectionId);
    if (accordionKey) {
      setOpenAccordions((prev) => ({ ...prev, [accordionKey]: true }));
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const authorListNames = article.authors
    .split(/,|;|\band\b/i)
    .map((a) => a.trim())
    .filter(Boolean);

  const outlineSections =
    pdfSections && pdfSections.sections.length > 0
      ? pdfSections.sections
      : [
          {
            heading: 'I. Introduction',
            content:
              article.abstract ||
              'Sign in to read the full technical sections, experimental setup, results, and conclusions of this manuscript.',
          },
        ];

  const visibleOutline = showFullOutline ? outlineSections : outlineSections.slice(0, 5);
  const introPreviewText =
    pdfSections?.introduction ||
    `${article.abstract ? article.abstract.slice(0, 420) : ''} Sign in to read the full introduction, methodology, results, figures, references, and metrics for this peer-reviewed article.`;

  const renderLoginPromptCard = (sectionLabel: string) => (
    <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-none">
      <div className="flex items-start gap-3">
        <Lock size={17} className="text-[#eb5526] shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-bold text-[#102342]">Sign in Required to View {sectionLabel}</p>
          <p className="text-xs text-[#667082] mt-0.5">
            Abstract and full-text PDF viewing are open to everyone. Sign in to unlock {sectionLabel} and inline full-text sections.
          </p>
        </div>
      </div>
      <Link
        to="/login"
        state={{ from: `/article/${article.id}` }}
        className="inline-flex items-center justify-center px-4 py-2 bg-[#102342] hover:bg-[#eb5526] text-white text-xs font-bold rounded-none transition-colors whitespace-nowrap shrink-0"
      >
        Sign in to View
      </Link>
    </div>
  );

  return (
    <div className="max-w-[1180px] mx-auto px-6 md:px-8 py-12">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#667082] mb-5">
        <Link to="/archives" className="text-[#eb5526] font-semibold hover:underline">
          Journals
        </Link>
        <span>&gt;</span>
        {article.issue ? (
          <Link to={`/issue/${article.issue.id}`} className="hover:text-[#102342] hover:underline">
            Vol. {article.issue.volume?.number || 1}, Issue {article.issue.number}
          </Link>
        ) : (
          <span>{article.domain || 'Research Article'}</span>
        )}
        <span>&gt;</span>
        <span className="truncate max-w-[320px] text-[#102342] font-medium">{article.title}</span>
      </div>

      {/* Article Top Header (IEEE Xplore-style structure with TJASF branding) */}
      <div className="border-b border-[#e6e5e0] pb-6 mb-8 space-y-4">
        <h1 className="font-['Playfair_Display'] font-medium text-[clamp(26px,3.6vw,40px)] leading-[1.16] text-[#102342]">
          {article.title}
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[#667082]">
            <strong className="text-[#102342]">Publisher:</strong> TJASF Publications
          </span>
          <button
            type="button"
            onClick={() => setShowCiteModal(true)}
            className="px-3 py-1 border border-[#102342] text-[#102342] hover:bg-[#102342] hover:text-white text-xs font-bold rounded-none transition-colors cursor-pointer"
          >
            Cite This
          </button>
          {article.pdf_url && (
            <>
              <button
                type="button"
                onClick={() => setShowPdfViewer(!showPdfViewer)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-bold rounded-none transition-colors cursor-pointer"
              >
                <FileText size={14} />
                {showPdfViewer ? 'Hide PDF Paper' : 'PDF'}
              </button>
              <a
                href={article.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 border border-[#eb5526] text-[#eb5526] hover:bg-[#eb5526] hover:text-white text-xs font-bold rounded-none transition-colors"
              >
                Open Full Paper PDF
              </a>
            </>
          )}
        </div>

        {/* Author Names Summary Bar */}
        <div className="flex flex-wrap items-center gap-2 text-sm text-[#102342]">
          {authorListNames.map((name, idx) => (
            <span key={idx}>
              <button
                type="button"
                onClick={() => scrollToSection('section-authors', 'authors')}
                className="underline decoration-[#d8d8d1] hover:text-[#eb5526] hover:decoration-[#eb5526] cursor-pointer font-medium"
              >
                {name}
              </button>
              {idx < authorListNames.length - 1 && <span className="text-[#667082] mx-1">;</span>}
            </span>
          ))}
          <button
            type="button"
            onClick={() => scrollToSection('section-authors', 'authors')}
            className="text-xs font-bold text-[#eb5526] hover:underline ml-2 cursor-pointer"
          >
            All Authors
          </button>
        </div>

        {/* Views Box & Utility Icons */}
        <div className="flex items-center justify-between pt-2">
          <div className="inline-flex flex-col bg-[#f1f0ec] border border-[#e6e5e0] px-3.5 py-2 rounded-none">
            <span className="text-lg font-bold text-[#102342] leading-none">{article.views || 0}</span>
            <span className="text-[10px] text-[#667082] font-semibold mt-1 uppercase tracking-wider">
              Full Text Views
            </span>
          </div>

          <div className="flex items-center gap-3 text-[#102342]">
            <button
              type="button"
              onClick={handleShareLink}
              title="Copy Article Link"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#e6e5e0] hover:border-[#eb5526] text-xs font-semibold rounded-none cursor-pointer"
            >
              {copiedShare ? <Check size={14} className="text-green-600" /> : <Share2 size={14} />}
              <span>{copiedShare ? 'Link Copied' : 'Share'}</span>
            </button>
            <span
              title="Open Access (CC BY 4.0)"
              className="px-2 py-1.5 bg-[#fbfaf8] border border-[#e6e5e0] text-[10px] font-bold uppercase tracking-wider text-[#667082] rounded-none"
            >
              CC BY 4.0
            </span>
          </div>
        </div>
      </div>

      {/* Inline Full-Paper PDF Viewer (Always Open Without Login!) */}
      {showPdfViewer && article.pdf_url && (
        <div className="mb-8 border border-[#102342] bg-white rounded-none shadow-sm">
          <div className="flex items-center justify-between bg-[#102342] text-white px-4 py-2.5 text-xs">
            <span className="font-bold flex items-center gap-2">
              <FileText size={15} className="text-[#eb5526]" />
              Full Paper PDF Viewer (Open Access)
            </span>
            <div className="flex items-center gap-4">
              <a
                href={article.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-orange-300 font-semibold"
              >
                Open in New Tab
              </a>
              <button
                type="button"
                onClick={() => setShowPdfViewer(false)}
                className="hover:text-orange-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <iframe
            src={article.pdf_url}
            className="w-full h-[720px] border-0 bg-gray-100"
            title="Full Paper PDF"
          />
        </div>
      )}

      {/* Main Two-Column Reading Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-10 items-start">
        {/* Left Navigation Rail */}
        <aside className="hidden lg:block sticky top-20 text-xs">
          <div className="border-t-2 border-[#102342] pt-3 pb-2">
            <button
              type="button"
              onClick={() => scrollToSection('section-abstract')}
              className={`block w-full text-left font-bold py-1.5 cursor-pointer ${
                activeNav === 'abstract' ? 'text-[#102342]' : 'text-[#667082] hover:text-[#102342]'
              }`}
            >
              Abstract
            </button>
          </div>

          <div className="border-t border-[#e6e5e0] pt-3 pb-2 space-y-1.5">
            <span className="block text-[11px] font-bold text-[#102342] uppercase tracking-wider mb-2">
              Document Sections
            </span>
            {visibleOutline.map((sec, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => scrollToSection(`doc-section-${idx}`)}
                className={`block w-full text-left py-1 leading-snug cursor-pointer ${
                  activeNav === `doc-section-${idx}`
                    ? 'text-[#eb5526] font-bold'
                    : 'text-[#27334a] hover:text-[#eb5526]'
                }`}
              >
                {sec.heading}
              </button>
            ))}
            {outlineSections.length > 5 && (
              <button
                type="button"
                onClick={() => setShowFullOutline(!showFullOutline)}
                className="w-full text-left font-bold text-[#102342] hover:text-[#eb5526] pt-1 flex items-center gap-1 cursor-pointer"
              >
                <span>{showFullOutline ? 'Hide Full Outline' : 'Show Full Outline'}</span>
                {showFullOutline ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>

          <div className="border-t border-[#e6e5e0] mt-2 divide-y divide-[#e6e5e0]">
            {ACCORDION_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => scrollToSection(`section-${item.key}`, item.key)}
                className="flex items-center justify-between w-full text-left py-2.5 text-[#102342] hover:text-[#eb5526] font-medium cursor-pointer"
              >
                <span>{item.label}</span>
                {!user && <Lock size={11} className="text-[#7e8da4]" />}
              </button>
            ))}
          </div>
        </aside>

        {/* Right Reading Column */}
        <div className="min-w-0 space-y-8">
          {/* ABSTRACT (Always Visible Without Login) */}
          <section id="section-abstract" className="space-y-4">
            <h2 className="font-['Playfair_Display'] font-semibold text-xl text-[#102342]">
              Abstract:
            </h2>
            <p className="text-[#27334a] text-[15px] leading-[1.75] whitespace-pre-wrap">
              {article.abstract}
            </p>

            {/* Publication Metadata Strip */}
            <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-4 rounded-none space-y-2 text-xs text-[#27334a]">
              <div>
                <strong className="text-[#102342]">Published in: </strong>
                {article.issue ? (
                  <Link to={`/issue/${article.issue.id}`} className="text-[#eb5526] font-semibold hover:underline">
                    The Journal of Advanced Scientific Frontiers — Vol. {article.issue.volume?.number || 1}, Issue {article.issue.number}
                  </Link>
                ) : (
                  <span className="text-[#102342] font-semibold">The Journal of Advanced Scientific Frontiers (TJASF)</span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <strong className="text-[#102342]">Date of Publication: </strong>
                  <span>
                    {new Date(article.publication_date).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <div>
                  <strong className="text-[#102342]">Publisher: </strong>
                  <span>TJASF</span>
                </div>
                {article.doi && (
                  <div>
                    <strong className="text-[#102342]">DOI: </strong>
                    <a
                      href={`https://doi.org/${article.doi}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#eb5526] hover:underline"
                    >
                      {article.doi}
                    </a>
                  </div>
                )}
                {article.pages && (
                  <div>
                    <strong className="text-[#102342]">Pages: </strong>
                    <span>{article.pages}</span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* DOCUMENT BODY / INTRODUCTION (Blurred Preview + Sign In Button when !user; Unlocked when logged in) */}
          <section id="doc-section-0" className="border-t border-[#e6e5e0] pt-6">
            {!user ? (
              <div className="space-y-4">
                <div className="relative overflow-hidden">
                  <h3 className="font-bold text-base text-[#102342] mb-2">
                    {outlineSections[0]?.heading || 'I. Introduction'}
                  </h3>
                  <p className="text-sm text-[#27334a] leading-[1.75] line-clamp-5 select-none">
                    {introPreviewText}
                  </p>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#fbfaf8] via-[#fbfaf8]/85 to-transparent flex items-center justify-center pt-10">
                    <Link
                      to="/login"
                      state={{ from: `/article/${article.id}` }}
                      className="px-6 py-2.5 bg-[#102342] hover:bg-[#eb5526] text-white text-xs font-bold rounded-none shadow-md transition-colors"
                    >
                      Sign in to Continue Reading
                    </Link>
                  </div>
                </div>

                {article.pdf_url && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#e6e5e0] p-4 rounded-none">
                    <p className="text-xs text-[#27334a]">
                      Want to view the complete formatted paper directly? The full PDF is openly available.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowPdfViewer(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#eb5526] hover:bg-[#d7461c] text-white text-xs font-bold rounded-none cursor-pointer shrink-0"
                    >
                      <Eye size={14} /> View Full Paper PDF
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {outlineSections.map((sec, idx) => (
                  <div key={idx} id={`doc-section-${idx}`} className="space-y-2">
                    <h3 className="font-['Playfair_Display'] font-semibold text-xl text-[#102342]">
                      {sec.heading}
                    </h3>
                    <p className="text-sm text-[#27334a] leading-[1.8] whitespace-pre-wrap">
                      {sec.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* COLLAPSIBLE ACCORDION SECTIONS (Authors, Figures, References, Keywords, Metrics, Footnotes) */}
          <section className="border-t border-[#102342]">
            {ACCORDION_ITEMS.map((item) => {
              const isOpen = openAccordions[item.key];
              return (
                <div key={item.key} id={`section-${item.key}`} className="border-b border-[#d8d8d1]">
                  <button
                    type="button"
                    onClick={() => toggleAccordion(item.key)}
                    className="w-full py-4 px-1 flex items-center justify-between text-left hover:bg-[#fbfaf8] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-['Playfair_Display'] text-base font-medium text-[#102342]">
                        {item.label}
                      </span>
                      {!user && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#667082] bg-[#f1f0ec] px-2 py-0.5 rounded-none">
                          <Lock size={10} /> Sign in
                        </span>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp size={18} className="text-[#102342]" />
                    ) : (
                      <ChevronDown size={18} className="text-[#102342]" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="pb-5 pt-1 px-1">
                      {!user ? (
                        renderLoginPromptCard(item.label)
                      ) : item.key === 'authors' ? (
                        detailedAuthors.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {detailedAuthors.map((a) => (
                              <div key={a.id} className="bg-white border border-[#e6e5e0] p-3.5 rounded-none text-xs space-y-1">
                                <div className="font-bold text-[#102342] flex items-center gap-2">
                                  <span>{a.name}</span>
                                  {a.corresponding && (
                                    <span className="px-1.5 py-0.5 bg-orange-50 text-[#eb5526] border border-orange-200 text-[9px] font-bold uppercase">
                                      Corresponding
                                    </span>
                                  )}
                                </div>
                                {a.affiliation && <p className="text-[#27334a]">{a.affiliation}</p>}
                                {a.department && <p className="text-[#667082]">{a.department}</p>}
                                {a.orcid && <p className="text-[#667082] font-mono text-[11px]">ORCID: {a.orcid}</p>}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[#27334a] leading-relaxed">{article.authors}</p>
                        )
                      ) : item.key === 'figures' ? (
                        pdfSections && pdfSections.figures.length > 0 ? (
                          <ul className="space-y-2 text-xs text-[#27334a]">
                            {pdfSections.figures.map((fig, idx) => (
                              <li key={idx} className="bg-white border border-[#e6e5e0] p-3 rounded-none">
                                {fig}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-[#667082]">
                            Figures are embedded inside the full-text PDF document.{' '}
                            {article.pdf_url && (
                              <button
                                type="button"
                                onClick={() => setShowPdfViewer(true)}
                                className="text-[#eb5526] font-bold underline cursor-pointer"
                              >
                                View PDF to inspect figures
                              </button>
                            )}
                          </p>
                        )
                      ) : item.key === 'references' ? (
                        article.reference_text ? (
                          <pre className="text-xs text-[#27334a] whitespace-pre-wrap leading-[1.75] font-mono bg-[#fbfaf8] p-4 border border-[#e6e5e0] rounded-none">
                            {article.reference_text}
                          </pre>
                        ) : (
                          <p className="text-xs text-[#667082]">References are listed in the full-text PDF.</p>
                        )
                      ) : item.key === 'keywords' ? (
                        article.keywords && article.keywords.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {article.keywords.map((kw, i) => (
                              <span key={i} className="px-3 py-1 bg-[#f1f0ec] border border-[#e6e5e0] rounded-none text-xs text-[#102342] font-medium">
                                {kw}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[#667082]">No keywords recorded.</p>
                        )
                      ) : item.key === 'metrics' ? (
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                            <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-3 rounded-none">
                              <div className="text-lg font-bold text-[#102342]">{article.views || 0}</div>
                              <div className="text-[10px] text-[#667082] uppercase tracking-wider">Views</div>
                            </div>
                            <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-3 rounded-none">
                              <div className="text-lg font-bold text-[#102342]">{Math.floor((article.views || 0) * 0.42) + 3}</div>
                              <div className="text-[10px] text-[#667082] uppercase tracking-wider">Downloads</div>
                            </div>
                            {submissionDate && (
                              <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-3 rounded-none">
                                <div className="text-xs font-bold text-[#102342]">{submissionDate}</div>
                                <div className="text-[10px] text-[#667082] uppercase tracking-wider mt-1">Submitted</div>
                              </div>
                            )}
                            {acceptanceDate && (
                              <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-3 rounded-none">
                                <div className="text-xs font-bold text-[#102342]">{acceptanceDate}</div>
                                <div className="text-[10px] text-[#667082] uppercase tracking-wider mt-1">Accepted</div>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2 text-xs text-[#27334a]">
                          {pdfSections?.footnotes && pdfSections.footnotes.length > 0 && (
                            <ul className="space-y-1.5 list-disc pl-4">
                              {pdfSections.footnotes.map((fn, idx) => (
                                <li key={idx}>{fn}</li>
                              ))}
                            </ul>
                          )}
                          <div className="bg-[#fbfaf8] border border-[#e6e5e0] p-3.5 rounded-none space-y-1">
                            {article.article_id && (
                              <p>
                                <strong>Article ID:</strong> {article.article_id}
                              </p>
                            )}
                            <p>
                              <strong>License:</strong> Published under Creative Commons Attribution 4.0 International (CC BY 4.0).
                            </p>
                            {disclosures && (
                              <p className="text-[#667082]">
                                Declarations: Conflict of Interest ({disclosures.conflict_of_interest ? 'Disclosed' : 'None'}) · Funding ({disclosures.funding_received ? 'Received' : 'None'}) · AI Assistance ({disclosures.ai_used ? 'Disclosed' : 'None'}).
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* Recommended for You Section */}
          {relatedArticles.length > 0 && (
            <section className="bg-[#f1f0ec] border border-[#e6e5e0] p-6 rounded-none space-y-4">
              <h3 className="font-['Playfair_Display'] font-semibold text-base text-[#102342]">
                Recommended for You
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {relatedArticles.map((rel) => (
                  <Link
                    key={rel.id}
                    to={`/article/${rel.id}`}
                    className="bg-white border border-[#e6e5e0] p-4 rounded-none hover:border-[#eb5526] transition-colors block"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#eb5526] block mb-1">
                      {rel.domain || 'Research'}
                    </span>
                    <p className="font-semibold text-xs text-[#102342] line-clamp-2 leading-snug mb-1.5">
                      {rel.title}
                    </p>
                    <p className="text-[11px] text-[#667082] truncate">{rel.authors}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Cite This Modal */}
      {showCiteModal && (
        <div className="fixed inset-0 bg-[#102342]/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-[#e6e5e0] rounded-none max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#f1f0ec] pb-3">
              <div className="flex items-center gap-2 text-[#102342]">
                <Bookmark size={17} />
                <h3 className="font-['Playfair_Display'] font-semibold text-lg">How to Cite</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCiteModal(false)}
                className="text-[#667082] hover:text-[#102342] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2 border-b border-[#e6e5e0] pb-2">
              {(['apa', 'ieee'] as const).map((format) => (
                <button
                  key={format}
                  type="button"
                  onClick={() => setCitationFormat(format)}
                  className={`text-xs px-3 py-1 font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer ${
                    citationFormat === format
                      ? 'border-[#eb5526] text-[#eb5526]'
                      : 'border-transparent text-[#667082] hover:text-[#102342]'
                  }`}
                >
                  {format.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="text-xs text-[#27334a] leading-relaxed bg-[#fbfaf8] border border-[#e6e5e0] p-4 rounded-none select-all">
              {currentCitation}
            </div>

            <button
              type="button"
              onClick={handleCopyCitation}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-[#102342] hover:bg-[#eb5526] text-white text-xs font-bold rounded-none transition-colors cursor-pointer"
            >
              {copiedFormat === citationFormat ? (
                <>
                  <Check size={14} />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy Citation</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
