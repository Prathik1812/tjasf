import { useCallback } from 'react';
import PolicyDirectoryView from '@/components/PolicyDirectoryView';
import type { Policy } from '@/types';

const GUIDELINE_SLUGS = ['author-guidelines', 'submission-checklist'];

export default function AuthorGuidelinesPage() {
  const filterGuidelines = useCallback(
    (all: Policy[]) =>
      GUIDELINE_SLUGS.map((s) => all.find((p) => p.slug === s)).filter((p): p is Policy => Boolean(p)),
    []
  );

  return (
    <PolicyDirectoryView
      eyebrow="Author Guidelines"
      title="Author guidelines & checklist."
      description="Formatting instructions, manuscript structure requirements, and our pre-submission checklist for preparing your paper for TJASF."
      emptyMessage="Author guidelines will be published here soon."
      basePath="/author-guidelines"
      filterPolicies={filterGuidelines}
    />
  );
}
