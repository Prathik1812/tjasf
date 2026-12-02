interface EthicsStandardsProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

const STANDARDS = [
  {
    title: 'COPE',
    subtitle: 'Follows COPE guidelines',
  },
  {
    title: 'Peer Review',
    subtitle: 'Double-blind review',
  },
  {
    title: 'Open Access',
    subtitle: 'Free worldwide access',
  },
];

export default function EthicsStandards({ variant = 'light', compact = false }: EthicsStandardsProps) {
  const isDark = variant === 'dark';

  const headingClass = isDark ? 'text-white' : 'text-[#102342]';
  const cardClass = isDark
    ? 'bg-[#102342]/70 border border-[#1d3556] hover:border-[#2e4c77]'
    : 'bg-white border border-[#e6e5e0] hover:border-[#d8d8d1]';
  const titleClass = isDark ? 'text-white' : 'text-[#102342]';
  const subtitleClass = isDark ? 'text-[#a4b0c4]' : 'text-[#667082]';
  const gridClass = compact ? 'grid-cols-2 gap-2.5' : 'grid-cols-2 md:grid-cols-4 gap-3';

  return (
    <div>
      <div className={`text-[11px] font-bold uppercase tracking-[0.16em] pb-2 mb-4 border-b-2 border-[#eb5526] ${headingClass}`}>
        ETHICS &amp; STANDARDS
      </div>
      <div className={`grid ${gridClass}`}>
        {STANDARDS.map((item) => (
          <div
            key={item.title}
            className={`${cardClass} rounded-none ${compact ? 'p-3' : 'px-4 py-3.5'} flex flex-col justify-center transition-colors`}
          >
            <div className={`font-bold ${compact ? 'text-xs' : 'text-sm'} leading-snug ${titleClass}`}>
              {item.title}
            </div>
            <div className={`${compact ? 'text-[11px]' : 'text-xs'} leading-snug mt-0.5 ${subtitleClass}`}>
              {item.subtitle}
            </div>
          </div>
        ))}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          title="Creative Commons Attribution 4.0 International (CC BY 4.0)"
          className={`${cardClass} rounded-none ${compact ? 'p-2.5' : 'px-4 py-3'} flex items-center justify-center transition-colors`}
        >
          <img
            src="/assets/images/cc-by.png"
            alt="CC BY 4.0"
            className={`${compact ? 'h-7' : 'h-8'} w-auto object-contain`}
          />
        </a>
      </div>
    </div>
  );
}
