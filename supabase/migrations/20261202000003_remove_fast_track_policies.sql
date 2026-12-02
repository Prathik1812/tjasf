-- Remove all Fast-Track / paid expedited review mentions from policies and reset any fast_track flags

UPDATE public.policies
SET content = '### 1. Publication & Submission Fees
TJASF is a 100% open-access academic journal committed to keeping scientific research accessible without financial barriers.

- **Submission Fee**: **$0 USD (Free)**
- **Article Processing Charge (APC)**: **$0 USD (Free)**
- **No Hidden Fees**: There are no submission fees, handling charges, color charges, or page length surcharges.

### 2. Copyright & License
Authors retain full copyright of their work under the **Creative Commons Attribution 4.0 International License (CC BY 4.0)**.',
    last_updated = now()
WHERE slug = 'article-processing-charges';

UPDATE public.policies
SET content = 'TJASF operates a strict double-blind peer review process to ensure objectivity, transparency, and research integrity.

### 1. Technical Screening (Desk Review)
- Every submission is checked for template compliance, file verification, and scope alignment.
- The editorial team verifies that the plagiarism similarity index does not exceed the **10%** threshold (via uploaded Turnitin/iThenticate report or editorial screening).
- Non-compliant papers are immediately desk-rejected.

### 2. Review Timeline
- All manuscripts follow a single standard, rigorous double-blind peer review process with no paid priority queues. Evaluation typically takes **6–12 weeks**.

### 3. Evaluation Criteria
Reviewers evaluate submissions on:
- **Originality**: Novelty and significance of the contribution.
- **Methodological Rigor**: Validity, robustness, and reproducibility.
- **Clarity & Structure**: Formatting compliance, clear writing, and appropriate figures.

### 4. Decisions
Based on reviewer feedback, the Section / Associate Editor recommends one of:
- **Accept**: Ready for publication.
- **Minor Revisions**: Small adjustments required.
- **Major Revisions**: Significant revisions and re-review required.
- **Decline**: Rejected from publication.',
    last_updated = now()
WHERE slug = 'peer-review-policy';

UPDATE public.policies
SET content = '### 1. General Formatting and Template Compliance
All submissions must be prepared in Microsoft Word (.doc or .docx) and formatted strictly according to the official TJASF Paper Template.

### 2. Manuscript Structure
The manuscript should be organized into the following standard sections:
- **Title Page**: Clear, informative title (no abbreviations), full author names, institutional affiliations, and the email of the corresponding author.
- **Abstract**: A concise, structured summary (max 300 words) explaining the research objective, methodology, key results, and conclusion.
- **Keywords**: 3 to 5 terms separated by commas or semicolons.
- **Introduction**: Theoretical background, literature review, and objectives.
- **Methodology**: Technical description of experiments, models, datasets, and methods to ensure reproducibility.
- **Results and Discussion**: Clear analysis of findings with high-resolution figures and tables, and their scientific interpretation.
- **Conclusion**: Core findings, limitations, and future research directions.
- **Declarations**: Explicit disclosures of funding, conflicts of interest, and any AI editing tools used.
- **References**: Complete list formatted strictly in IEEE style, with active DOIs appended where available.

### 3. Plagiarism Report Requirement
Authors may optionally upload an official plagiarism report in PDF format from **Turnitin** or **iThenticate** during submission (otherwise our editorial desk screening team will perform the plagiarism check). The similarity index must not exceed **10%**.

### 4. Review Process & Fees
- All submissions follow a single standard, free double-blind peer review process (**$0 USD** — no submission fees or APCs).',
    last_updated = now()
WHERE slug = 'author-guidelines';

UPDATE public.manuscripts
SET fast_track = false
WHERE fast_track = true;
