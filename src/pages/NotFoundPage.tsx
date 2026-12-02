import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#fbfaf8] px-6 py-12">
      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 items-center gap-8 md:gap-12">
        <div className="flex justify-center">
          <img
            src="/assets/images/404_broken_bulb.jpg"
            alt="Broken lightbulb illustration"
            className="w-72 sm:w-96 md:w-[460px] lg:w-[500px] max-w-full h-auto mix-blend-multiply brightness-[1.02] select-none pointer-events-none"
          />
        </div>
        <div className="flex flex-col items-center md:items-start text-center md:text-left">
          <div className="font-['Playfair_Display'] font-bold text-[88px] sm:text-[116px] md:text-[136px] leading-[0.9] text-[#eb5526] tracking-tight">
            404
          </div>
          <div
            role="heading"
            aria-level={1}
            className="text-sm sm:text-base font-bold uppercase tracking-[0.14em] text-[#102342] mt-4"
          >
            LOOKS LIKE YOU&apos;RE LOST
          </div>
          <p className="text-sm text-[#667082] mt-1.5 mb-7">
            The page you are looking for is not available!
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-3 text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-[#102342] hover:text-[#eb5526] transition-colors group"
          >
            GO TO HOME <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </div>
  );
}
