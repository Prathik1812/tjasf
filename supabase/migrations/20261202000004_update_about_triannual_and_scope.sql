-- Ensure live homepage_content reflects tri-annual publication frequency and updated Aims & Scope
-- without removed life sciences / medical / social sciences / management domains.

INSERT INTO public.homepage_content (key, value) VALUES
  (
    'about_intro',
    'The Journal of Advanced Scientific Frontiers (TJASF) is a tri-annually published, open-access journal dedicated to publishing high-quality research across science, engineering, and technology.'
  ),
  (
    'about_aims',
    'The Journal of Advanced Scientific Frontiers (TJASF) is an international, peer-reviewed journal dedicated to publishing high-quality original research articles, review papers, short communications, and case studies that advance the theory, methodologies, and practical applications of modern science, engineering, and technology. The journal serves as a multidisciplinary platform for researchers, academics, industry professionals, and practitioners to disseminate innovative findings and emerging developments across scientific frontiers.

The journal welcomes contributions spanning a broad range of topics, including physical sciences, computational sciences, environmental systems, engineering disciplines, artificial intelligence, data science, cybersecurity, robotics, materials science, mathematics, renewable energy, and smart technologies. We encourage submissions that bridge traditional boundaries and offer new perspectives on scientific challenges.

TJASF particularly encourages research that demonstrates a transformative impact across diverse application domains. These include engineering and technology, renewable energy and smart grids, transportation and autonomous mobility, smart cities, agriculture, environmental sustainability, education, finance, manufacturing, industrial automation, and public services.

By fostering the exchange of novel ideas, advanced methodologies, and real-world implementations, TJASF aims to promote the responsible development and deployment of scientific and technological innovations that contribute to scientific advancement, technological innovation, economic growth, and societal well-being.'
  ),
  (
    'about_editorial',
    'All manuscripts undergo a rigorous double-blind peer review process to ensure academic integrity and objectivity. Initial editorial and plagiarism screening takes 7–10 days. Shortlisted manuscripts are evaluated by at least two independent external reviewers (approx. 4–6 weeks). If reviewer recommendations diverge significantly, a third independent reviewer or the Editor-in-Chief adjudicates. Final decisions are made strictly on scientific merit.'
  ),
  (
    'about_open_access',
    'TJASF is 100% immediate open access with zero embargo periods and zero fees ($0 USD). Authors retain full copyright under Creative Commons Attribution 4.0 (CC BY 4.0). Published articles are digitally preserved via Zenodo and the Internet Archive.'
  )
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

DELETE FROM public.domains
WHERE name IN (
  'Life Sciences',
  'Social Sciences',
  'Management',
  'Medical and Allied Health Sciences',
  'Biomedical Sciences',
  'Pharmaceutical and Cosmetic Science'
)
OR slug IN ('life-sciences', 'social-sciences', 'management');
