-- Comprehensive Scopus / COPE-aligned policy update for TJASF
-- Fixes peer-review details, optional plagiarism upload, transparent retractions,
-- Zenodo & Internet Archive preservation, and adds Publication Ethics, Appeals, and Revenue Independence.

INSERT INTO public.policies (slug, title, category, content, last_updated) VALUES
  (
    'peer-review-policy',
    'Peer Review Policy',
    'Editorial Process',
    'TJASF operates a strict **double-blind peer review** process to ensure objectivity, academic integrity, and fairness. Author and reviewer identities are kept mutually anonymous throughout the evaluation workflow.

### 1. Stage 1 — Initial Editorial & Technical Screening (7–10 Days)
- Every submission is screened for scope alignment, formatting compliance with the TJASF template, completeness of disclosures (conflicts of interest, funding, AI assistance, and co-author verification), and plagiarism.
- Similarity index must not exceed **10%**. Authors may optionally upload an official Turnitin or iThenticate PDF report at submission; if omitted, the editorial office performs plagiarism verification prior to peer review.
- Non-compliant or out-of-scope manuscripts may be returned for correction or desk-rejected.

### 2. Stage 2 — Independent External Peer Review (Approx. 4–6 Weeks)
- Manuscripts passing desk screening are assigned by a Section or Associate Editor to **at least two independent external reviewers** with subject-matter expertise and no conflicts of interest.
- Reviewers evaluate submissions on originality, methodological rigor, validity of results, clarity, and adherence to ethical standards.
- If the two external reviewer reports diverge significantly, the handling editor consults a third independent reviewer or escalates the manuscript to the Editor-in-Chief for adjudication.

### 3. Stage 3 — Editorial Decisions
Based on reviewer evaluations and author revisions, the Editor-in-Chief or handling Associate Editor issues one of the following decisions:
- **Accept**: Approved for publication.
- **Minor Revisions**: Requires limited clarifications or formatting adjustments.
- **Major Revisions**: Requires substantial methodological or analytical revisions and re-evaluation.
- **Decline**: Rejected from publication.

### 4. Editorial Board Submissions & Conflict of Interest Safeguards
- Manuscripts submitted by the Editor-in-Chief, Section Editors, Associate Editors, or Editorial Board Members are handled strictly independently by an unconflicted editor.
- Submitting editors are completely recused from the editorial workflow and have zero access to reviewer identities, review reports, or decision controls for their own submissions.

### 5. Reviewer Confidentiality & Ethics
- Reviewers must treat all submitted manuscripts and supplementary data as strictly confidential, declare any potential conflict of interest before accepting an assignment, and refrain from using unpublished concepts, data, or findings from reviewed manuscripts.',
    now()
  ),
  (
    'open-access-policy',
    'Open Access Policy',
    'Publication Ethics',
    'TJASF is a **100% immediate open-access** academic journal committed to unrestricted global dissemination of scientific knowledge.

### 1. Immediate Free Access (Zero Embargo)
- All published articles are freely available online to readers worldwide immediately upon publication with **no embargo period**, subscription fees, registration walls, or pay-per-view charges.

### 2. Licensing & Author Rights
- Articles are published under the **Creative Commons Attribution 4.0 International License (CC BY 4.0)**, allowing anyone to read, download, copy, distribute, and build upon the work with proper attribution to the original authors and source.
- Authors retain full copyright and publishing rights without restriction.

### 3. Zero Submission or Publication Fees
- TJASF charges **$0 USD** for submission, peer review, and publication (zero APCs).',
    now()
  ),
  (
    'article-processing-charges',
    'Article Processing Charges',
    'Fees',
    '### 1. Publication & Submission Fees
TJASF is committed to barrier-free, open-access scientific publishing. There are currently **zero fees** to submit, review, or publish a manuscript in TJASF.

- **Submission Fee**: **$0 USD (Free)**
- **Article Processing Charge (APC)**: **$0 USD (Free)**
- **No Hidden Fees**: There are no handling charges, color figure fees, or page-length surcharges.

### 2. Copyright & License
Authors retain full copyright of their work under the **Creative Commons Attribution 4.0 International License (CC BY 4.0)**.',
    now()
  ),
  (
    'plagiarism-policy',
    'Plagiarism Policy',
    'Publication Ethics',
    '### 1. Similarity Limit & Zero-Tolerance Standard
TJASF maintains a strict zero-tolerance policy toward plagiarism, data fabrication, and redundant publication. All submitted manuscripts must maintain a similarity index of **10% or less** (excluding properly formatted references and standard bibliographic metadata). Manuscripts exceeding this threshold are returned or desk-rejected.

### 2. Plagiarism Verification (Optional Author Upload)
- Authors may **optionally upload an official plagiarism similarity report** (PDF format generated via **Turnitin** or **iThenticate**) during submission.
- If no report is uploaded by the author, the TJASF editorial desk screening team performs plagiarism screening before the manuscript advances to external peer review.

### 3. Self-Plagiarism & Post-Publication Misconduct
- Duplicate submission and self-plagiarism (republishing substantial portions of one''s own previously published text without proper citation and justification) are prohibited.
- Suspected plagiarism or duplicate publication discovered after publication is investigated following **COPE guidelines** and may result in an **Expression of Concern** or formal **Retraction**.',
    now()
  ),
  (
    'corrections-and-retractions',
    'Corrections and Retractions',
    'Publication Ethics',
    'TJASF is committed to maintaining the accuracy and integrity of the scholarly record in accordance with **COPE guidelines**.

### 1. Corrections (Errata & Corrigenda)
- Authors or readers who identify honest minor errors (such as typographical, authoring metadata, or non-substantive figure errors) that do not invalidate the core findings should contact **editorial@tjasf.com** promptly.
- Approved corrections are published as a linked correction notice connected directly to the Version of Record.

### 2. Expressions of Concern
- When credible allegations of research misconduct, authorship disputes, or unreliable data are under active investigation and cannot yet be resolved conclusively, TJASF may publish an **Expression of Concern** linked to the article to alert readers.

### 3. Retractions & Preservation of the Record
- Articles containing substantiated plagiarism, duplicate publication, data falsification/fabrication, ethical violations, or compromised peer review will be formally retracted.
- **Retracted articles are never silently deleted.** To preserve the permanent scholarly record, the original article remains accessible with a prominent **RETRACTED** watermark/banner and a bidirectional link to the published retraction notice explaining the reason for retraction.',
    now()
  ),
  (
    'archiving-policy',
    'Archiving Policy',
    'Preservation',
    'TJASF ensures long-term digital preservation and permanent accessibility of its published scholarly record.

### 1. Journal-Level Digital Preservation
- All published articles, metadata, and full-text PDFs are archived and preserved via **Zenodo** (persistent archival deposits) and the **Internet Archive**, alongside redundant cloud object storage infrastructure, ensuring continued public access even in the event of platform downtime or operational changes.

### 2. Author Self-Archiving
- Under our **CC BY 4.0** open-access policy, authors are permitted and encouraged to deposit all versions of their manuscript—including the submitted preprint, accepted author manuscript, and published Version of Record—in institutional repositories, subject archives, or personal websites immediately upon publication without embargo, with proper citation to the published TJASF article.',
    now()
  ),
  (
    'submission-checklist',
    'Submission Checklist',
    'Submission',
    'Please ensure your submission satisfies each item below before completing manuscript submission:

1. **Official Paper Template**: Format your manuscript strictly according to the official **TJASF Paper Template** (.doc or .docx).
2. **Title & Abstract**: Provide a clear, concise title and a structured abstract of **300 words or less**.
3. **Keywords**: Include **3 to 5** relevant indexing keywords.
4. **Author Details & Co-Author Verification**: Enter full legal names, active institutional email addresses, affiliations, and optional ORCID IDs for all co-authors. Co-authors receive a consent verification request upon submission.
5. **Plagiarism Check (Optional Report Upload)**: Submissions must have a similarity index of **10% or less**. You may optionally upload a Turnitin or iThenticate PDF report during Step 4; if omitted, our editorial team conducts plagiarism screening during desk review.
6. **Ethical Disclosures & Declarations**: Complete declarations for conflicts of interest, funding sources, AI assistance usage, original work confirmation, and **CC BY 4.0** copyright/licensing agreement.
7. **References**: Format all references consistently in standard **IEEE style**, including active DOIs where available.',
    now()
  ),
  (
    'author-guidelines',
    'Author Guidelines',
    'Submission',
    '### 1. Formatting & Template Compliance
All manuscripts must be prepared in Microsoft Word (.doc or .docx) using the official **TJASF Paper Template** available in the navigation header and sidebar.

### 2. Manuscript Structure
Organize manuscripts into standard scholarly sections:
- **Title Page**: Clear, informative title, full author names, institutional affiliations, and corresponding author contact details.
- **Abstract**: Concise summary (**max 300 words**) stating objectives, methodology, key findings, and conclusions.
- **Keywords**: 3 to 5 indexing terms.
- **Introduction**: Research context, literature synthesis, and clear problem statement.
- **Methodology**: Transparent technical details of experiments, models, datasets, or theoretical derivations to support reproducibility.
- **Results & Discussion**: Analytical presentation of findings with high-resolution figures and tables.
- **Conclusion**: Summary of contributions, limitations, and future scope.
- **Declarations**: Funding sources, conflicts of interest, data availability, ethical approvals (where applicable), and any AI editing assistance used.
- **References**: Formatted consistently in **IEEE style** with active DOIs appended where available.

### 3. Plagiarism Screening (Optional Report Upload)
All submissions must have a similarity index of **10% or less**. Authors may optionally upload an official PDF similarity report from **Turnitin** or **iThenticate** during submission; otherwise, the editorial office verifies similarity during initial desk screening (7–10 days).

### 4. Review Process & Fees
All manuscripts undergo a single standard, rigorous double-blind peer review (approx. 4–6 weeks after initial screening) conducted by **at least two independent reviewers**. Publication is **100% free ($0 USD)** with zero submission fees or APCs.',
    now()
  ),
  (
    'publication-ethics-malpractice',
    'Publication Ethics & Malpractice Statement',
    'Publication Ethics',
    'TJASF upholds the highest standards of publication integrity and follows **COPE guidelines** across all stages of editorial evaluation and publishing.

### 1. Responsibilities of Authors
- **Originality & Exclusivity**: Submissions must represent original, unpublished work and must not be under simultaneous consideration elsewhere.
- **Data Integrity**: Authors must present accurate, verifiable data without fabrication, falsification, or inappropriate image manipulation, and retain raw data for editorial verification if requested.
- **Authorship & Attribution**: All individuals who made substantial intellectual contributions must be listed as co-authors with verified consent, and prior work must be cited accurately.
- **Human, Animal & Data Ethics**: Studies involving human participants, personal datasets, or animals must state formal institutional ethics approval and informed consent where applicable.

### 2. Responsibilities of Reviewers
- **Objectivity & Constructiveness**: Evaluations must be evidence-based, unbiased, and respectful, avoiding personal criticism.
- **Confidentiality & COI**: Reviewers must keep manuscripts strictly confidential, disclose any competing interests, and never exploit unpublished data or ideas encountered during review.

### 3. Responsibilities of Editors
- **Fairness & Independence**: Editorial decisions are based strictly on scientific merit, originality, clarity, and scope alignment—never on authors'' race, gender, nationality, religion, or institutional affiliation.
- **Conflict Recusal**: Editors must recuse themselves from handling manuscripts where any financial, collaborative, or personal conflict exists.
- **Misconduct Action**: Editors investigate suspected misconduct, plagiarism, or unethical practices promptly in accordance with COPE procedures.

### 4. Responsibilities of the Publisher
- The publisher protects editorial independence from commercial influence, maintains long-term digital preservation (**Zenodo** and **Internet Archive**), and cooperates on corrections, expressions of concern, and retractions whenever required.',
    now()
  ),
  (
    'appeals-and-complaints',
    'Appeals and Complaints Policy',
    'Editorial Process',
    '### 1. Appealing an Editorial Decision
- Authors who believe an editorial decision (desk rejection or post-review rejection) rested on a factual misunderstanding or flawed reviewer assessment may submit a formal appeal to **editor@tjasf.com** or **editorial@tjasf.com** within **30 days** of notification.
- Appeals must include the manuscript tracking ID and a detailed, point-by-point scientific rebuttal addressing the reviewer and editor comments.
- Each appeal is reviewed independently by the Editor-in-Chief (or an unconflicted Associate Editor), whose decision is final.

### 2. Complaints Regarding Editorial Conduct or Ethics
- Complaints concerning peer-review delays, reviewer conduct, authorship disputes, undisclosed conflicts of interest, or publication ethics may be submitted directly to **editorial@tjasf.com**.
- All complaints are acknowledged promptly and investigated confidentially in alignment with **COPE guidelines**.',
    now()
  ),
  (
    'revenue-and-advertising',
    'Revenue, Advertising & Editorial Independence',
    'Fees',
    '### 1. Funding & Business Model
- **Self-Funded Open Access**: TJASF is self-funded by its publisher (TJASF Editorial Office, Hyderabad, India) and operates with **$0 USD** submission fees and **$0 USD** Article Processing Charges (APCs).

### 2. No Commercial Advertising
- TJASF does **not** host third-party commercial advertisements, banner ads, sponsored articles, or paid promotional placements on its website or inside published PDFs.

### 3. Editorial Independence
- Journal finances, operational funding, and institutional affiliations have **zero influence** over peer review, reviewer selection, or editorial acceptance decisions.',
    now()
  )
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  content = EXCLUDED.content,
  last_updated = now();
