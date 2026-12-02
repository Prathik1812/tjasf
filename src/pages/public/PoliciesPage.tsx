import { useCallback } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import EthicsStandards from '@/components/EthicsStandards';
import PolicyDirectoryView from '@/components/PolicyDirectoryView';
import type { Policy } from '@/types';

const AUTHOR_GUIDELINE_SLUGS = ['author-guidelines', 'submission-checklist'];

export default function PoliciesPage() {
  const { slug } = useParams();

  const filterPolicies = useCallback(
    (all: Policy[]) => all.filter((p) => !AUTHOR_GUIDELINE_SLUGS.includes(p.slug)),
    []
  );

  if (slug && AUTHOR_GUIDELINE_SLUGS.includes(slug)) {
    return <Navigate to={`/author-guidelines/${slug}`} replace />;
  }

  return (
    <PolicyDirectoryView
      eyebrow="Policies"
      title="Publication policies & ethics."
      description="TJASF is committed to the highest standards of publication ethics. Our policies ensure transparency, integrity, and fairness throughout the editorial process."
      emptyMessage="Policies will be published here soon."
      basePath="/policies"
      filterPolicies={filterPolicies}
      sidebarFooter={
        <div className="mt-8">
          <EthicsStandards variant="light" compact />
        </div>
      }
    />
  );
}
