import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AuthSplitLayoutProps {
  children: ReactNode;
  maxWidthClass?: string;
}

export default function AuthSplitLayout({
  children,
  maxWidthClass = 'max-w-[440px]',
}: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white">
      {/* Left 50%: Brand Illustration */}
      <div className="bg-white lg:border-r lg:border-[#f1f0ec] flex items-center justify-center px-8 pt-10 pb-4 lg:p-16">
        <Link
          to="/"
          aria-label="Back to TJASF Home"
          className="flex flex-col items-center justify-center w-full max-w-[440px]"
        >
          <img
            src="/assets/images/tjasf_auth_illustration.png"
            alt="The Journal of Advanced Scientific Frontiers — TJASF"
            className="w-52 sm:w-64 lg:w-full max-w-[420px] h-auto object-contain select-none"
          />
        </Link>
      </div>

      {/* Right 50%: Minimal Borderless Form */}
      <div className="bg-white flex items-center justify-center px-6 pt-4 pb-12 sm:px-10 lg:p-16">
        <div className={`w-full ${maxWidthClass}`}>{children}</div>
      </div>
    </div>
  );
}
