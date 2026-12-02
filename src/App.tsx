import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/components/Toast';
import Layout from '@/components/Layout';
import DashboardLayout from '@/components/DashboardLayout';
import ProtectedRoute from '@/components/ProtectedRoute';
import ScrollToTop from '@/components/ScrollToTop';
import TopProgressBar from '@/components/TopProgressBar';

import HomePage from '@/pages/public/HomePage';
import AboutPage from '@/pages/public/AboutPage';
import EditorialBoardPage from '@/pages/public/EditorialBoardPage';
import AuthorGuidelinesPage from '@/pages/public/AuthorGuidelinesPage';
import PoliciesPage from '@/pages/public/PoliciesPage';
import CurrentIssuePage from '@/pages/public/CurrentIssuePage';
import ArchivesPage from '@/pages/public/ArchivesPage';
import SearchPage from '@/pages/public/SearchPage';
import ContactPage from '@/pages/public/ContactPage';
import ArticleDetailPage from '@/pages/public/ArticleDetailPage';
import IssueDetailPage from '@/pages/public/IssueDetailPage';
import JoinUsPage from '@/pages/public/JoinUsPage';
import CoAuthorConsentPage from '@/pages/public/CoAuthorConsentPage';

import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage';

import DashboardHome from '@/pages/dashboard/DashboardHome';
import MyManuscripts from '@/pages/dashboard/MyManuscripts';
import SubmitManuscriptPage from '@/pages/dashboard/SubmitManuscriptPage';
import MyReviewsPage from '@/pages/dashboard/MyReviewsPage';
import ReviewDetailPage from '@/pages/dashboard/ReviewDetailPage';
import EditorWorkspacePage from '@/pages/dashboard/EditorWorkspacePage';
import ManuscriptEditorPage from '@/pages/dashboard/ManuscriptEditorPage';
import ProfilePage from '@/pages/dashboard/ProfilePage';

import ManageUsersPage from '@/pages/admin/ManageUsersPage';
import ManageDomainsPage from '@/pages/admin/ManageDomainsPage';
import ManageEditorialBoardPage from '@/pages/admin/ManageEditorialBoardPage';
import ManageIssuesPage from '@/pages/admin/ManageIssuesPage';
import ManagePoliciesPage from '@/pages/admin/ManagePoliciesPage';
import ManageAnnouncementsPage from '@/pages/admin/ManageAnnouncementsPage';
import ManageHomepagePage from '@/pages/admin/ManageHomepagePage';
import ManageEmailTemplatesPage from '@/pages/admin/ManageEmailTemplatesPage';

import NotFoundPage from '@/pages/NotFoundPage';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <ScrollToTop />
          <TopProgressBar />
          <Routes>
            {/* Public site */}
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/editorial-board" element={<EditorialBoardPage />} />
              <Route path="/author-guidelines" element={<AuthorGuidelinesPage />} />
              <Route path="/author-guidelines/:slug" element={<AuthorGuidelinesPage />} />
              <Route path="/policies" element={<PoliciesPage />} />
              <Route path="/policies/:slug" element={<PoliciesPage />} />
              <Route path="/current-issue" element={<CurrentIssuePage />} />
              <Route path="/archives" element={<ArchivesPage />} />
              <Route path="/issue/:id" element={<IssueDetailPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/article/:id" element={<ArticleDetailPage />} />
              <Route path="/join" element={<JoinUsPage />} />
              <Route path="/join-us" element={<JoinUsPage />} />
              <Route path="/join-reviewer" element={<JoinUsPage />} />
              <Route path="/co-author-consent" element={<CoAuthorConsentPage />} />
            </Route>

            {/* Auth */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Dashboard */}
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/dashboard" element={<DashboardHome />} />
                <Route path="/dashboard/manuscripts" element={<MyManuscripts />} />
                <Route path="/dashboard/profile" element={<ProfilePage />} />
                <Route path="/dashboard/reviews" element={<MyReviewsPage />} />
                <Route path="/dashboard/reviews/:id" element={<ReviewDetailPage />} />
                <Route path="/dashboard/editor" element={<EditorWorkspacePage />} />
                <Route path="/dashboard/editor/:id" element={<ManuscriptEditorPage />} />
                
                {/* Submit (author/reviewer/editor only, not admin) */}
                <Route element={<ProtectedRoute allowedRoles={['author', 'reviewer', 'section_editor', 'editor_in_chief', 'associate_editor', 'editorial_board_member']} />}>
                  <Route path="/dashboard/submit" element={<SubmitManuscriptPage />} />
                </Route>

                {/* Admin only */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/dashboard/admin/users" element={<ManageUsersPage />} />
                  <Route path="/dashboard/admin/domains" element={<ManageDomainsPage />} />
                  <Route path="/dashboard/admin/editorial-board" element={<ManageEditorialBoardPage />} />
                  <Route path="/dashboard/admin/issues" element={<ManageIssuesPage />} />
                  <Route path="/dashboard/admin/policies" element={<ManagePoliciesPage />} />
                  <Route path="/dashboard/admin/announcements" element={<ManageAnnouncementsPage />} />
                  <Route path="/dashboard/admin/homepage" element={<ManageHomepagePage />} />
                  <Route path="/dashboard/admin/emails" element={<ManageEmailTemplatesPage />} />
                </Route>
              </Route>
            </Route>

            {/* 404 */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
