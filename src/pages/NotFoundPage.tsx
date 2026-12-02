import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#fbfaf8] px-6 py-12">
      <div className="w-full max-w-4xl flex flex-col md:flex-row items-center justify-center gap-8 md:gap-14">
        <img
          src="/assets/images/404_broken_bulb.jpg"
          alt="Broken lightbulb illustration"
          className="w-64 sm:w-80 md:w-[360px] h-auto mix-blend-multiply brightness-[1.02] select-none pointer-events-none shrink-0"
        />
        <div className="text-center md:text-left max-w-md">
          <div className="font-['Playfair_Display'] font-bold text-[88px] sm:text-[112px] md:text-[132px] leading-none text-[#eb5526] tracking-tight">
            404
          </div>
          <h1 className="!font-['DM_Sans'] text-base sm:text-lg !font-bold uppercase !tracking-[0.12em] text-[#102342] mt-4">
            LOOKS LIKE YOU&apos;RE LOST
          </h1>
          <p className="text-sm sm:text-base text-[#667082] mt-1.5 mb-8">
            The page you are looking for is not available!
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-3 text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-[#102342] hover:text-[#eb5526] transition-colors group"
          >
            GO TO HOME <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </div>
  );
}
